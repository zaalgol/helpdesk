import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import type { Prisma } from '../generated/prisma/client';
import { requireAuth } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import boss from '../lib/boss';
import { sendReplyEmail } from '../lib/mailer';

const updateTicketSchema = z.object({
  status: z.enum(['OPEN', 'RESOLVED', 'CLOSED']).optional(),
  category: z.enum(['GENERAL_QUESTION', 'TECHNICAL_QUESTION', 'REFUND_REQUEST']).nullable().optional(),
  assignedToId: z.string().nullable().optional(),
}).refine(d => d.status !== undefined || d.category !== undefined || d.assignedToId !== undefined, {
  message: 'At least one of status, category, or assignedToId is required',
});

const router = Router();

const SORTABLE_COLUMNS = ['id', 'subject', 'senderEmail', 'status', 'category', 'createdAt'] as const;
type SortableColumn = typeof SORTABLE_COLUMNS[number];

const VALID_STATUSES = ['OPEN', 'RESOLVED', 'CLOSED'] as const;
const VALID_CATEGORIES = ['GENERAL_QUESTION', 'TECHNICAL_QUESTION', 'REFUND_REQUEST'] as const;

const PAGE_SIZE = 20;

// Ticket access model: pooled queue — all authenticated agents can read and
// modify all tickets. There is no per-ticket ownership or assignment restriction.
// Admin and agent roles have the same ticket access; only user management
// (creating/editing/deleting agents) is admin-only.

// GET /api/tickets — list tickets with sorting, search, filters, and pagination
router.get('/', requireAuth, async (req, res) => {
  // Sorting
  const rawSortBy = req.query.sortBy as string | undefined;
  const sortBy: SortableColumn = (SORTABLE_COLUMNS as readonly string[]).includes(rawSortBy ?? '')
    ? (rawSortBy as SortableColumn)
    : 'createdAt';
  const sortDir = req.query.sortDir === 'asc' ? 'asc' : 'desc';

  // Pagination
  const rawPage = parseInt(req.query.page as string, 10);
  const page = rawPage >= 1 ? rawPage : 1;

  // Search (subject, senderEmail, senderName, id)
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : undefined;

  // Filters
  const rawStatus = req.query.status as string | undefined;
  const rawCategory = req.query.category as string | undefined;

  const status = rawStatus && (VALID_STATUSES as readonly string[]).includes(rawStatus)
    ? rawStatus as typeof VALID_STATUSES[number]
    : undefined;

  const category = rawCategory === 'none'
    ? null
    : rawCategory && (VALID_CATEGORIES as readonly string[]).includes(rawCategory)
      ? rawCategory as typeof VALID_CATEGORIES[number]
      : undefined;

  // Build where clause
  const where: Prisma.TicketWhereInput = {};

  if (search) {
    const numId = parseInt(search, 10);
    where.OR = [
      { subject: { contains: search, mode: 'insensitive' } },
      { senderEmail: { contains: search, mode: 'insensitive' } },
      { senderName: { contains: search, mode: 'insensitive' } },
      ...(isNaN(numId) ? [] : [{ id: numId }]),
    ];
  }

  if (status !== undefined) where.status = status;
  if (category !== undefined) where.category = category;

  const [total, data] = await Promise.all([
    prisma.ticket.count({ where }),
    prisma.ticket.findMany({
      where,
      select: {
        id: true,
        subject: true,
        senderEmail: true,
        senderName: true,
        status: true,
        category: true,
        createdAt: true,
        assignedTo: { select: { id: true, name: true } },
      },
      orderBy: { [sortBy]: sortDir },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ]);

  res.json({ data, total, page, pageSize: PAGE_SIZE });
});

// GET /api/tickets/:id — get single ticket with messages
router.get('/:id', requireAuth, async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: 'Invalid ticket ID' });
    return;
  }

  const ticket = await prisma.ticket.findUnique({
    where: { id },
    include: {
      messages: {
        orderBy: { createdAt: 'asc' },
        include: { author: { select: { id: true, name: true, role: true } } },
      },
      assignedTo: { select: { id: true, name: true } },
    },
  });

  if (!ticket) {
    res.status(404).json({ error: 'Ticket not found' });
    return;
  }

  res.json(ticket);

  // Enqueue classification job if not yet categorised (deduped by ticket ID)
  if (!ticket.category) {
    boss.send(
      'classify-ticket',
      { ticketId: id, subject: ticket.subject, body: ticket.body },
      { singletonKey: `classify-ticket-${id}`, retryLimit: 3, retryDelay: 10 },
    ).catch(err => console.error('[classify-ticket] enqueue failed for ticket', id, err));
  }

  // Enqueue auto-resolve job for fresh open tickets with no replies yet (deduped by ticket ID)
  if (ticket.status === 'OPEN' && ticket.messages.length === 0) {
    boss.send(
      'auto-resolve-ticket',
      { ticketId: id, subject: ticket.subject, body: ticket.body, senderName: ticket.senderName },
      { singletonKey: `auto-resolve-ticket-${id}`, retryLimit: 2, retryDelay: 15 },
    ).catch(err => console.error('[auto-resolve-ticket] enqueue failed for ticket', id, err));
  }
});

