import { describe, it, expect, vi, beforeEach } from 'vitest'
vi.mock('better-auth/crypto', () => ({ hashPassword: vi.fn().mockResolvedValue('hashed-pw') }))
import request from 'supertest'
import express from 'express'
import usersRouter from './users'
import { prisma } from '../lib/prisma'
import { auth } from '../lib/auth'
import { Role } from '../enums/role.enum'

// prisma and auth are mocked globally via src/tests/setup.ts

// Build a minimal Express app that bypasses real auth middleware
// by injecting a pre-authenticated user onto req before the router.
function buildApp(userRole: 'admin' | 'agent' | null) {
  const app = express()
  app.use(express.json())

  // Stub the requireAdmin guard: replicate its logic using the mocked auth
  // so we test the route handler behaviour, not the middleware itself.
  // (Middleware is tested separately in auth.middleware.test.ts)
  app.use('/api/users', (req, _res, next) => {
    if (userRole) {
      ;(req as any).user = { id: 'u-1', role: userRole }
      ;(req as any).session = { id: 's-1' }
    }
    next()
  })

  // Mount the router with a mocked requireAdmin that reads from req.user
  app.use('/api/users', usersRouter)
  return app
}

// Shared admin session fixture used to satisfy requireAdmin in the router
const adminSession = {
  session: { id: 's-1', userId: 'u-1', token: 'tok', expiresAt: new Date() },
  user: { id: 'u-1', name: 'Admin', email: 'admin@helpdesk.com', role: Role.ADMIN },
}

const agentSession = {
  session: { id: 's-2', userId: 'u-2', token: 'tok2', expiresAt: new Date() },
  user: { id: 'u-2', name: 'Agent', email: 'agent@example.com', role: Role.AGENT },
}

// DB user fixtures returned by prisma.user.findUnique inside requireAdmin middleware
const activeAdmin = { id: 'u-1', name: 'Admin', email: 'admin@helpdesk.com', role: 'admin', deletedAt: null }
const activeAgent = { id: 'u-2', name: 'Agent', email: 'agent@example.com', role: 'agent', deletedAt: null }

beforeEach(() => vi.resetAllMocks())

// ---------------------------------------------------------------------------
// GET /api/users
// ---------------------------------------------------------------------------
describe('GET /api/users', () => {
  it('returns 200 and user list for admin', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(adminSession as any)
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(activeAdmin as any) // middleware check
    const users = [
      { id: 'u-1', name: 'Admin', email: 'admin@helpdesk.com', role: Role.ADMIN, createdAt: new Date() },
      { id: 'u-2', name: 'Agent', email: 'agent@example.com', role: Role.AGENT, createdAt: new Date() },
    ]
    vi.mocked(prisma.user.findMany).mockResolvedValue(users as any)

    const app = buildApp('admin')
    const res = await request(app).get('/api/users')

    expect(res.status).toBe(200)
    expect(res.body).toHaveLength(2)
    expect(res.body[0].email).toBe('admin@helpdesk.com')
  })

  it('returns 403 for agent role', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(agentSession as any)
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(activeAgent as any) // middleware check

    const app = buildApp('agent')
    const res = await request(app).get('/api/users')

    expect(res.status).toBe(403)
  })

  it('returns 401 for unauthenticated request', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(null as any)

    const app = buildApp(null)
    const res = await request(app).get('/api/users')

    expect(res.status).toBe(401)
  })
})

// ---------------------------------------------------------------------------
// POST /api/users
// ---------------------------------------------------------------------------
describe('POST /api/users', () => {
  it('returns 400 when required fields are missing', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(adminSession as any)
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(activeAdmin as any) // middleware check

    const app = buildApp('admin')
    const res = await request(app).post('/api/users').send({ name: 'Alice' })

    expect(res.status).toBe(400)
    expect(res.body.error).toMatch(/invalid input/i)
  })

  it('returns 409 when email already exists', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(adminSession as any)
    vi.mocked(prisma.user.findUnique)
      .mockResolvedValueOnce(activeAdmin as any)       // middleware check
      .mockResolvedValueOnce({ id: 'existing' } as any) // handler duplicate check

    const app = buildApp('admin')
    const res = await request(app)
      .post('/api/users')
      .send({ name: 'Alice', email: 'alice@example.com', password: 'pass1234' })

    expect(res.status).toBe(409)
    expect(res.body.error).toMatch(/already exists/)
  })

  it('creates user and returns 201 with user data', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(adminSession as any)
    vi.mocked(prisma.user.findUnique)
      .mockResolvedValueOnce(activeAdmin as any) // middleware check
      .mockResolvedValueOnce(null)               // duplicate check
      .mockResolvedValueOnce({                   // fetch after creation
        id: 'new-id',
        name: 'Alice',
        email: 'alice@example.com',
        role: Role.AGENT,
        createdAt: new Date(),
      } as any)
    vi.mocked(auth.api.signUpEmail).mockResolvedValue({} as any)

    const app = buildApp('admin')
    const res = await request(app)
      .post('/api/users')
      .send({ name: 'Alice', email: 'alice@example.com', password: 'Secret123!' })

    expect(res.status).toBe(201)
    expect(res.body.email).toBe('alice@example.com')
    expect(res.body.role).toBe(Role.AGENT)
  })

  it('returns 403 for agent role', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(agentSession as any)
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(activeAgent as any) // middleware check

    const app = buildApp('agent')
    const res = await request(app)
      .post('/api/users')
      .send({ name: 'X', email: 'x@x.com', password: 'pass' })

    expect(res.status).toBe(403)
  })
})

