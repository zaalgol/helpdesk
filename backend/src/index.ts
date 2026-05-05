import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import dotenv from 'dotenv';
import path from 'path';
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
import { getPublicBaseUrl, getTrustedOrigins } from './lib/env';
import { classifyTicket, autoResolveTicket } from './lib/ollama';
import { sendReplyEmail } from './lib/mailer';

dotenv.config({ path: process.env.NODE_ENV === 'test' ? '.env.test' : '.env' });

// Core vars required for all environments; email vars are validated at send time
const REQUIRED_ENV_VARS = ['DATABASE_URL', 'BETTER_AUTH_SECRET'];

// createApp builds middleware and routes without side effects.
// Export it so integration tests can import the app without starting workers or listening.
export function createApp() {
  const app = express();
  app.set('trust proxy', process.env.NODE_ENV === 'production' ? 1 : false);

  // Security headers — CSP is configured to allow Google Fonts (used by the frontend)
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
        fontSrc: ["'self'", "https://fonts.gstatic.com"],
        imgSrc: ["'self'", "data:", "blob:"],
        connectSrc: ["'self'"],
      },
    },
  }));

  // CORS - defaults to the public app URL; TRUSTED_ORIGINS can add more.
  const allowedOrigins = getTrustedOrigins();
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

    // Stricter limiter for AI endpoints — these are expensive and slow
    const aiLimiter = rateLimit({
      windowMs: 60 * 1000, // 1 minute
      max: 10,
      message: { error: 'Too many AI requests, please try again later.' },
      standardHeaders: true,
      legacyHeaders: false,
    });
    app.use('/api/ai', aiLimiter);

    // Webhook limiter — public endpoint, protect against spam
    const webhookLimiter = rateLimit({
      windowMs: 60 * 1000, // 1 minute
      max: 30,
      message: { error: 'Too many requests, please try again later.' },
      standardHeaders: true,
      legacyHeaders: false,
    });
    app.use('/api/webhooks', webhookLimiter);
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

  // In production: serve the built frontend SPA and fall back to index.html
  // so that client-side routes (e.g. /tickets/123) are handled by React Router.
  if (process.env.NODE_ENV === 'production') {
    const frontendDist = path.join(__dirname, '..', '..', 'frontend', 'dist');
    app.use(express.static(frontendDist));
    app.get('/{*any}', (_req, res) => {
      res.sendFile(path.join(frontendDist, 'index.html'));
    });
  }

  return app;
}

async function start() {
  // Fail fast if required env vars are missing
  const missing = REQUIRED_ENV_VARS.filter((key) => !process.env[key]);
  if (!getPublicBaseUrl()) missing.push('BETTER_AUTH_URL or RAILWAY_PUBLIC_DOMAIN');
  if (getTrustedOrigins().length === 0) missing.push('TRUSTED_ORIGINS or public app URL');

  if (missing.length > 0) {
    console.error(`Missing required environment variables: ${missing.join(', ')}`);
    process.exit(1);
  }

  const app = createApp();
  const PORT = process.env.PORT || 3000;

  await boss.start();

  await boss.createQueue('classify-ticket');
  await boss.createQueue('auto-resolve-ticket');

  await boss.work<{ ticketId: number; subject: string; body: string }>(
    'classify-ticket',
    { pollingIntervalSeconds: 5 },
    async ([job]) => {
      const { ticketId, subject, body } = job.data;

      // Re-read ticket to guard against race with manual categorization
      const current = await prisma.ticket.findUnique({ where: { id: ticketId } });
      if (!current || current.category !== null) return;

      const category = await classifyTicket(subject, body);
      if (category) {
        // Conditional update — only applies if category is still null
        await prisma.ticket.updateMany({ where: { id: ticketId, category: null }, data: { category } });
        console.log(`[classify-ticket] ticket #${ticketId} -> ${category}`);
      }
    },
  );

  await boss.work<{ ticketId: number; subject: string; body: string; senderName: string | null }>(
    'auto-resolve-ticket',
    { pollingIntervalSeconds: 5 },
    async ([job]) => {
      const { ticketId, subject, body, senderName } = job.data;

      // Re-read ticket to guard against race with agent action
      const current = await prisma.ticket.findUnique({
        where: { id: ticketId },
        include: { messages: { take: 1 } },
      });
      if (!current || current.status !== 'OPEN' || current.messages.length > 0) return;

      const result = await autoResolveTicket(subject, body, senderName);
      console.log(`[auto-resolve-ticket] ticket #${ticketId} -> ${result.action}`);

      if (result.action === 'RESOLVE') {
        const fromEmail = process.env.SENDGRID_FROM_EMAIL ?? 'support@helpdesk.com';
        await prisma.$transaction([
          prisma.message.create({
            data: {
              body: result.reply,
              fromEmail,
              sentByAgent: true,
              ticketId,
            },
          }),
          prisma.ticket.update({
            where: { id: ticketId },
            data: { status: 'RESOLVED', resolvedByAi: true, resolvedAt: new Date() },
          }),
        ]);
        // Email the customer the AI-generated reply
        sendReplyEmail({
          to: current.senderEmail,
          subject: current.subject,
          body: result.reply,
        }).catch(err => console.error('[auto-resolve-ticket] failed to send email for ticket', ticketId, err));
      }
    },
  );

  const server = app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });

  // Graceful shutdown — allow in-flight requests and jobs to finish
  async function shutdown() {
    console.log('Shutting down...');
    server.close(async () => {
      await boss.stop();
      await prisma.$disconnect();
      process.exit(0);
    });
  }
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

start().catch(err => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
