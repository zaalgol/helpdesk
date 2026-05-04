import { test, expect } from '../fixtures'

const TICKET_ID = 1

const mockTicket = {
  id: TICKET_ID,
  subject: 'App keeps crashing on startup',
  senderEmail: 'jane.doe@example.com',
  senderName: 'Jane Doe',
  status: 'OPEN',
  category: 'TECHNICAL_QUESTION',
  body: 'Hi, the app crashes every time I open it. Please help.',
  createdAt: '2026-01-15T10:00:00.000Z',
  updatedAt: '2026-01-15T10:00:00.000Z',
  assignedTo: null,
  messages: [],
}

const mockAgents: { id: string; name: string }[] = []

const POLISHED_TEXT =
  'Hi Jane Doe,\n\nThank you for reaching out. We are sorry to hear about the issue you are experiencing with the app crashing on startup. Our team will investigate this immediately.\n\nBest Regards,\nTest Agent'

async function loginAsAgent(page: any) {
  await page.goto('/login')
  await page.fill('#email', 'agent@example.com')
  await page.fill('#password', 'password123')
  await page.click('button[type="submit"]')
  await page.waitForURL('/', { timeout: 10000 })
}

async function setupRoutes(page: any, ticket = mockTicket) {
  await page.route(`**/api/tickets/${TICKET_ID}`, async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(ticket),
    })
  })

  await page.route('**/api/users/agents', async (route: any) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(mockAgents),
    })
  })
}

