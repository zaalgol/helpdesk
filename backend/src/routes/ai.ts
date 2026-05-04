import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';
import { callOllama } from '../lib/ollama';

const polishSchema = z.object({
  body: z.string().min(1, 'Reply body is required').max(5000, 'Reply is too long'),
  customerName: z.string().max(200),
  ticketSubject: z.string().max(500),
  ticketBody: z.string().max(10000),
  previousReplies: z.array(
    z.object({
      author: z.string(),
      body: z.string().max(5000),
    })
  ).max(50),
});

const summarizeSchema = z.object({
  ticketSubject: z.string().max(500),
  ticketBody: z.string().max(10000),
  senderName: z.string().max(200).nullable(),
  messages: z.array(
    z.object({
      author: z.string(),
      body: z.string().max(5000),
      sentByAgent: z.boolean(),
    })
  ).max(100),
});

const router = Router();

// POST /api/ai/polish-reply — improve a draft reply using local Gemma via Ollama
router.post('/polish-reply', requireAuth, validate(polishSchema), async (req, res) => {
  const { body, customerName, ticketSubject, ticketBody, previousReplies } = req.body as z.infer<typeof polishSchema>;
  const agentName = req.user!.name;

  const previousRepliesSection = previousReplies.length > 0
    ? `Previous replies in this thread:\n` +
      previousReplies.map(r => `- ${r.author}: ${r.body}`).join('\n')
    : 'No previous replies.';

  const prompt =
    `You are a professional helpdesk agent named ${agentName}. ` +
    `Polish the following draft reply to make it clearer, more professional, and friendly — ` +
    `while preserving the original intent and keeping it relevant to the ticket context.\n\n` +
    `Ticket subject: ${ticketSubject}\n\n` +
    `Original message from customer:\n${ticketBody}\n\n` +
    `${previousRepliesSection}\n\n` +
    `Draft reply to polish:\n${body}\n\n` +
    `Return ONLY the polished reply text followed by a sign-off. ` +
    `Start with: Hi ${customerName},\n` +
    `End with:\nBest Regards,\n${agentName}\n\n` +
    `No explanation, no preamble, no quotes.`;

  const result = await callOllama(prompt);
  if (result === null) {
    res.status(502).json({ error: 'Ollama service is unavailable' });
    return;
  }

  res.json({ body: result });
});

// POST /api/ai/summarize-ticket — summarize ticket and conversation using local Gemma via Ollama
router.post('/summarize-ticket', requireAuth, validate(summarizeSchema), async (req, res) => {
  const { ticketSubject, ticketBody, senderName, messages } = req.body as z.infer<typeof summarizeSchema>;

  const customer = senderName ?? 'the customer';

  const conversationSection = messages.length > 0
    ? `Conversation so far:\n` +
      messages.map(m => `- ${m.sentByAgent ? 'Agent' : 'Customer'} (${m.author}): ${m.body}`).join('\n')
    : 'No replies yet.';

  const prompt =
    `You are a helpdesk assistant. Summarize the following support ticket and its conversation ` +
    `in 2-4 concise sentences. Cover: what the customer needs, what has been done so far, ` +
    `and the current status. Be factual and neutral.\n\n` +
    `Ticket subject: ${ticketSubject}\n\n` +
    `Original message from ${customer}:\n${ticketBody}\n\n` +
    `${conversationSection}\n\n` +
    `Return ONLY the summary text. No bullet points, no headings, no preamble, no quotes.`;

  const result = await callOllama(prompt);
  if (result === null) {
    res.status(502).json({ error: 'Ollama service is unavailable' });
    return;
  }

  res.json({ summary: result });
});

export default router;