// PATCH /api/tickets/:id — update status and/or category
router.patch('/:id', requireAuth, validate(updateTicketSchema), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: 'Invalid ticket ID' });
    return;
  }

  const exists = await prisma.ticket.findUnique({ where: { id } });
  if (!exists) {
    res.status(404).json({ error: 'Ticket not found' });
    return;
  }

  // Validate assignment target: must be an active agent (not admin, not deleted)
  if (req.body.assignedToId !== undefined && req.body.assignedToId !== null) {
    const assignee = await prisma.user.findUnique({ where: { id: req.body.assignedToId } });
    if (!assignee || assignee.deletedAt || assignee.role !== 'agent') {
      res.status(400).json({ error: 'Assigned user must be an active agent' });
      return;
    }
  }

  const resolvingNow =
    (req.body.status === 'RESOLVED' || req.body.status === 'CLOSED') && !exists.resolvedAt;
  // Clear resolvedAt when a ticket is reopened so dashboard metrics stay accurate
  const reopeningNow = req.body.status === 'OPEN' && exists.status !== 'OPEN';

  const ticket = await prisma.ticket.update({
    where: { id },
    data: {
      ...req.body,
      ...(resolvingNow ? { resolvedAt: new Date() } : {}),
      ...(reopeningNow ? { resolvedAt: null } : {}),
    },
    select: {
      id: true,
      subject: true,
      senderEmail: true,
      senderName: true,
      status: true,
      category: true,
      createdAt: true,
      assignedTo: { select: { id: true, name: true } },
    },
  });

  res.json(ticket);
});

const createMessageSchema = z.object({
  body: z.string().min(1, 'Reply cannot be empty'),
});

// POST /api/tickets/:id/messages — add a reply to a ticket
router.post('/:id/messages', requireAuth, validate(createMessageSchema), async (req, res) => {
  const id = parseInt(req.params.id as string, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: 'Invalid ticket ID' });
    return;
  }

  const ticket = await prisma.ticket.findUnique({ where: { id } });
  if (!ticket) {
    res.status(404).json({ error: 'Ticket not found' });
    return;
  }

  const user = req.user!;
  const message = await prisma.message.create({
    data: {
      body: req.body.body,
      fromEmail: user.email,
      sentByAgent: true,
      ticketId: id,
      authorId: user.id,
    },
    include: { author: { select: { id: true, name: true, role: true } } },
  });

  // Replies and ticket status are separate agent actions — agents manually
  // change status after deciding the ticket is handled.
  res.status(201).json(message);

  // Send reply email to the customer (fire-and-forget, don't block the response)
  sendReplyEmail({
    to: ticket.senderEmail,
    subject: ticket.subject,
    body: req.body.body,
  }).catch(err => console.error('[mailer] failed to send reply email for ticket', id, err));
});

export default router;
