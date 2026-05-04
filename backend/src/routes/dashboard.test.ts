import { describe, it, expect, vi, beforeEach } from 'vitest'

// Override the global prisma mock with only what the dashboard router needs
vi.mock('../lib/prisma', () => ({
  prisma: {
    ticket: {
      count: vi.fn(),
      findMany: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
    },
  },
}))

import request from 'supertest'
import express from 'express'
import dashboardRouter from './dashboard'
import { prisma } from '../lib/prisma'
import { auth } from '../lib/auth'

// Build a minimal Express app that injects auth state before the router
function buildApp(userRole: 'admin' | 'agent' | null) {
  const app = express()
  app.use(express.json())

  app.use('/api/dashboard', (req, _res, next) => {
    if (userRole) {
      ;(req as any).user = { id: 'u-1', role: userRole, email: 'agent@example.com' }
      ;(req as any).session = { id: 's-1' }
    }
    next()
  })

  app.use('/api/dashboard', dashboardRouter)
  return app
}

// Shared fixtures
const agentSession = {
  session: { id: 's-1' },
  user: { id: 'u-1', email: 'agent@example.com' },
}

const activeAgent = { id: 'u-1', role: 'agent', deletedAt: null }

beforeEach(() => vi.resetAllMocks())

// ---------------------------------------------------------------------------
// GET /api/dashboard
// ---------------------------------------------------------------------------
describe('GET /api/dashboard', () => {
  it('returns dashboard stats with correct shape', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(agentSession as any)
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(activeAgent as any)

    // Four count calls: total, open, aiResolved, resolvedCount
    vi.mocked(prisma.ticket.count)
      .mockResolvedValueOnce(50 as any)  // total
      .mockResolvedValueOnce(20 as any)  // open
      .mockResolvedValueOnce(6 as any)   // aiResolved
      .mockResolvedValueOnce(30 as any)  // resolvedCount

    const now = Date.now()
    const resolved = [
      { createdAt: new Date(now - 60_000), resolvedAt: new Date(now) }, // 60 000 ms
      { createdAt: new Date(now - 120_000), resolvedAt: new Date(now) }, // 120 000 ms
    ]
    vi.mocked(prisma.ticket.findMany).mockResolvedValueOnce(resolved as any)

    const app = buildApp('agent')
    const res = await request(app).get('/api/dashboard')

    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({
      total: 50,
      open: 20,
      aiResolved: 6,
      aiResolvedPercent: expect.any(Number),
      avgResolutionMs: expect.any(Number),
    })
  })

  it('aiResolvedPercent is 0 when resolvedCount is 0', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(agentSession as any)
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(activeAgent as any)

    vi.mocked(prisma.ticket.count)
      .mockResolvedValueOnce(5 as any)  // total
      .mockResolvedValueOnce(5 as any)  // open
      .mockResolvedValueOnce(0 as any)  // aiResolved
      .mockResolvedValueOnce(0 as any)  // resolvedCount — zero to trigger the guard

    vi.mocked(prisma.ticket.findMany).mockResolvedValueOnce([] as any)

    const app = buildApp('agent')
    const res = await request(app).get('/api/dashboard')

    expect(res.status).toBe(200)
    expect(res.body.aiResolvedPercent).toBe(0)
  })

  it('avgResolutionMs is null when no tickets have resolvedAt', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(agentSession as any)
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(activeAgent as any)

    vi.mocked(prisma.ticket.count)
      .mockResolvedValueOnce(10 as any) // total
      .mockResolvedValueOnce(10 as any) // open
      .mockResolvedValueOnce(0 as any)  // aiResolved
      .mockResolvedValueOnce(0 as any)  // resolvedCount

    // No resolved tickets returned
    vi.mocked(prisma.ticket.findMany).mockResolvedValueOnce([] as any)

    const app = buildApp('agent')
    const res = await request(app).get('/api/dashboard')

    expect(res.status).toBe(200)
    expect(res.body.avgResolutionMs).toBeNull()
  })

  it('avgResolutionMs is calculated correctly from two resolved tickets', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(agentSession as any)
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(activeAgent as any)

    vi.mocked(prisma.ticket.count)
      .mockResolvedValueOnce(2 as any)  // total
      .mockResolvedValueOnce(0 as any)  // open
      .mockResolvedValueOnce(0 as any)  // aiResolved
      .mockResolvedValueOnce(2 as any)  // resolvedCount

    const base = new Date('2024-01-01T00:00:00Z')
    const resolved = [
      { createdAt: base, resolvedAt: new Date(base.getTime() + 60_000) },   // 60 000 ms
      { createdAt: base, resolvedAt: new Date(base.getTime() + 120_000) },  // 120 000 ms
    ]
    vi.mocked(prisma.ticket.findMany).mockResolvedValueOnce(resolved as any)

    const app = buildApp('agent')
    const res = await request(app).get('/api/dashboard')

    expect(res.status).toBe(200)
    expect(res.body.avgResolutionMs).toBe(90_000) // average of 60 000 and 120 000
  })

  it('aiResolvedPercent is calculated as a percentage of resolved/closed tickets', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(agentSession as any)
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(activeAgent as any)

    // 4 out of 10 resolved/closed tickets were resolved by AI → 40%
    vi.mocked(prisma.ticket.count)
      .mockResolvedValueOnce(20 as any)  // total
      .mockResolvedValueOnce(10 as any)  // open
      .mockResolvedValueOnce(4 as any)   // aiResolved
      .mockResolvedValueOnce(10 as any)  // resolvedCount

    vi.mocked(prisma.ticket.findMany).mockResolvedValueOnce([] as any)

    const app = buildApp('agent')
    const res = await request(app).get('/api/dashboard')

    expect(res.status).toBe(200)
    expect(res.body.aiResolvedPercent).toBe(40)
  })

  it('returns 401 when no session', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(null as any)

    const app = buildApp(null)
    const res = await request(app).get('/api/dashboard')

    expect(res.status).toBe(401)
  })
})
