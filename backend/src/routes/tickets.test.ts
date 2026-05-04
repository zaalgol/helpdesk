import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../lib/boss', () => ({ default: { send: vi.fn().mockResolvedValue(undefined) } }))
vi.mock('../lib/mailer', () => ({ sendReplyEmail: vi.fn().mockResolvedValue(undefined) }))

// Override the global prisma mock with additional methods needed by the tickets router
vi.mock('../lib/prisma', () => ({
  prisma: {
    ticket: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      count: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
    },
    message: {
      create: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
    },
    $transaction: vi.fn((ops: Promise<unknown>[]) => Promise.all(ops)),
  },
}))

import request from 'supertest'
import express from 'express'
import ticketsRouter from './tickets'
import { prisma } from '../lib/prisma'
import { auth } from '../lib/auth'

// Build a minimal Express app that injects auth state before the router
function buildApp(userRole: 'admin' | 'agent' | null) {
  const app = express()
  app.use(express.json())

  app.use('/api/tickets', (req, _res, next) => {
    if (userRole) {
      ;(req as any).user = { id: 'u-1', role: userRole, email: 'agent@example.com' }
      ;(req as any).session = { id: 's-1' }
    }
    next()
  })

  app.use('/api/tickets', ticketsRouter)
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
// GET /api/tickets
// ---------------------------------------------------------------------------
describe('GET /api/tickets', () => {
  it('returns paginated list of tickets with total/page/pageSize', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(agentSession as any)
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(activeAgent as any)

    const tickets = [
      {
        id: 1,
        subject: 'Help needed',
        senderEmail: 'student@example.com',
        senderName: 'Student One',
        status: 'OPEN',
        category: null,
        createdAt: new Date(),
        assignedTo: null,
      },
    ]
    vi.mocked(prisma.ticket.count).mockResolvedValueOnce(1 as any)
    vi.mocked(prisma.ticket.findMany).mockResolvedValueOnce(tickets as any)

    const app = buildApp('agent')
    const res = await request(app).get('/api/tickets')

    expect(res.status).toBe(200)
    expect(res.body.data).toHaveLength(1)
    expect(res.body.total).toBe(1)
    expect(res.body.page).toBe(1)
    expect(res.body.pageSize).toBe(20)
  })

  it('returns 401 when no session', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(null as any)

    const app = buildApp(null)
    const res = await request(app).get('/api/tickets')

    expect(res.status).toBe(401)
  })
})

// ---------------------------------------------------------------------------
// GET /api/tickets/:id
// ---------------------------------------------------------------------------
describe('GET /api/tickets/:id', () => {
  it('returns ticket with messages when found', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(agentSession as any)
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(activeAgent as any)

    const ticket = {
      id: 1,
      subject: 'Test ticket',
      senderEmail: 'student@example.com',
      senderName: 'Student One',
      body: 'Help!',
      status: 'OPEN',
      category: 'GENERAL_QUESTION',
      createdAt: new Date(),
      resolvedAt: null,
      resolvedByAi: false,
      assignedTo: null,
      messages: [],
    }
    vi.mocked(prisma.ticket.findUnique).mockResolvedValueOnce(ticket as any)

    const app = buildApp('agent')
    const res = await request(app).get('/api/tickets/1')

    expect(res.status).toBe(200)
    expect(res.body.id).toBe(1)
    expect(res.body.subject).toBe('Test ticket')
    expect(res.body.messages).toEqual([])
  })

  it('returns 404 for unknown id', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(agentSession as any)
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(activeAgent as any)
    vi.mocked(prisma.ticket.findUnique).mockResolvedValueOnce(null as any)

    const app = buildApp('agent')
    const res = await request(app).get('/api/tickets/9999')

    expect(res.status).toBe(404)
    expect(res.body.error).toMatch(/not found/i)
  })

  it('returns 400 for non-numeric id', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(agentSession as any)
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(activeAgent as any)

    const app = buildApp('agent')
    const res = await request(app).get('/api/tickets/not-a-number')

    expect(res.status).toBe(400)
    expect(res.body.error).toMatch(/invalid ticket id/i)
  })
})

