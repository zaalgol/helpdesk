import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { toNodeHandler } from 'better-auth/node';
import { auth } from './lib/auth';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors({ origin: 'http://localhost:5173', credentials: true }));

// Better Auth must be mounted before express.json()
app.all('/api/auth/{*any}', toNodeHandler(auth));

app.use(express.json());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// Test routes — remove before production
import { requireAuth, requireAdmin } from './middleware/auth.middleware';

app.get('/test/protected', requireAuth, (req, res) => {
  res.json({ message: 'Authenticated', user: req.user });
});

app.get('/test/admin', requireAdmin, (req, res) => {
  res.json({ message: 'Admin access granted', user: req.user });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
