import { Router } from 'express';
import { auth } from '../lib/auth';
import { prisma } from '../lib/prisma';
import { requireAdmin } from '../middleware/auth.middleware';

const router = Router();

// GET /api/users — list all users (admin only)
router.get('/', requireAdmin, async (_req, res) => {
  const users = await prisma.user.findMany({
    select: { id: true, name: true, email: true, role: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
  });
  res.json(users);
});

// POST /api/users — create a new agent (admin only)
router.post('/', requireAdmin, async (req, res) => {
  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    res.status(400).json({ error: 'name, email, and password are required' });
    return;
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    res.status(409).json({ error: 'A user with that email already exists' });
    return;
  }

  await auth.api.signUpEmail({ body: { name, email, password } });

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, name: true, email: true, role: true, createdAt: true },
  });

  res.status(201).json(user);
});

// DELETE /api/users/:id — delete an agent (admin only)
router.delete('/:id', requireAdmin, async (req, res) => {
  const { id } = req.params;

  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  if (user.role === 'admin') {
    res.status(403).json({ error: 'Cannot delete admin users' });
    return;
  }

  await prisma.user.delete({ where: { id } });
  res.status(204).send();
});

export default router;
