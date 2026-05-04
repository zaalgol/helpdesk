import { describe, it, expect, vi, beforeEach } from 'vitest'
import { Request, Response, NextFunction } from 'express'
import { requireAuth, requireAdmin } from './auth.middleware'
import { auth } from '../lib/auth'
import { prisma } from '../lib/prisma'
import { Role } from '../enums/role.enum'

// auth and prisma are mocked globally via src/tests/setup.ts
const mockGetSession = vi.mocked(auth.api.getSession)
const mockFindUnique = vi.mocked(prisma.user.findUnique)

// Minimal Express mock helpers
function makeRes() {
  const res = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  } as unknown as Response
  return res
}

function makeReq(headers: Record<string, string> = {}): Request {
  return { headers } as unknown as Request
}

const next: NextFunction = vi.fn()

// Shared session fixtures
const agentSession = {
  session: { id: 'sess-1', userId: 'user-1', token: 'tok', expiresAt: new Date() },
  user: { id: 'user-1', name: 'Agent', email: 'agent@example.com', role: Role.AGENT },
}

const adminSession = {
  session: { id: 'sess-2', userId: 'user-2', token: 'tok2', expiresAt: new Date() },
  user: { id: 'user-2', name: 'Admin', email: 'admin@helpdesk.com', role: Role.ADMIN },
}

// Shared active user fixtures (deletedAt: null = not soft-deleted)
const activeAgentUser = {
  id: 'user-1',
  name: 'Agent',
  email: 'agent@example.com',
  role: Role.AGENT,
  deletedAt: null,
}

const activeAdminUser = {
  id: 'user-2',
  name: 'Admin',
  email: 'admin@helpdesk.com',
  role: Role.ADMIN,
  deletedAt: null,
}

beforeEach(() => {
  vi.clearAllMocks()
})

// ---------------------------------------------------------------------------
// requireAuth
// ---------------------------------------------------------------------------
describe('requireAuth', () => {
  it('returns 401 when no session exists', async () => {
    mockGetSession.mockResolvedValueOnce(null)
    const req = makeReq()
    const res = makeRes()

    await requireAuth(req, res, next)

    expect(res.status).toHaveBeenCalledWith(401)
    expect(res.json).toHaveBeenCalledWith({ error: 'Unauthorized' })
    expect(next).not.toHaveBeenCalled()
  })

  it('calls next() and attaches user + session when session is valid', async () => {
    mockGetSession.mockResolvedValueOnce(agentSession as any)
    mockFindUnique.mockResolvedValueOnce(activeAgentUser as any)
    const req = makeReq()
    const res = makeRes()

    await requireAuth(req, res, next)

    expect(next).toHaveBeenCalledOnce()
    expect((req as any).user).toEqual(agentSession.user)
    expect((req as any).session).toEqual(agentSession.session)
    expect(res.status).not.toHaveBeenCalled()
  })

  it('works for admin users too', async () => {
    mockGetSession.mockResolvedValueOnce(adminSession as any)
    mockFindUnique.mockResolvedValueOnce(activeAdminUser as any)
    const req = makeReq()
    const res = makeRes()

    await requireAuth(req, res, next)

    expect(next).toHaveBeenCalledOnce()
    expect((req as any).user.role).toBe(Role.ADMIN)
  })

  it('returns 401 when session is valid but user has been soft-deleted', async () => {
    mockGetSession.mockResolvedValueOnce(agentSession as any)
    mockFindUnique.mockResolvedValueOnce({ ...activeAgentUser, deletedAt: new Date() } as any)
    const req = makeReq()
    const res = makeRes()

    await requireAuth(req, res, next)

    expect(res.status).toHaveBeenCalledWith(401)
    expect(res.json).toHaveBeenCalledWith({ error: 'Unauthorized' })
    expect(next).not.toHaveBeenCalled()
  })

  it('returns 401 when session is valid but user row does not exist', async () => {
    mockGetSession.mockResolvedValueOnce(agentSession as any)
    mockFindUnique.mockResolvedValueOnce(null)
    const req = makeReq()
    const res = makeRes()

    await requireAuth(req, res, next)

    expect(res.status).toHaveBeenCalledWith(401)
    expect(res.json).toHaveBeenCalledWith({ error: 'Unauthorized' })
    expect(next).not.toHaveBeenCalled()
  })
})

