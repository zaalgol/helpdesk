import { Router } from 'express';
import multer from 'multer';
import Parse from '@sendgrid/inbound-mail-parser';
import { prisma } from '../lib/prisma';
import boss from '../lib/boss';

const router = Router();
const upload = multer();

// POST /api/webhooks/inbound-email — receive inbound email from SendGrid Inbound Parse
router.post('/inbound-email', upload.none(), async (req, res) => {
  // Validate shared secret passed as ?secret= query param
  if (!process.env.WEBHOOK_SECRET || req.query.secret !== process.env.WEBHOOK_SECRET) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  // Parse multipart form fields sent by SendGrid
  const parser = new Parse(
    { keys: ['from', 'subject', 'text', 'html'] },
    { body: req.body, files: (req as any).files ?? [] },
  );
  const data = parser.keyValues();

  // Extract sender email and optional name from "Name <email>" or bare "email"
  const fromMatch = (data.from ?? '').match(/^(?:"?([^"<>]*)"?\s*)?<?([^<>\s]+@[^<>\s]+)>?$/);
  const senderEmail = fromMatch?.[2]?.trim() ?? '';
  const senderName = fromMatch?.[1]?.trim() || null;
  const subject = (data.subject ?? '').trim();
  const body = (data.text || data.html || '').trim();

  if (!senderEmail || !subject || !body) {
    res.status(400).json({ error: 'Missing required email fields' });
    return;
  }

  const ticket = await prisma.ticket.create({
    data: { subject, body, senderEmail, senderName },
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
