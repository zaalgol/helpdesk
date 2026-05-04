import { describe, it, expect, vi, beforeAll, beforeEach } from 'vitest'

vi.mock('../lib/prisma', () => ({
  prisma: {
    ticket: { create: vi.fn() },
    user: { findUnique: vi.fn() },
  },
}))

vi.mock('../lib/boss', () => ({
  default: { send: vi.fn().mockResolvedValue(undefined) },
}))

vi.mock('../lib/auth', () => ({
  auth: { api: { getSession: vi.fn() } },
}))

// keyValues is a shared mock so individual tests can change its return value.
// The class mock uses a regular function so `new Parse(...)` works correctly.
const mockKeyValues = vi.fn().mockReturnValue({
  from: 'John Doe <john@example.com>',
  subject: 'Test subject',
  text: 'Test body',
})

vi.mock('@sendgrid/inbound-mail-parser', () => {
  return {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    default: vi.fn().mockImplementation(function () {
      return { keyValues: mockKeyValues }
    }),
  }
})

import request from 'supertest'
import express from 'express'
import webhooksRouter from './webhooks'
import { prisma } from '../lib/prisma'
import boss from '../lib/boss'

// ---------------------------------------------------------------------------
// App factory — no auth injection; webhook uses ?secret= query param
// ---------------------------------------------------------------------------
function buildApp() {
  const app = express()
  app.use('/api/webhooks', webhooksRouter)
  return app
}

const SECRET = 'test-secret'

// A minimal valid multipart/form-data body so multer does not error
const BOUNDARY = 'teststest'
const MULTIPART_BODY =
  `--${BOUNDARY}\r\n` +
  `Content-Disposition: form-data; name="placeholder"\r\n\r\n` +
  `value\r\n` +
  `--${BOUNDARY}--\r\n`
const MULTIPART_CONTENT_TYPE = `multipart/form-data; boundary=${BOUNDARY}`

beforeAll(() => {
  process.env.WEBHOOK_SECRET = SECRET
})

beforeEach(() => {
  // Clear call history without wiping implementations.
  // resetAllMocks would clear boss.send's Promise-returning implementation,
  // causing .catch() calls in the handler to throw TypeError at runtime.
  vi.clearAllMocks()
  vi.mocked(boss.send).mockResolvedValue(undefined as any)
  // Reset the parser to return valid default fields
  mockKeyValues.mockReturnValue({
    from: 'John Doe <john@example.com>',
    subject: 'Test subject',
    text: 'Test body',
  })
})

// ---------------------------------------------------------------------------
// POST /api/webhooks/inbound-email
// ---------------------------------------------------------------------------
describe('POST /api/webhooks/inbound-email', () => {
  it('returns 403 when no secret is provided', async () => {
    const app = buildApp()
    const res = await request(app)
      .post('/api/webhooks/inbound-email')
      .set('Content-Type', MULTIPART_CONTENT_TYPE)
      .send(MULTIPART_BODY)

    expect(res.status).toBe(403)
    expect(res.body.error).toMatch(/forbidden/i)
  })

  it('returns 403 when wrong secret is provided', async () => {
    const app = buildApp()
    const res = await request(app)
      .post('/api/webhooks/inbound-email?secret=wrong-secret')
      .set('Content-Type', MULTIPART_CONTENT_TYPE)
      .send(MULTIPART_BODY)

    expect(res.status).toBe(403)
    expect(res.body.error).toMatch(/forbidden/i)
  })

  it('returns 400 when parser returns empty senderEmail', async () => {
    mockKeyValues.mockReturnValue({ from: '', subject: 'Test subject', text: 'Test body' })

    const app = buildApp()
    const res = await request(app)
      .post(`/api/webhooks/inbound-email?secret=${SECRET}`)
      .set('Content-Type', MULTIPART_CONTENT_TYPE)
      .send(MULTIPART_BODY)

    expect(res.status).toBe(400)
    expect(res.body.error).toMatch(/missing required email fields/i)
  })

  it('returns 400 when parser returns empty subject', async () => {
    mockKeyValues.mockReturnValue({
      from: 'John Doe <john@example.com>',
      subject: '',
      text: 'Test body',
    })

    const app = buildApp()
    const res = await request(app)
      .post(`/api/webhooks/inbound-email?secret=${SECRET}`)
      .set('Content-Type', MULTIPART_CONTENT_TYPE)
      .send(MULTIPART_BODY)

    expect(res.status).toBe(400)
    expect(res.body.error).toMatch(/missing required email fields/i)
  })

  it('returns 400 when parser returns empty body (no text or html)', async () => {
    mockKeyValues.mockReturnValue({
      from: 'John Doe <john@example.com>',
      subject: 'Test subject',
      text: '',
      html: '',
    })

    const app = buildApp()
    const res = await request(app)
      .post(`/api/webhooks/inbound-email?secret=${SECRET}`)
      .set('Content-Type', MULTIPART_CONTENT_TYPE)
      .send(MULTIPART_BODY)

    expect(res.status).toBe(400)
    expect(res.body.error).toMatch(/missing required email fields/i)
  })

  it('returns 201 with ticket data when all fields are valid', async () => {
    const createdTicket = {
      id: 42,
      subject: 'Test subject',
      status: 'OPEN',
      senderEmail: 'john@example.com',
      senderName: 'John Doe',
    }
    vi.mocked(prisma.ticket.create).mockResolvedValueOnce(createdTicket as any)

    const app = buildApp()
    const res = await request(app)
      .post(`/api/webhooks/inbound-email?secret=${SECRET}`)
      .set('Content-Type', MULTIPART_CONTENT_TYPE)
      .send(MULTIPART_BODY)

    expect(res.status).toBe(201)
    expect(res.body.id).toBe(42)
    expect(res.body.subject).toBe('Test subject')
    expect(res.body.status).toBe('OPEN')

    expect(vi.mocked(prisma.ticket.create)).toHaveBeenCalledWith({
      data: {
        subject: 'Test subject',
        body: 'Test body',
        senderEmail: 'john@example.com',
        senderName: 'John Doe',
      },
    })

    expect(vi.mocked(boss.send)).toHaveBeenCalledTimes(2)
    expect(vi.mocked(boss.send)).toHaveBeenCalledWith(
      'classify-ticket',
      expect.objectContaining({ ticketId: 42 }),
      expect.any(Object),
    )
    expect(vi.mocked(boss.send)).toHaveBeenCalledWith(
      'auto-resolve-ticket',
      expect.objectContaining({ ticketId: 42 }),
      expect.any(Object),
    )
  })

  it('returns 201 even when boss.send rejects (fire-and-forget)', async () => {
    const createdTicket = {
      id: 99,
      subject: 'Test subject',
      status: 'OPEN',
      senderEmail: 'john@example.com',
      senderName: 'John Doe',
    }
    vi.mocked(prisma.ticket.create).mockResolvedValueOnce(createdTicket as any)
    vi.mocked(boss.send).mockRejectedValue(new Error('Queue unavailable'))

    // Suppress the expected console.error output from the fire-and-forget handler
    vi.spyOn(console, 'error').mockImplementation(() => {})

    const app = buildApp()
    const res = await request(app)
      .post(`/api/webhooks/inbound-email?secret=${SECRET}`)
      .set('Content-Type', MULTIPART_CONTENT_TYPE)
      .send(MULTIPART_BODY)

    expect(res.status).toBe(201)
    expect(res.body.id).toBe(99)
    expect(vi.mocked(prisma.ticket.create)).toHaveBeenCalledOnce()
  })
})