// ---------------------------------------------------------------------------
// DELETE /api/users/:id
// ---------------------------------------------------------------------------
describe('DELETE /api/users/:id', () => {
  it('returns 404 when user does not exist', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(adminSession as any)
    vi.mocked(prisma.user.findUnique)
      .mockResolvedValueOnce(activeAdmin as any) // middleware check
      .mockResolvedValueOnce(null)               // handler target lookup

    const app = buildApp('admin')
    const res = await request(app).delete('/api/users/nonexistent')

    expect(res.status).toBe(404)
    expect(res.body.error).toMatch(/not found/i)
  })

  it('returns 403 when trying to delete an admin user', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(adminSession as any)
    vi.mocked(prisma.user.findUnique)
      .mockResolvedValueOnce(activeAdmin as any)            // middleware check
      .mockResolvedValueOnce({ id: 'u-1', role: 'admin' } as any) // handler target lookup

    const app = buildApp('admin')
    const res = await request(app).delete('/api/users/u-1')

    expect(res.status).toBe(403)
    expect(res.body.error).toMatch(/admin/i)
  })

  it('deletes agent user and returns 204', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(adminSession as any)
    vi.mocked(prisma.user.findUnique)
      .mockResolvedValueOnce(activeAdmin as any)                                    // middleware check
      .mockResolvedValueOnce({ id: 'u-2', role: Role.AGENT, deletedAt: null } as any) // handler target lookup
    vi.mocked(prisma.ticket.updateMany).mockResolvedValue({ count: 0 } as any)
    vi.mocked(prisma.session.deleteMany).mockResolvedValue({ count: 1 } as any)
    vi.mocked(prisma.user.update).mockResolvedValue({} as any)

    const app = buildApp('admin')
    const res = await request(app).delete('/api/users/u-2')

    expect(res.status).toBe(204)
    expect(vi.mocked(prisma.user.update)).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'u-2' } })
    )
    expect(vi.mocked(prisma.session.deleteMany)).toHaveBeenCalledWith({ where: { userId: 'u-2' } })
  })

  it('unassigns tickets when deleting agent', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(adminSession as any)
    vi.mocked(prisma.user.findUnique)
      .mockResolvedValueOnce(activeAdmin as any)                                    // middleware check
      .mockResolvedValueOnce({ id: 'u-2', role: Role.AGENT, deletedAt: null } as any) // handler target lookup
    vi.mocked(prisma.ticket.updateMany).mockResolvedValue({ count: 2 } as any)
    vi.mocked(prisma.session.deleteMany).mockResolvedValue({ count: 1 } as any)
    vi.mocked(prisma.user.update).mockResolvedValue({} as any)

    const app = buildApp('admin')
    const res = await request(app).delete('/api/users/u-2')

    expect(res.status).toBe(204)
    expect(vi.mocked(prisma.ticket.updateMany)).toHaveBeenCalledWith({
      where: { assignedToId: 'u-2' },
      data: { assignedToId: null },
    })
  })

  it('returns 403 for agent role', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(agentSession as any)
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(activeAgent as any) // middleware check

    const app = buildApp('agent')
    const res = await request(app).delete('/api/users/u-2')

    expect(res.status).toBe(403)
  })
})