test.describe('Polish reply — ticket detail page', () => {
  test('Polish button is disabled when textarea is empty', async ({ page }) => {
    await loginAsAgent(page)
    await setupRoutes(page)

    await page.goto(`/tickets/${TICKET_ID}`)

    // Wait for ticket to load
    await expect(page.locator('h1.ticket-detail-subject')).toBeVisible()

    // Textarea is empty — Polish button should be disabled
    const polishBtn = page.locator('.reply-form .btn-outline', { hasText: 'Polish' })
    await expect(polishBtn).toBeDisabled()

    // Send Reply button should also be disabled when textarea is empty
    const sendBtn = page.locator('.reply-form .btn-primary', { hasText: 'Send Reply' })
    await expect(sendBtn).toBeDisabled()

    // Type something — Polish should become enabled
    await page.fill('.reply-textarea', 'some draft text')
    await expect(polishBtn).toBeEnabled()

    // Clear — Polish should be disabled again
    await page.fill('.reply-textarea', '')
    await expect(polishBtn).toBeDisabled()
  })

  test('Polish button is disabled when textarea contains only whitespace', async ({ page }) => {
    await loginAsAgent(page)
    await setupRoutes(page)

    await page.goto(`/tickets/${TICKET_ID}`)
    await expect(page.locator('h1.ticket-detail-subject')).toBeVisible()

    const polishBtn = page.locator('.reply-form .btn-outline', { hasText: 'Polish' })
    await page.fill('.reply-textarea', '   ')
    await expect(polishBtn).toBeDisabled()
  })

  test('successful polish — textarea is updated with polished text', async ({ page }) => {
    await loginAsAgent(page)
    await setupRoutes(page)

    // Mock the polish-reply endpoint
    await page.route('**/api/ai/polish-reply', async (route: any) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ body: POLISHED_TEXT }),
      })
    })

    await page.goto(`/tickets/${TICKET_ID}`)
    await expect(page.locator('h1.ticket-detail-subject')).toBeVisible()

    // Type a draft
    await page.fill('.reply-textarea', 'quick fix for crash')

    const polishBtn = page.locator('.reply-form .btn-outline', { hasText: 'Polish' })
    await expect(polishBtn).toBeEnabled()

    // Click Polish and wait for the response
    const polishResponse = page.waitForResponse(r => r.url().includes('/api/ai/polish-reply'))
    await polishBtn.click()
    await polishResponse

    // Textarea should now contain the polished text
    await expect(page.locator('.reply-textarea')).toHaveValue(POLISHED_TEXT)
  })

  test('both buttons are disabled while polishing is in-flight and button shows "Polishing…"', async ({ page }) => {
    await loginAsAgent(page)
    await setupRoutes(page)

    // Mock with a delayed response to observe the in-flight state
    await page.route('**/api/ai/polish-reply', async (route: any) => {
      await new Promise(resolve => setTimeout(resolve, 1500))
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ body: POLISHED_TEXT }),
      })
    })

    await page.goto(`/tickets/${TICKET_ID}`)
    await expect(page.locator('h1.ticket-detail-subject')).toBeVisible()

    await page.fill('.reply-textarea', 'quick fix for crash')

    const polishBtn = page.locator('.reply-form .btn-outline', { hasText: /Polish/ })
    const sendBtn = page.locator('.reply-form .btn-primary', { hasText: /Send Reply/ })

    // Click Polish — do NOT await the response yet
    await polishBtn.click()

    // Immediately check in-flight state
    await expect(polishBtn).toBeDisabled()
    await expect(polishBtn).toHaveText('Polishing…')
    await expect(sendBtn).toBeDisabled()

    // Wait for the request to complete
    await expect(page.locator('.reply-textarea')).toHaveValue(POLISHED_TEXT, { timeout: 5000 })

    // After completion, buttons should return to normal state
    await expect(polishBtn).toHaveText('Polish')
    await expect(polishBtn).toBeEnabled()
    await expect(sendBtn).toBeEnabled()
  })

  test('error state — 502 from /api/ai/polish-reply shows Ollama error message', async ({ page }) => {
    await loginAsAgent(page)
    await setupRoutes(page)

    // Mock the polish-reply endpoint to return a 502
    await page.route('**/api/ai/polish-reply', async (route: any) => {
      await route.fulfill({
        status: 502,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'Ollama service is unavailable' }),
      })
    })

    await page.goto(`/tickets/${TICKET_ID}`)
    await expect(page.locator('h1.ticket-detail-subject')).toBeVisible()

    await page.fill('.reply-textarea', 'quick fix for crash')

    const polishBtn = page.locator('.reply-form .btn-outline', { hasText: 'Polish' })
    const polishResponse = page.waitForResponse(r => r.url().includes('/api/ai/polish-reply'))
    await polishBtn.click()
    await polishResponse

    // Error message should be visible
    await expect(page.locator('.reply-form .error')).toBeVisible()
    await expect(page.locator('.reply-form .error')).toHaveText(
      'Failed to polish reply. Make sure Ollama is running.'
    )

    // Textarea content should remain unchanged
    await expect(page.locator('.reply-textarea')).toHaveValue('quick fix for crash')
  })

  test('error message clears when a new polish attempt succeeds', async ({ page }) => {
    await loginAsAgent(page)
    await setupRoutes(page)

    let callCount = 0
    await page.route('**/api/ai/polish-reply', async (route: any) => {
      callCount++
      if (callCount === 1) {
        // First call fails
        await route.fulfill({
          status: 502,
          contentType: 'application/json',
          body: JSON.stringify({ error: 'Ollama service is unavailable' }),
        })
      } else {
        // Second call succeeds
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ body: POLISHED_TEXT }),
        })
      }
    })

    await page.goto(`/tickets/${TICKET_ID}`)
    await expect(page.locator('h1.ticket-detail-subject')).toBeVisible()

    await page.fill('.reply-textarea', 'quick fix for crash')

    const polishBtn = page.locator('.reply-form .btn-outline', { hasText: 'Polish' })

    // First click — fails
    const firstResponse = page.waitForResponse(r => r.url().includes('/api/ai/polish-reply'))
    await polishBtn.click()
    await firstResponse
    await expect(page.locator('.reply-form .error')).toBeVisible()

    // Second click — succeeds
    const secondResponse = page.waitForResponse(r => r.url().includes('/api/ai/polish-reply'))
    await polishBtn.click()
    await secondResponse

    // Error message should now be gone
    await expect(page.locator('.reply-form .error')).not.toBeVisible()
    await expect(page.locator('.reply-textarea')).toHaveValue(POLISHED_TEXT)
  })

  test('polished text can be sent — Send Reply posts the polished content', async ({ page }) => {
    await loginAsAgent(page)
    await setupRoutes(page)

    await page.route('**/api/ai/polish-reply', async (route: any) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ body: POLISHED_TEXT }),
      })
    })

    // Mock the messages POST endpoint
    await page.route(`**/api/tickets/${TICKET_ID}/messages`, async (route: any) => {
      if (route.request().method() === 'POST') {
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({
            id: 'msg-1',
            body: POLISHED_TEXT,
            fromEmail: 'agent@example.com',
            sentByAgent: true,
            createdAt: new Date().toISOString(),
            author: { id: 'agent-1', name: 'Test Agent', role: 'agent' },
          }),
        })
      } else {
        await route.continue()
      }
    })

    // After sending, the ticket re-fetch returns the ticket with the new message
    let ticketFetchCount = 0
    await page.unroute(`**/api/tickets/${TICKET_ID}`)
    await page.route(`**/api/tickets/${TICKET_ID}`, async (route: any) => {
      ticketFetchCount++
      const ticketWithMessage = ticketFetchCount > 1
        ? {
            ...mockTicket,
            messages: [
              {
                id: 'msg-1',
                body: POLISHED_TEXT,
                fromEmail: 'agent@example.com',
                sentByAgent: true,
                createdAt: new Date().toISOString(),
                author: { id: 'agent-1', name: 'Test Agent', role: 'agent' },
              },
            ],
          }
        : mockTicket
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(ticketWithMessage),
      })
    })

    await page.goto(`/tickets/${TICKET_ID}`)
    await expect(page.locator('h1.ticket-detail-subject')).toBeVisible()

    // Type a draft and polish it
    await page.fill('.reply-textarea', 'quick fix for crash')

    const polishBtn = page.locator('.reply-form .btn-outline', { hasText: 'Polish' })
    const polishResponse = page.waitForResponse(r => r.url().includes('/api/ai/polish-reply'))
    await polishBtn.click()
    await polishResponse

    // Verify polished text is in the textarea
    await expect(page.locator('.reply-textarea')).toHaveValue(POLISHED_TEXT)

    // Send Reply should be enabled
    const sendBtn = page.locator('.reply-form .btn-primary', { hasText: 'Send Reply' })
    await expect(sendBtn).toBeEnabled()

    // Verify the request body sent to /messages contains the polished text
    const [sendRequest] = await Promise.all([
      page.waitForRequest(r =>
        r.url().includes(`/api/tickets/${TICKET_ID}/messages`) &&
        r.method() === 'POST'
      ),
      sendBtn.click(),
    ])

    const postBody = sendRequest.postDataJSON()
    expect(postBody.body).toBe(POLISHED_TEXT)

    // After sending, textarea should be cleared
    await expect(page.locator('.reply-textarea')).toHaveValue('', { timeout: 5000 })
  })

  test('polish request sends correct ticket context in request body', async ({ page }) => {
    const ticketWithReplies = {
      ...mockTicket,
      messages: [
        {
          id: 'msg-0',
          body: 'We are looking into it.',
          fromEmail: 'agent@example.com',
          sentByAgent: true,
          createdAt: '2026-01-15T11:00:00.000Z',
          author: { id: 'agent-1', name: 'Test Agent', role: 'agent' },
        },
      ],
    }

    await loginAsAgent(page)

    await page.route(`**/api/tickets/${TICKET_ID}`, async (route: any) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(ticketWithReplies),
      })
    })

    await page.route('**/api/users/agents', async (route: any) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockAgents),
      })
    })

    await page.route('**/api/ai/polish-reply', async (route: any) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ body: POLISHED_TEXT }),
      })
    })

    await page.goto(`/tickets/${TICKET_ID}`)
    await expect(page.locator('h1.ticket-detail-subject')).toBeVisible()

    await page.fill('.reply-textarea', 'draft reply text')

    const polishBtn = page.locator('.reply-form .btn-outline', { hasText: 'Polish' })
    const [polishRequest] = await Promise.all([
      page.waitForRequest(r => r.url().includes('/api/ai/polish-reply') && r.method() === 'POST'),
      polishBtn.click(),
    ])

    const requestBody = polishRequest.postDataJSON()

    expect(requestBody.body).toBe('draft reply text')
    expect(requestBody.customerName).toBe('Jane Doe')
    expect(requestBody.ticketSubject).toBe('App keeps crashing on startup')
    expect(requestBody.ticketBody).toBe('Hi, the app crashes every time I open it. Please help.')
    expect(requestBody.previousReplies).toHaveLength(1)
    expect(requestBody.previousReplies[0].author).toBe('Test Agent')
    expect(requestBody.previousReplies[0].body).toBe('We are looking into it.')
  })

  test('when senderName is null, customerName in request uses senderEmail', async ({ page }) => {
    const ticketNoName = {
      ...mockTicket,
      senderName: null,
      senderEmail: 'anonymous@example.com',
    }

    await loginAsAgent(page)

    await page.route(`**/api/tickets/${TICKET_ID}`, async (route: any) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(ticketNoName),
      })
    })

    await page.route('**/api/users/agents', async (route: any) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(mockAgents),
      })
    })

    await page.route('**/api/ai/polish-reply', async (route: any) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ body: POLISHED_TEXT }),
      })
    })

    await page.goto(`/tickets/${TICKET_ID}`)
    await expect(page.locator('h1.ticket-detail-subject')).toBeVisible()

    await page.fill('.reply-textarea', 'draft text')

    const polishBtn = page.locator('.reply-form .btn-outline', { hasText: 'Polish' })
    const [polishRequest] = await Promise.all([
      page.waitForRequest(r => r.url().includes('/api/ai/polish-reply') && r.method() === 'POST'),
      polishBtn.click(),
    ])

    const requestBody = polishRequest.postDataJSON()
    expect(requestBody.customerName).toBe('anonymous@example.com')
  })
})
