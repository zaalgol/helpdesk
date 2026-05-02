import { test, expect } from '../fixtures'
import { execSync } from 'child_process'
import path from 'path'

const backendDir = path.resolve(__dirname, '../../backend')

async function login(page: any, email: string, password: string) {
  await page.goto('/login')
  await page.fill('#email', email)
  await page.fill('#password', password)
  await page.click('button[type="submit"]')
  await page.waitForURL('/', { timeout: 10000 })
}

function seedTickets() {
  execSync('npx tsx src/create-example-ticket.ts', {
    cwd: backendDir,
    env: { ...process.env, NODE_ENV: 'test' },
    stdio: 'inherit',
  })
}

function resetDb() {
  execSync('npx tsx src/test-helpers/reset-db.ts', {
    cwd: backendDir,
    env: { ...process.env, NODE_ENV: 'test' },
    stdio: 'inherit',
  })
}

test.beforeEach(async () => {
  resetDb()
  seedTickets()
})

test.afterEach(async () => {
  resetDb()
})

test.describe('Ticket Detail Page', () => {
  test('clicking a ticket subject on /tickets navigates to /tickets/:id', async ({ page }) => {
    await login(page, 'agent@example.com', 'password123')

    const ticketsResponse = page.waitForResponse(r => r.url().includes('/api/tickets') && !r.url().includes('/api/tickets/'))
    await page.goto('/tickets')
    await ticketsResponse

    // Click on the "Mobile app crashes on Android 14" ticket subject link
    const subjectLink = page.locator('table.table tbody').getByRole('link', { name: 'Mobile app crashes on Android 14' })
    await subjectLink.click()

    await expect(page).toHaveURL(/\/tickets\/\d+/)
  })

  test('shows ticket details: subject in h1, From/Created in meta, body in message card', async ({ page }) => {
    await login(page, 'agent@example.com', 'password123')

    const ticketsResponse = page.waitForResponse(r => r.url().includes('/api/tickets') && !r.url().includes('/api/tickets/'))
    await page.goto('/tickets')
    await ticketsResponse

    // Click on "Mobile app crashes on Android 14"
    const subjectLink = page.locator('table.table tbody').getByRole('link', { name: 'Mobile app crashes on Android 14' })
    await subjectLink.click()
    await expect(page).toHaveURL(/\/tickets\/\d+/)

    // Wait for detail page to load
    const detailResponse = page.waitForResponse(r => /\/api\/tickets\/\d+$/.test(r.url()))
    await detailResponse

    // Subject in h1
    await expect(page.locator('h1.ticket-detail-subject')).toHaveText('Mobile app crashes on Android 14')

    // From in meta — senderName + senderEmail
    await expect(page.locator('.ticket-inline-meta')).toContainText('Omar Hassan')
    await expect(page.locator('.ticket-inline-meta')).toContainText('omar.hassan@gmail.com')

    // Created label
    await expect(page.locator('.ticket-inline-meta')).toContainText('Created:')

    // Body in message card
    await expect(page.locator('.message-card .message-card-body').first()).toContainText('Android app crashes immediately after the splash screen')
  })

  test('shows "No replies yet." when no messages exist', async ({ page }) => {
    await login(page, 'agent@example.com', 'password123')

    const ticketsResponse = page.waitForResponse(r => r.url().includes('/api/tickets') && !r.url().includes('/api/tickets/'))
    await page.goto('/tickets')
    await ticketsResponse

    const subjectLink = page.locator('table.table tbody').getByRole('link', { name: 'Mobile app crashes on Android 14' })
    await subjectLink.click()
    await expect(page).toHaveURL(/\/tickets\/\d+/)

    const detailResponse = page.waitForResponse(r => /\/api\/tickets\/\d+$/.test(r.url()))
    await detailResponse

    await expect(page.locator('.no-replies')).toHaveText('No replies yet.')
  })

  test('status update: changing the status dropdown updates the ticket (verify by reloading)', async ({ page }) => {
    await login(page, 'agent@example.com', 'password123')

    const ticketsResponse = page.waitForResponse(r => r.url().includes('/api/tickets') && !r.url().includes('/api/tickets/'))
    await page.goto('/tickets')
    await ticketsResponse

    const subjectLink = page.locator('table.table tbody').getByRole('link', { name: 'Mobile app crashes on Android 14' })
    await subjectLink.click()
    await expect(page).toHaveURL(/\/tickets\/\d+/)

    const detailResponse = page.waitForResponse(r => /\/api\/tickets\/\d+$/.test(r.url()))
    await detailResponse

    // Verify current status is OPEN
    const statusSelect = page.locator('.ticket-sidebar .assign-select').nth(0)
    await expect(statusSelect).toHaveValue('OPEN')

    // Register waitForResponse BEFORE changing value
    const patchResponse = page.waitForResponse(r => /\/api\/tickets\/\d+$/.test(r.url()) && r.request().method() === 'PATCH')
    await statusSelect.selectOption('RESOLVED')
    await patchResponse

    // Wait for re-fetch after invalidation
    const refetchResponse = page.waitForResponse(r => /\/api\/tickets\/\d+$/.test(r.url()) && r.request().method() === 'GET')
    await refetchResponse

    // Reload page and verify persisted
    await page.reload()
    const reloadResponse = page.waitForResponse(r => /\/api\/tickets\/\d+$/.test(r.url()) && r.request().method() === 'GET')
    await reloadResponse

    await expect(statusSelect).toHaveValue('RESOLVED')
  })

  test('category update: changing the category dropdown updates the ticket (verify by reloading)', async ({ page }) => {
    await login(page, 'agent@example.com', 'password123')

    const ticketsResponse = page.waitForResponse(r => r.url().includes('/api/tickets') && !r.url().includes('/api/tickets/'))
    await page.goto('/tickets')
    await ticketsResponse

    // Use "Typo in course code example" which has null category
    const subjectLink = page.locator('table.table tbody').getByRole('link', { name: 'Typo in course code example' })
    await subjectLink.click()
    await expect(page).toHaveURL(/\/tickets\/\d+/)

    const detailResponse = page.waitForResponse(r => /\/api\/tickets\/\d+$/.test(r.url()))
    await detailResponse

    const categorySelect = page.locator('.ticket-sidebar .assign-select').nth(1)
    await expect(categorySelect).toHaveValue('')

    const patchResponse = page.waitForResponse(r => /\/api\/tickets\/\d+$/.test(r.url()) && r.request().method() === 'PATCH')
    await categorySelect.selectOption('REFUND_REQUEST')
    await patchResponse

    // Wait for re-fetch after invalidation
    const refetchResponse = page.waitForResponse(r => /\/api\/tickets\/\d+$/.test(r.url()) && r.request().method() === 'GET')
    await refetchResponse

    // Reload and verify
    await page.reload()
    const reloadResponse = page.waitForResponse(r => /\/api\/tickets\/\d+$/.test(r.url()) && r.request().method() === 'GET')
    await reloadResponse

    await expect(categorySelect).toHaveValue('REFUND_REQUEST')
  })

  test('add a reply: type in textarea, click Send Reply, reply appears in Replies section', async ({ page }) => {
    await login(page, 'agent@example.com', 'password123')

    const ticketsResponse = page.waitForResponse(r => r.url().includes('/api/tickets') && !r.url().includes('/api/tickets/'))
    await page.goto('/tickets')
    await ticketsResponse

    const subjectLink = page.locator('table.table tbody').getByRole('link', { name: 'Mobile app crashes on Android 14' })
    await subjectLink.click()
    await expect(page).toHaveURL(/\/tickets\/\d+/)

    const detailResponse = page.waitForResponse(r => /\/api\/tickets\/\d+$/.test(r.url()) && r.request().method() === 'GET')
    await detailResponse

    // Type a reply
    const replyText = 'This is a test reply from the agent.'
    await page.fill('.reply-textarea', replyText)

    // Register POST response BEFORE clicking
    const postResponse = page.waitForResponse(r => /\/api\/tickets\/\d+\/messages$/.test(r.url()) && r.request().method() === 'POST')
    await page.click('.reply-form .btn-primary')
    await postResponse

    // Wait for ticket re-fetch after invalidation
    const refetchResponse = page.waitForResponse(r => /\/api\/tickets\/\d+$/.test(r.url()) && r.request().method() === 'GET')
    await refetchResponse

    // Reply should appear in Replies section
    const replyCards = page.locator('.ticket-messages .message-card')
    await expect(replyCards).toHaveCount(1)
    await expect(replyCards.first().locator('.message-card-body')).toHaveText(replyText)

    // Textarea should be cleared
    await expect(page.locator('.reply-textarea')).toHaveValue('')
  })

  test('Send Reply button is disabled when textarea is empty', async ({ page }) => {
    await login(page, 'agent@example.com', 'password123')

    const ticketsResponse = page.waitForResponse(r => r.url().includes('/api/tickets') && !r.url().includes('/api/tickets/'))
    await page.goto('/tickets')
    await ticketsResponse

    const subjectLink = page.locator('table.table tbody').getByRole('link', { name: 'Mobile app crashes on Android 14' })
    await subjectLink.click()
    await expect(page).toHaveURL(/\/tickets\/\d+/)

    const detailResponse = page.waitForResponse(r => /\/api\/tickets\/\d+$/.test(r.url()) && r.request().method() === 'GET')
    await detailResponse

    // Button should be disabled when textarea is empty
    await expect(page.locator('.reply-form .btn-primary')).toBeDisabled()

    // Type something — button should become enabled
    await page.fill('.reply-textarea', 'hello')
    await expect(page.locator('.reply-form .btn-primary')).toBeEnabled()

    // Clear — button should be disabled again
    await page.fill('.reply-textarea', '')
    await expect(page.locator('.reply-form .btn-primary')).toBeDisabled()
  })

  test('back link navigates to /tickets', async ({ page }) => {
    await login(page, 'agent@example.com', 'password123')

    const ticketsResponse = page.waitForResponse(r => r.url().includes('/api/tickets') && !r.url().includes('/api/tickets/'))
    await page.goto('/tickets')
    await ticketsResponse

    const subjectLink = page.locator('table.table tbody').getByRole('link', { name: 'Mobile app crashes on Android 14' })
    await subjectLink.click()
    await expect(page).toHaveURL(/\/tickets\/\d+/)

    const detailResponse = page.waitForResponse(r => /\/api\/tickets\/\d+$/.test(r.url()) && r.request().method() === 'GET')
    await detailResponse

    // Click the back link
    await page.click('a.back-link')
    await expect(page).toHaveURL('/tickets')
  })
})
