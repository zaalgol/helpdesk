import { Request, Response, NextFunction } from 'express';
import { auth } from '../lib/auth';
import { fromNodeHeaders } from 'better-auth/node';
import { Role } from '../enums/role.enum';
import { prisma } from '../lib/prisma';

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const session = await auth.api.getSession({
    headers: fromNodeHeaders(req.headers),
  });

  if (!session) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  // Re-check the user in the database so that soft-deleted users are rejected
  // even while their Better Auth session is still valid.
  const user = await prisma.user.findUnique({ where: { id: session.user.id } });
  if (!user || user.deletedAt) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  req.user = session.user;
  req.session = session.session;
  next();
}

export async function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const session = await auth.api.getSession({
    headers: fromNodeHeaders(req.headers),
  });

  if (!session) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  // Read role from the database so that role changes take effect immediately
  // without waiting for session expiry. Also rejects soft-deleted users.
  const user = await prisma.user.findUnique({ where: { id: session.user.id } });
  if (!user || user.deletedAt) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  if (user.role !== Role.ADMIN) {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  req.user = session.user;
  req.session = session.session;
  next();
}
