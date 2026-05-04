import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { validate } from '../middleware/validate.middleware';
import boss from '../lib/boss';

const inboundEmailSchema = z.object({
  subject: z.string().min(1).max(500),
  body: z.string().min(1).max(10000),
  senderEmail: z.string().email(),
  senderName: z.string().max(200).nullable().optional(),
});

const router = Router();

// POST /api/webhooks/inbound-email — simulate an inbound support email
router.post('/inbound-email', validate(inboundEmailSchema), async (req, res) => {
  const { subject, body, senderEmail, senderName = null } = req.body as z.infer<typeof inboundEmailSchema>;

  const ticket = await prisma.ticket.create({
    data: { subject, body, senderEmail, senderName: senderName ?? null },
  });

  await Promise.all([
    boss.send(
      'classify-ticket',
      { ticketId: ticket.id, subject, body },
      { singletonKey: `classify-ticket-${ticket.id}`, retryLimit: 3, retryDelay: 10 },
    ),
    boss.send(
      'auto-resolve-ticket',
      { ticketId: ticket.id, subject, body, senderName: ticket.senderName },
      { singletonKey: `auto-resolve-ticket-${ticket.id}`, retryLimit: 2, retryDelay: 15 },
    ),
  ]);

  res.status(201).json({ id: ticket.id, subject: ticket.subject, status: ticket.status });
});

export default router;
