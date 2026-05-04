import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { requireAuth } from '../middleware/auth.middleware';

const router = Router();

// GET /api/dashboard — aggregate stats for the dashboard
router.get('/', requireAuth, async (_req, res) => {
  const [total, open, aiResolved, resolved] = await Promise.all([
    prisma.ticket.count(),
    prisma.ticket.count({ where: { status: 'OPEN' } }),
    prisma.ticket.count({ where: { resolvedByAi: true } }),
    prisma.ticket.findMany({
      where: { resolvedAt: { not: null } },
      select: { createdAt: true, resolvedAt: true },
    }),
  ]);

  const aiResolvedPercent = total > 0 ? Math.round((aiResolved / total) * 100 * 10) / 10 : 0;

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
