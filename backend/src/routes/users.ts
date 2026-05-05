import { Router } from 'express';
import { z } from 'zod';
import { hashPassword } from 'better-auth/crypto';
import { auth } from '../lib/auth';
import { prisma } from '../lib/prisma';
import { requireAuth, requireAdmin } from '../middleware/auth.middleware';
import { validate } from '../middleware/validate.middleware';

const createUserSchema = z.object({
  name: z.string().min(3, 'Name must be at least 3 characters'),
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

const updateUserSchema = z.object({
  name: z.string().min(3, 'Name must be at least 3 characters'),
  email: z.string().email('Invalid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters').optional(),
});

const router = Router();

// GET /api/users/agents — list active agents (any authenticated user)
router.get('/agents', requireAuth, async (_req, res) => {
  const agents = await prisma.user.findMany({
    where: { deletedAt: null, role: 'agent' },
    select: { id: true, name: true },
    orderBy: { name: 'asc' },
  });
  res.json(agents);
});

// GET /api/users — list all users (admin only)
router.get('/', requireAdmin, async (_req, res) => {
  const users = await prisma.user.findMany({
    where: { deletedAt: null },
    select: { id: true, name: true, email: true, role: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
  });
  res.json(users);
});

// POST /api/users — create a new agent (admin only)
// If the email belongs to a soft-deleted user, restore that user instead.
router.post('/', requireAdmin, validate(createUserSchema), async (req, res) => {
  const { name, email, password } = req.body;

  const existing = await prisma.user.findUnique({ where: { email } });

  if (existing && existing.deletedAt) {
    // Restore the previously deleted agent: update name, reset password, clear deletedAt.
    const hashed = await hashPassword(password);
    await prisma.account.updateMany({
      where: { userId: existing.id, providerId: 'credential' },
      data: { password: hashed },
    });
    const restored = await prisma.user.update({
      where: { id: existing.id },
      data: { name, deletedAt: null },
      select: { id: true, name: true, email: true, role: true, createdAt: true },
    });
    res.status(201).json(restored);
    return;
  }

  if (existing) {
    res.status(409).json({ error: 'A user with that email already exists' });
    return;
  }

  await auth.api.signUpEmail({ body: { name, email, password } });

  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, name: true, email: true, role: true, createdAt: true },
  });
  if (!user) {
    res.status(500).json({ error: 'User creation failed' });
    return;
  }

  res.status(201).json(user);
});

// PATCH /api/users/:id — update an agent (admin only)
router.patch('/:id', requireAdmin, validate(updateUserSchema), async (req, res) => {
  const id = req.params.id as string;
  const { name, email, password } = req.body;

  const user = await prisma.user.findUnique({ where: { id } });
  if (!user || user.deletedAt) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  if (user.role === 'admin') {
    res.status(403).json({ error: 'Cannot edit admin users' });
    return;
  }

  if (email !== user.email) {
    const emailOwner = await prisma.user.findUnique({ where: { email } });
    if (emailOwner && emailOwner.deletedAt) {
      res.status(409).json({ error: 'That email belongs to a deleted user. Re-create that agent to restore them.' });
      return;
    }
    if (emailOwner) {
      res.status(409).json({ error: 'A user with that email already exists' });
      return;
    }
  }

  const updated = await prisma.user.update({
    where: { id },
    data: { name, email },
    select: { id: true, name: true, email: true, role: true, createdAt: true },
  });

  if (password) {
    const hashed = await hashPassword(password);
    const { count } = await prisma.account.updateMany({
      where: { userId: id, providerId: 'credential' },
      data: { password: hashed },
    });
    if (count === 0) {
      res.status(500).json({ error: 'Failed to update password: credential account not found' });
      return;
    }
  }

  res.json(updated);
});

// DELETE /api/users/:id — soft-delete an agent (admin only)
router.delete('/:id', requireAdmin, async (req, res) => {
  const id = req.params.id as string;

  const user = await prisma.user.findUnique({ where: { id } });
  if (!user || user.deletedAt) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  if (user.role === 'admin') {
    res.status(403).json({ error: 'Cannot delete admin users' });
    return;
  }

  await prisma.$transaction([
    prisma.ticket.updateMany({ where: { assignedToId: id }, data: { assignedToId: null } }),
    prisma.session.deleteMany({ where: { userId: id } }),
    prisma.user.update({ where: { id }, data: { deletedAt: new Date() } }),
  ]);
  res.status(204).send();
});

export default router;