// ---------------------------------------------------------------------------
// PATCH /api/tickets/:id
// ---------------------------------------------------------------------------
describe('PATCH /api/tickets/:id', () => {
  it('returns 404 for unknown ticket id', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(agentSession as any)
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(activeAgent as any)
    vi.mocked(prisma.ticket.findUnique).mockResolvedValueOnce(null as any)

    const app = buildApp('agent')
    const res = await request(app).patch('/api/tickets/9999').send({ status: 'RESOLVED' })

    expect(res.status).toBe(404)
    expect(res.body.error).toMatch(/not found/i)
  })

  it('returns 400 for non-numeric id', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(agentSession as any)
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(activeAgent as any)

    const app = buildApp('agent')
    const res = await request(app).patch('/api/tickets/abc').send({ status: 'RESOLVED' })

    expect(res.status).toBe(400)
    expect(res.body.error).toMatch(/invalid ticket id/i)
  })

  it('returns 400 when assignedToId is a non-existent user', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(agentSession as any)
    vi.mocked(prisma.user.findUnique)
      .mockResolvedValueOnce(activeAgent as any)           // middleware check
      .mockResolvedValueOnce(null as any)                  // assignee lookup — not found

    const existingTicket = { id: 1, status: 'OPEN', resolvedAt: null }
    vi.mocked(prisma.ticket.findUnique).mockResolvedValueOnce(existingTicket as any)

    const app = buildApp('agent')
    const res = await request(app).patch('/api/tickets/1').send({ assignedToId: 'no-such-user' })

    expect(res.status).toBe(400)
    expect(res.body.error).toMatch(/active agent/i)
  })

  it('returns 400 when assignedToId targets an admin user', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(agentSession as any)
    vi.mocked(prisma.user.findUnique)
      .mockResolvedValueOnce(activeAgent as any)                                    // middleware check
      .mockResolvedValueOnce({ id: 'u-admin', role: 'admin', deletedAt: null } as any) // assignee lookup

    const existingTicket = { id: 1, status: 'OPEN', resolvedAt: null }
    vi.mocked(prisma.ticket.findUnique).mockResolvedValueOnce(existingTicket as any)

    const app = buildApp('agent')
    const res = await request(app).patch('/api/tickets/1').send({ assignedToId: 'u-admin' })

    expect(res.status).toBe(400)
    expect(res.body.error).toMatch(/active agent/i)
  })

  it('returns 400 when assignedToId targets a soft-deleted user', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(agentSession as any)
    vi.mocked(prisma.user.findUnique)
      .mockResolvedValueOnce(activeAgent as any)                                           // middleware check
      .mockResolvedValueOnce({ id: 'u-2', role: 'agent', deletedAt: new Date() } as any) // assignee lookup — deleted

    const existingTicket = { id: 1, status: 'OPEN', resolvedAt: null }
    vi.mocked(prisma.ticket.findUnique).mockResolvedValueOnce(existingTicket as any)

    const app = buildApp('agent')
    const res = await request(app).patch('/api/tickets/1').send({ assignedToId: 'u-2' })

    expect(res.status).toBe(400)
    expect(res.body.error).toMatch(/active agent/i)
  })

  it('successfully updates status to RESOLVED and sets resolvedAt', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(agentSession as any)
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(activeAgent as any)

    const existingTicket = { id: 1, status: 'OPEN', resolvedAt: null }
    vi.mocked(prisma.ticket.findUnique).mockResolvedValueOnce(existingTicket as any)

    const updatedTicket = {
      id: 1,
      subject: 'Test ticket',
      senderEmail: 'student@example.com',
      senderName: 'Student One',
      status: 'RESOLVED',
      category: null,
      createdAt: new Date(),
      assignedTo: null,
    }
    vi.mocked(prisma.ticket.update).mockResolvedValueOnce(updatedTicket as any)

    const app = buildApp('agent')
    const res = await request(app).patch('/api/tickets/1').send({ status: 'RESOLVED' })

    expect(res.status).toBe(200)
    expect(res.body.status).toBe('RESOLVED')

    const updateCall = vi.mocked(prisma.ticket.update).mock.calls[0][0]
    expect(updateCall.data).toMatchObject({ status: 'RESOLVED', resolvedAt: expect.any(Date) })
  })

  it('clears resolvedAt when status changes back to OPEN', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(agentSession as any)
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(activeAgent as any)

    const existingTicket = { id: 1, status: 'RESOLVED', resolvedAt: new Date() }
    vi.mocked(prisma.ticket.findUnique).mockResolvedValueOnce(existingTicket as any)

    const updatedTicket = {
      id: 1,
      subject: 'Test ticket',
      senderEmail: 'student@example.com',
      senderName: 'Student One',
      status: 'OPEN',
      category: null,
      createdAt: new Date(),
      assignedTo: null,
    }
    vi.mocked(prisma.ticket.update).mockResolvedValueOnce(updatedTicket as any)

    const app = buildApp('agent')
    const res = await request(app).patch('/api/tickets/1').send({ status: 'OPEN' })

    expect(res.status).toBe(200)

    const updateCall = vi.mocked(prisma.ticket.update).mock.calls[0][0]
    expect(updateCall.data).toMatchObject({ status: 'OPEN', resolvedAt: null })
  })

  it('successfully unassigns (assignedToId: null) without triggering user lookup', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(agentSession as any)
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(activeAgent as any) // middleware only

    const existingTicket = { id: 1, status: 'OPEN', resolvedAt: null }
    vi.mocked(prisma.ticket.findUnique).mockResolvedValueOnce(existingTicket as any)

    const updatedTicket = {
      id: 1,
      subject: 'Test ticket',
      senderEmail: 'student@example.com',
      senderName: 'Student One',
      status: 'OPEN',
      category: null,
      createdAt: new Date(),
      assignedTo: null,
    }
    vi.mocked(prisma.ticket.update).mockResolvedValueOnce(updatedTicket as any)

    const app = buildApp('agent')
    const res = await request(app).patch('/api/tickets/1').send({ assignedToId: null })

    expect(res.status).toBe(200)
    // user.findUnique should only have been called once (middleware), not again for assignee
    expect(vi.mocked(prisma.user.findUnique)).toHaveBeenCalledTimes(1)
  })
})

