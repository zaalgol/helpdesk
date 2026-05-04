import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import rateLimit from 'express-rate-limit';
import { toNodeHandler } from 'better-auth/node';
import { auth } from './lib/auth';
import usersRouter from './routes/users';
import ticketsRouter from './routes/tickets';
import aiRouter from './routes/ai';
import webhooksRouter from './routes/webhooks';
import dashboardRouter from './routes/dashboard';
import boss from './lib/boss';
import { prisma } from './lib/prisma';
import { classifyTicket, autoResolveTicket } from './lib/ollama';

dotenv.config({ path: process.env.NODE_ENV === 'test' ? '.env.test' : '.env' });

// Startup validation — fail fast if required env vars are missing
const REQUIRED_ENV_VARS = ['DATABASE_URL', 'BETTER_AUTH_SECRET', 'BETTER_AUTH_URL', 'TRUSTED_ORIGINS', 'SENDGRID_API_KEY', 'SENDGRID_FROM_EMAIL'];
const missing = REQUIRED_ENV_VARS.filter((key) => !process.env[key]);
if (missing.length > 0) {
  console.error(`Missing required environment variables: ${missing.join(', ')}`);
  process.exit(1);
}

const app = express();
const PORT = process.env.PORT || 3000;

// Security headers
app.use(helmet());

// CORS — driven by TRUSTED_ORIGINS env var (comma-separated, each must be a valid URL)
const allowedOrigins = process.env.TRUSTED_ORIGINS!.split(',').map((o) => {
  const trimmed = o.trim();
  try {
    new URL(trimmed);
    return trimmed;
  } catch {
    throw new Error(`Invalid TRUSTED_ORIGINS entry (not a valid URL): "${trimmed}"`);
  }
});
app.use(cors({ origin: allowedOrigins, credentials: true }));

// Rate limiting — disabled in test to avoid flaky tests
if (process.env.NODE_ENV !== 'test') {
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 20,
    message: { error: 'Too many requests, please try again later.' },
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use('/api/auth', authLimiter);

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute
    max: 60,
    message: { error: 'Too many requests, please try again later.' },
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use('/api/users', apiLimiter);
  app.use('/api/tickets', apiLimiter);
  app.use('/api/ai', apiLimiter);
}

// Better Auth must be mounted before express.json()
app.all('/api/auth/{*any}', toNodeHandler(auth));

// Limit request body size to prevent DoS via oversized payloads
app.use(express.json({ limit: '10kb' }));

app.use('/api/users', usersRouter);
app.use('/api/tickets', ticketsRouter);
app.use('/api/ai', aiRouter);
app.use('/api/webhooks', webhooksRouter);
app.use('/api/dashboard', dashboardRouter);

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

async function start() {
  await boss.start();

  await boss.createQueue('classify-ticket');
  await boss.createQueue('auto-resolve-ticket');

  await boss.work<{ ticketId: number; subject: string; body: string }>(
    'classify-ticket',
    { pollingIntervalSeconds: 5 },
    async ([job]) => {
      const { ticketId, subject, body } = job.data;
      const category = await classifyTicket(subject, body);
      if (category) {
        await prisma.ticket.update({ where: { id: ticketId }, data: { category } });
        console.log(`[classify-ticket] ticket #${ticketId} → ${category}`);
      }
    },
  );

  await boss.work<{ ticketId: number; subject: string; body: string; senderName: string | null }>(
    'auto-resolve-ticket',
    { pollingIntervalSeconds: 5 },
    async ([job]) => {
      const { ticketId, subject, body, senderName } = job.data;
      const result = await autoResolveTicket(subject, body, senderName);
      console.log(`[auto-resolve-ticket] ticket #${ticketId} → ${result.action}`);

      if (result.action === 'RESOLVE') {
        await prisma.$transaction([
          prisma.message.create({
            data: {
              body: result.reply,
              fromEmail: 'support@helpdesk.com',
              sentByAgent: true,
              ticketId,
            },
          }),
          prisma.ticket.update({
            where: { id: ticketId },
            data: { status: 'RESOLVED', resolvedByAi: true, resolvedAt: new Date() },
          }),
        ]);
      }
    },
  );

  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

start().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