// ---------------------------------------------------------------------------
// PATCH /api/users/:id
// ---------------------------------------------------------------------------
describe('PATCH /api/users/:id', () => {
  const patchBody = { name: 'Updated Name', email: 'updated@example.com' }
  const agentUser = { id: 'u-2', name: 'Agent', email: 'agent@example.com', role: 'agent', deletedAt: null }

  it('returns 404 for unknown id', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(adminSession as any)
    vi.mocked(prisma.user.findUnique)
      .mockResolvedValueOnce(activeAdmin as any) // middleware check
      .mockResolvedValueOnce(null)               // handler target lookup

    const app = buildApp('admin')
    const res = await request(app).patch('/api/users/nonexistent').send(patchBody)

    expect(res.status).toBe(404)
  })

  it('returns 404 for soft-deleted user', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(adminSession as any)
    vi.mocked(prisma.user.findUnique)
      .mockResolvedValueOnce(activeAdmin as any)
      .mockResolvedValueOnce({ id: 'u-2', role: 'agent', deletedAt: new Date() } as any)

    const app = buildApp('admin')
    const res = await request(app).patch('/api/users/u-2').send(patchBody)

    expect(res.status).toBe(404)
  })

  it('returns 403 when target is an admin', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(adminSession as any)
    vi.mocked(prisma.user.findUnique)
      .mockResolvedValueOnce(activeAdmin as any)
      .mockResolvedValueOnce({ id: 'u-3', role: 'admin', deletedAt: null } as any)

    const app = buildApp('admin')
    const res = await request(app).patch('/api/users/u-3').send(patchBody)

    expect(res.status).toBe(403)
    expect(res.body.error).toMatch(/admin/i)
  })

  it('returns 409 when new email belongs to active user', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(adminSession as any)
    vi.mocked(prisma.user.findUnique)
      .mockResolvedValueOnce(activeAdmin as any)   // middleware check
      .mockResolvedValueOnce(agentUser as any)     // handler target lookup
      .mockResolvedValueOnce({ id: 'u-9', email: 'updated@example.com', deletedAt: null } as any) // email conflict

    const app = buildApp('admin')
    const res = await request(app).patch('/api/users/u-2').send(patchBody)

    expect(res.status).toBe(409)
    expect(res.body.error).toMatch(/already exists/)
  })

  it('returns 409 when new email belongs to soft-deleted user', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(adminSession as any)
    vi.mocked(prisma.user.findUnique)
      .mockResolvedValueOnce(activeAdmin as any)
      .mockResolvedValueOnce(agentUser as any)
      .mockResolvedValueOnce({ id: 'u-9', email: 'updated@example.com', deletedAt: new Date() } as any)

    const app = buildApp('admin')
    const res = await request(app).patch('/api/users/u-2').send(patchBody)

    expect(res.status).toBe(409)
    expect(res.body.error).toMatch(/deleted/i)
  })

  it('updates name and email, returns 200 with updated user', async () => {
    const updatedUser = { id: 'u-2', name: 'Updated Name', email: 'updated@example.com', role: 'agent', createdAt: new Date() }
    vi.mocked(auth.api.getSession).mockResolvedValue(adminSession as any)
    vi.mocked(prisma.user.findUnique)
      .mockResolvedValueOnce(activeAdmin as any)   // middleware check
      .mockResolvedValueOnce(agentUser as any)     // handler target lookup
      .mockResolvedValueOnce(null)                 // email check — no conflict
    vi.mocked(prisma.user.update).mockResolvedValue(updatedUser as any)

    const app = buildApp('admin')
    const res = await request(app).patch('/api/users/u-2').send(patchBody)

    expect(res.status).toBe(200)
    expect(res.body.name).toBe('Updated Name')
    expect(res.body.email).toBe('updated@example.com')
  })

  it('updates password successfully', async () => {
    const sameEmailUser = { id: 'u-2', name: 'Agent', email: 'agent@example.com', role: 'agent', deletedAt: null }
    const updatedUser = { id: 'u-2', name: 'Agent', email: 'agent@example.com', role: 'agent', createdAt: new Date() }
    vi.mocked(auth.api.getSession).mockResolvedValue(adminSession as any)
    vi.mocked(prisma.user.findUnique)
      .mockResolvedValueOnce(activeAdmin as any)     // middleware check
      .mockResolvedValueOnce(sameEmailUser as any)   // handler target lookup (same email — no email check)
    vi.mocked(prisma.user.update).mockResolvedValue(updatedUser as any)
    vi.mocked(prisma.account.updateMany).mockResolvedValue({ count: 1 } as any)

    const app = buildApp('admin')
    const res = await request(app)
      .patch('/api/users/u-2')
      .send({ name: 'Agent', email: 'agent@example.com', password: 'NewPass123!' })

    expect(res.status).toBe(200)
  })

  it('returns 500 when credential account not found during password update', async () => {
    const sameEmailUser = { id: 'u-2', name: 'Agent', email: 'agent@example.com', role: 'agent', deletedAt: null }
    const updatedUser = { id: 'u-2', name: 'Agent', email: 'agent@example.com', role: 'agent', createdAt: new Date() }
    vi.mocked(auth.api.getSession).mockResolvedValue(adminSession as any)
    vi.mocked(prisma.user.findUnique)
      .mockResolvedValueOnce(activeAdmin as any)
      .mockResolvedValueOnce(sameEmailUser as any)
    vi.mocked(prisma.user.update).mockResolvedValue(updatedUser as any)
    vi.mocked(prisma.account.updateMany).mockResolvedValue({ count: 0 } as any)

    const app = buildApp('admin')
    const res = await request(app)
      .patch('/api/users/u-2')
      .send({ name: 'Agent', email: 'agent@example.com', password: 'NewPass123!' })

    expect(res.status).toBe(500)
  })

  it('returns 403 for agent role (non-admin caller)', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(agentSession as any)
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(activeAgent as any) // middleware check

    const app = buildApp('agent')
    const res = await request(app).patch('/api/users/u-2').send(patchBody)

    expect(res.status).toBe(403)
  })
})
