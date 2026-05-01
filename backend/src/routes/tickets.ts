import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';

const updateTicketSchema = z.object({
  status: z.enum(['OPEN', 'RESOLVED', 'CLOSED']).optional(),
  category: z.enum(['GENERAL_QUESTION', 'TECHNICAL_QUESTION', 'REFUND_REQUEST']).nullable().optional(),
}).refine(d => d.status !== undefined || d.category !== undefined, {
  message: 'At least one of status or category is required',
});

const router = Router();

const SORTABLE_COLUMNS = ['id', 'subject', 'senderEmail', 'status', 'category', 'createdAt'] as const;
type SortableColumn = typeof SORTABLE_COLUMNS[number];

// GET /api/tickets — list all tickets
router.get('/', requireAuth, async (req, res) => {
  const rawSortBy = req.query.sortBy;
  const included = (SORTABLE_COLUMNS as readonly string[]).includes(rawSortBy as string);
  console.log('[tickets] sortBy=%o included=%o sortDir=%o', rawSortBy, included, req.query.sortDir);
  const sortBy: SortableColumn = included ? (rawSortBy as SortableColumn) : 'createdAt';
  const sortDir = req.query.sortDir === 'asc' ? 'asc' : 'desc';

  const tickets = await prisma.ticket.findMany({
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
  });
  res.json(tickets);
});

// GET /api/tickets/:id — get single ticket with messages
router.get('/:id', requireAuth, async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: 'Invalid ticket ID' });
    return;
  }

  const ticket = await prisma.ticket.findUnique({
    where: { id },
    include: {
      messages: { orderBy: { createdAt: 'asc' } },
      assignedTo: { select: { id: true, name: true } },
    },
  });

  if (!ticket) {
    res.status(404).json({ error: 'Ticket not found' });
    return;
  }

  res.json(ticket);
});

// PATCH /api/tickets/:id — update status and/or category
router.patch('/:id', requireAuth, validate(updateTicketSchema), async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: 'Invalid ticket ID' });
    return;
  }

  const exists = await prisma.ticket.findUnique({ where: { id } });
  if (!exists) {
    res.status(404).json({ error: 'Ticket not found' });
    return;
  }

  const ticket = await prisma.ticket.update({
    where: { id },
    data: req.body,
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

export default router;
