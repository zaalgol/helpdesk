import { readFileSync } from 'fs';
import { join } from 'path';

const OLLAMA_URL = 'http://localhost:11434/api/generate';
const MODEL = 'gemma3:latest';

const KNOWLEDGE_BASE = readFileSync(
  join(__dirname, '..', '..', 'knowledge-base.md'),
  'utf-8',
);

const CATEGORIES = ['GENERAL_QUESTION', 'TECHNICAL_QUESTION', 'REFUND_REQUEST'] as const;
type TicketCategory = typeof CATEGORIES[number];

export async function callOllama(prompt: string): Promise<string | null> {
  const res = await fetch(OLLAMA_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: MODEL, prompt, stream: false }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { response?: string };
  return data.response?.trim() ?? null;
}

export type AutoResolveResult =
  | { action: 'RESOLVE'; reply: string }
  | { action: 'ESCALATE' }
  | { action: 'NO_MATCH' };

export async function autoResolveTicket(
  subject: string,
  body: string,
  senderName: string | null,
): Promise<AutoResolveResult> {
  const customerName = senderName ?? 'there';

  const prompt =
    `You are a helpdesk AI assistant for Code with Mosh.\n\n` +
    `ESCALATION RULES — respond with ESCALATE if ANY of these apply:\n` +
    `- The customer threatens legal action\n` +
    `- The customer requests a refund outside the 30-day purchase window\n` +
    `- The customer disputes a charge or mentions a chargeback\n` +
    `- The issue involves account security concerns\n\n` +
    `KNOWLEDGE BASE:\n${KNOWLEDGE_BASE}\n\n` +
    `TICKET:\n` +
    `Subject: ${subject}\n` +
    `Message: ${body}\n\n` +
    `INSTRUCTIONS:\n` +
    `1. If an escalation rule applies → respond with exactly the word: ESCALATE\n` +
    `2. If — and ONLY if — the knowledge base contains a section that directly and specifically answers the customer's exact question → respond with:\n` +
    `   RESOLVE\n` +
    `   Hi ${customerName},\n` +
    `   <your answer, using only information explicitly stated in the knowledge base>\n` +
    `   Best Regards,\n` +
    `   Support Team\n` +
    `3. In ALL other cases (topic not covered, only partially covered, or you are not certain) → respond with exactly the word: NO_MATCH\n\n` +
    `IMPORTANT: Do NOT infer, guess, or combine unrelated KB sections to form an answer. If there is no section in the KB that directly addresses the question, respond NO_MATCH.\n` +
    `No preamble, no explanation, no quotes outside the format above.`;

  const result = await callOllama(prompt);
  if (!result) return { action: 'NO_MATCH' };

  const upper = result.trimStart().toUpperCase();
  if (upper.startsWith('ESCALATE')) return { action: 'ESCALATE' };
  if (upper.startsWith('NO_MATCH')) return { action: 'NO_MATCH' };
  if (upper.startsWith('RESOLVE')) {
    // Strip the leading "RESOLVE" token and any whitespace/newline after it
    const reply = result.trimStart().replace(/^RESOLVE\s*/i, '').trim();
    return { action: 'RESOLVE', reply };
  }

  return { action: 'NO_MATCH' };
}

export async function classifyTicket(subject: string, body: string): Promise<TicketCategory | null> {
  const prompt =
    `You are a helpdesk classifier. Classify the following support ticket into exactly one category.\n\n` +
    `Categories:\n` +
    `- GENERAL_QUESTION: General inquiries, how-to questions, account help\n` +
    `- TECHNICAL_QUESTION: Bugs, errors, technical problems, integration issues\n` +
    `- REFUND_REQUEST: Refund, cancellation, billing, or payment requests\n\n` +
    `Ticket subject: ${subject}\n` +
    `Ticket message: ${body}\n\n` +
    `Reply with ONLY the category name, exactly as written above. No explanation, no punctuation.`;

  const result = await callOllama(prompt);
  if (!result) return null;

  // Extract just the category token in case Gemma adds surrounding text
  const match = CATEGORIES.find(c => result.toUpperCase().includes(c));
  return match ?? null;
}
