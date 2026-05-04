import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth.middleware';

const router = Router();

// GET /api/dashboard — aggregate stats for the dashboard
router.get('/', requireAuth, async (_req, res) => {
  const [total, open, aiResolved, resolvedCount, resolved] = await Promise.all([
    prisma.ticket.count(),
    prisma.ticket.count({ where: { status: 'OPEN' } }),
    // Count AI-resolved tickets that are still in a resolved/closed state
    prisma.ticket.count({ where: { resolvedByAi: true, status: { in: ['RESOLVED', 'CLOSED'] } } }),
    prisma.ticket.count({ where: { status: { in: ['RESOLVED', 'CLOSED'] } } }),
    // Only include tickets that are currently resolved/closed to exclude reopened tickets
    prisma.ticket.findMany({
      where: { resolvedAt: { not: null }, status: { in: ['RESOLVED', 'CLOSED'] } },
      select: { createdAt: true, resolvedAt: true },
    }),
  ]);

  // AI resolution rate = AI-resolved / all resolved (not all tickets)
  const aiResolvedPercent = resolvedCount > 0 ? Math.round((aiResolved / resolvedCount) * 100 * 10) / 10 : 0;

  const avgResolutionMs =
    resolved.length > 0
      ? Math.round(
          resolved.reduce(
            (sum, t) => sum + (t.resolvedAt!.getTime() - t.createdAt.getTime()),
            0,
          ) / resolved.length,
        )
      : null;

  res.json({ total, open, aiResolved, aiResolvedPercent, avgResolutionMs });
});

export default router;