// ---------------------------------------------------------------------------
// requireAdmin
// ---------------------------------------------------------------------------
describe('requireAdmin', () => {
  it('returns 401 when no session exists', async () => {
    mockGetSession.mockResolvedValueOnce(null)
    const req = makeReq()
    const res = makeRes()

    await requireAdmin(req, res, next)

    expect(res.status).toHaveBeenCalledWith(401)
    expect(res.json).toHaveBeenCalledWith({ error: 'Unauthorized' })
    expect(next).not.toHaveBeenCalled()
  })

  it('returns 403 when session belongs to an agent (non-admin)', async () => {
    mockGetSession.mockResolvedValueOnce(agentSession as any)
    mockFindUnique.mockResolvedValueOnce(activeAgentUser as any)
    const req = makeReq()
    const res = makeRes()

    await requireAdmin(req, res, next)

    expect(res.status).toHaveBeenCalledWith(403)
    expect(res.json).toHaveBeenCalledWith({ error: 'Forbidden' })
    expect(next).not.toHaveBeenCalled()
  })

  it('calls next() and attaches user + session for admin role', async () => {
    mockGetSession.mockResolvedValueOnce(adminSession as any)
    mockFindUnique.mockResolvedValueOnce(activeAdminUser as any)
    const req = makeReq()
    const res = makeRes()

    await requireAdmin(req, res, next)

    expect(next).toHaveBeenCalledOnce()
    expect((req as any).user).toEqual(adminSession.user)
    expect((req as any).session).toEqual(adminSession.session)
  })

  it('does not call next() for an agent even with a valid session', async () => {
    mockGetSession.mockResolvedValueOnce(agentSession as any)
    mockFindUnique.mockResolvedValueOnce(activeAgentUser as any)
    const req = makeReq()
    const res = makeRes()

    await requireAdmin(req, res, next)

    expect(next).not.toHaveBeenCalled()
  })

  it('returns 401 when session is valid but user has been soft-deleted', async () => {
    mockGetSession.mockResolvedValueOnce(adminSession as any)
    mockFindUnique.mockResolvedValueOnce({ ...activeAdminUser, deletedAt: new Date() } as any)
    const req = makeReq()
    const res = makeRes()

    await requireAdmin(req, res, next)

    expect(res.status).toHaveBeenCalledWith(401)
    expect(res.json).toHaveBeenCalledWith({ error: 'Unauthorized' })
    expect(next).not.toHaveBeenCalled()
  })

  it('returns 401 when session is valid but user row does not exist', async () => {
    mockGetSession.mockResolvedValueOnce(adminSession as any)
    mockFindUnique.mockResolvedValueOnce(null)
    const req = makeReq()
    const res = makeRes()

    await requireAdmin(req, res, next)

    expect(res.status).toHaveBeenCalledWith(401)
    expect(res.json).toHaveBeenCalledWith({ error: 'Unauthorized' })
    expect(next).not.toHaveBeenCalled()
  })

  it('returns 403 when user role in database is agent even if session says admin', async () => {
    mockGetSession.mockResolvedValueOnce(adminSession as any)
    mockFindUnique.mockResolvedValueOnce({ ...activeAdminUser, role: Role.AGENT } as any)
    const req = makeReq()
    const res = makeRes()

    await requireAdmin(req, res, next)

    expect(res.status).toHaveBeenCalledWith(403)
    expect(res.json).toHaveBeenCalledWith({ error: 'Forbidden' })
    expect(next).not.toHaveBeenCalled()
  })
})
