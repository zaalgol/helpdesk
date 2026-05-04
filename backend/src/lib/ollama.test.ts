import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

// Mock fs so readFileSync at module load does not need the real knowledge-base.md
vi.mock('fs', () => ({ readFileSync: vi.fn(() => 'mock knowledge base content') }))

import { callOllama, classifyTicket, autoResolveTicket } from './ollama'

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function mockFetchOk(responseText: string) {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ response: responseText }),
    }),
  )
}

function mockFetchNotOk(status = 400) {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({ ok: false, status }),
  )
}

function mockFetchReject(error: Error) {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(error))
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

// ---------------------------------------------------------------------------
// callOllama
// ---------------------------------------------------------------------------

describe('callOllama', () => {
  it('returns trimmed string from successful fetch response', async () => {
    mockFetchOk('  Hello world  ')
    const result = await callOllama('test prompt')
    expect(result).toBe('Hello world')
  })

  it('returns null when fetch response is not ok (status 400)', async () => {
    mockFetchNotOk(400)
    const result = await callOllama('test prompt')
    expect(result).toBeNull()
  })

  it('returns null and logs error when fetch throws a network error', async () => {
    const networkError = new Error('Network failure')
    mockFetchReject(networkError)
    const result = await callOllama('test prompt')
    expect(result).toBeNull()
    expect(console.error).toHaveBeenCalledWith(
      expect.stringContaining('[ollama]'),
      expect.anything(),
    )
  })

  it('returns null and logs error when fetch times out (AbortError)', async () => {
    const abortError = Object.assign(new Error('The operation was aborted'), {
      name: 'AbortError',
    })
    mockFetchReject(abortError)
    const result = await callOllama('test prompt')
    expect(result).toBeNull()
    // console.error('[ollama] request timed out after', TIMEOUT_MS, 'ms')
    // The actual call is: console.error('[ollama] request timed out after', <ms>, 'ms')
    expect(console.error).toHaveBeenCalledWith(
      '[ollama] request timed out after',
      expect.any(Number),
      'ms',
    )
  })
})

// ---------------------------------------------------------------------------
// classifyTicket
// ---------------------------------------------------------------------------

describe('classifyTicket', () => {
  it('returns GENERAL_QUESTION when callOllama returns exact category string', async () => {
    mockFetchOk('GENERAL_QUESTION')
    const result = await classifyTicket('How do I reset my password?', 'I forgot my password.')
    expect(result).toBe('GENERAL_QUESTION')
  })

  it('returns TECHNICAL_QUESTION when callOllama returns exact category string', async () => {
    mockFetchOk('TECHNICAL_QUESTION')
    const result = await classifyTicket('App crashes on launch', 'The app crashes every time.')
    expect(result).toBe('TECHNICAL_QUESTION')
  })

  it('returns REFUND_REQUEST when callOllama returns exact category string', async () => {
    mockFetchOk('REFUND_REQUEST')
    const result = await classifyTicket('Refund please', 'I want a refund.')
    expect(result).toBe('REFUND_REQUEST')
  })

  it('returns null when callOllama returns partial text containing a category (not exact match)', async () => {
    mockFetchOk('This is a GENERAL_QUESTION ticket')
    const result = await classifyTicket('Some subject', 'Some body')
    expect(result).toBeNull()
  })

  it('returns null when callOllama returns null (fetch error)', async () => {
    mockFetchNotOk(500)
    const result = await classifyTicket('subject', 'body')
    expect(result).toBeNull()
  })

  it('returns null for unrecognized category string', async () => {
    mockFetchOk('BILLING_ISSUE')
    const result = await classifyTicket('subject', 'body')
    expect(result).toBeNull()
  })
})

// ---------------------------------------------------------------------------
// autoResolveTicket
// ---------------------------------------------------------------------------

describe('autoResolveTicket', () => {
  it('returns { action: "NO_MATCH" } when callOllama returns null', async () => {
    mockFetchNotOk(500)
    const result = await autoResolveTicket('subject', 'body', 'Alice')
    expect(result).toEqual({ action: 'NO_MATCH' })
  })

  it('returns { action: "ESCALATE" } when response starts with ESCALATE', async () => {
    mockFetchOk('ESCALATE')
    const result = await autoResolveTicket('Refund threat', 'I will sue you.', 'Bob')
    expect(result).toEqual({ action: 'ESCALATE' })
  })

  it('returns { action: "NO_MATCH" } when response starts with NO_MATCH', async () => {
    mockFetchOk('NO_MATCH')
    const result = await autoResolveTicket('subject', 'body', null)
    expect(result).toEqual({ action: 'NO_MATCH' })
  })

  it('returns { action: "RESOLVE", reply: "..." } when response starts with RESOLVE and reply is valid length', async () => {
    const replyBody = 'Hi Alice,\nHere is the answer to your question.\nBest Regards,\nSupport Team'
    mockFetchOk(`RESOLVE\n${replyBody}`)
    const result = await autoResolveTicket('subject', 'body', 'Alice')
    expect(result).toEqual({ action: 'RESOLVE', reply: replyBody })
  })

  it('returns { action: "NO_MATCH" } when response starts with RESOLVE but extracted reply is too short (< 20 chars)', async () => {
    mockFetchOk('RESOLVE\nShort reply.')
    const result = await autoResolveTicket('subject', 'body', 'Alice')
    expect(result).toEqual({ action: 'NO_MATCH' })
  })

  it('returns { action: "NO_MATCH" } when response starts with RESOLVE but extracted reply is too long (> 3000 chars)', async () => {
    const longReply = 'A'.repeat(3001)
    mockFetchOk(`RESOLVE\n${longReply}`)
    const result = await autoResolveTicket('subject', 'body', 'Alice')
    expect(result).toEqual({ action: 'NO_MATCH' })
  })

  it('returns { action: "NO_MATCH" } for an unrecognized response', async () => {
    mockFetchOk('UNKNOWN_ACTION some text here')
    const result = await autoResolveTicket('subject', 'body', null)
    expect(result).toEqual({ action: 'NO_MATCH' })
  })
})
