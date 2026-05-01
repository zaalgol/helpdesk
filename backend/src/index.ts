import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import rateLimit from 'express-rate-limit';
import { toNodeHandler } from 'better-auth/node';
import { auth } from './lib/auth';
import { requireAuth, requireAdmin } from './middleware/auth.middleware';
import usersRouter from './routes/users';
import ticketsRouter from './routes/tickets';

dotenv.config({ path: process.env.NODE_ENV === 'test' ? '.env.test' : '.env' });

// Startup validation — fail fast if required env vars are missing
const REQUIRED_ENV_VARS = ['DATABASE_URL', 'BETTER_AUTH_SECRET', 'BETTER_AUTH_URL', 'TRUSTED_ORIGINS'];
const missing = REQUIRED_ENV_VARS.filter((key) => !process.env[key]);
if (missing.length > 0) {
  console.error(`Missing required environment variables: ${missing.join(', ')}`);
  process.exit(1);
}

const app = express();
const PORT = process.env.PORT || 3000;

// CORS — driven by TRUSTED_ORIGINS env var (comma-separated)
const allowedOrigins = process.env.TRUSTED_ORIGINS!.split(',').map((o) => o.trim());
app.use(cors({ origin: allowedOrigins, credentials: true }));

// Rate limiting on auth endpoints — disabled in test to avoid flaky tests
if (process.env.NODE_ENV !== 'test') {
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 20,
    message: { error: 'Too many requests, please try again later.' },
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use('/api/auth', authLimiter);
}

// Better Auth must be mounted before express.json()
app.all('/api/auth/{*any}', toNodeHandler(auth));

app.use(express.json());

app.use('/api/users', usersRouter);
app.use('/api/tickets', ticketsRouter);

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// Test routes — remove before production
app.get('/test/protected', requireAuth, (req, res) => {
  res.json({ message: 'Authenticated', user: req.user });
});

app.get('/test/admin', requireAdmin, (req, res) => {
  res.json({ message: 'Admin access granted', user: req.user });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