// ---------------------------------------------------------------------------
// POST /api/tickets/:id/messages
// ---------------------------------------------------------------------------
describe('POST /api/tickets/:id/messages', () => {
  it('returns 404 for unknown ticket', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(agentSession as any)
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(activeAgent as any)
    vi.mocked(prisma.ticket.findUnique).mockResolvedValueOnce(null as any)

    const app = buildApp('agent')
    const res = await request(app).post('/api/tickets/9999/messages').send({ body: 'Hello!' })

    expect(res.status).toBe(404)
    expect(res.body.error).toMatch(/not found/i)
  })

  it('creates message and returns 201', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(agentSession as any)
    vi.mocked(prisma.user.findUnique).mockResolvedValueOnce(activeAgent as any)

    const ticket = {
      id: 1,
      subject: 'Test ticket',
      senderEmail: 'student@example.com',
      status: 'OPEN',
    }
    vi.mocked(prisma.ticket.findUnique).mockResolvedValueOnce(ticket as any)

    const message = {
      id: 10,
      body: 'Hello!',
      fromEmail: 'agent@example.com',
      sentByAgent: true,
      ticketId: 1,
      authorId: 'u-1',
      createdAt: new Date(),
      author: { id: 'u-1', name: 'Agent', role: 'agent' },
    }
    vi.mocked(prisma.message.create).mockResolvedValueOnce(message as any)

    const app = buildApp('agent')
    const res = await request(app).post('/api/tickets/1/messages').send({ body: 'Hello!' })

    expect(res.status).toBe(201)
    expect(res.body.body).toBe('Hello!')
    expect(res.body.sentByAgent).toBe(true)
  })

  it('returns 401 when no session', async () => {
    vi.mocked(auth.api.getSession).mockResolvedValue(null as any)

    const app = buildApp(null)
    const res = await request(app).post('/api/tickets/1/messages').send({ body: 'Hello!' })

    expect(res.status).toBe(401)
  })
})
