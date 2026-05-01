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

// Run reset-db before every test so the agent user always exists
// and all tests start from a clean state.
test.beforeEach(async () => {
  resetDb()
})

test.afterEach(async () => {
  resetDb()
})

test.describe('Tickets page — access control', () => {
  test('agent can access /tickets and sees heading "Tickets"', async ({ page }) => {
    await login(page, 'agent@example.com', 'password123')
    await expect(page).toHaveURL('/')
    await page.goto('/tickets')
    await expect(page).toHaveURL('/tickets')
    await expect(page.locator('h1')).toHaveText('Tickets')
  })

  test('unauthenticated user visiting /tickets is redirected to /login', async ({ page }) => {
    await page.goto('/tickets')
    await expect(page).toHaveURL('/login')
  })
})

test.describe('Tickets page — empty state', () => {
  test('when no tickets exist, shows "No tickets found." in the table', async ({ page }) => {
    await login(page, 'agent@example.com', 'password123')
    await page.goto('/tickets')
    await expect(page.locator('h1')).toHaveText('Tickets')
    await expect(page.locator('td.empty-state')).toHaveText('No tickets found.')
  })
})

test.describe('Tickets page — with seeded tickets', () => {
  test.beforeEach(() => {
    seedTickets()
  })

  test('shows ticket count in table footer', async ({ page }) => {
    await login(page, 'agent@example.com', 'password123')
    // Register listener BEFORE navigation so we don't miss the response
    const responsePromise = page.waitForResponse(r => r.url().includes('/api/tickets'))
    await page.goto('/tickets')
    await responsePromise
    await expect(page.locator('span.table-count')).toBeVisible()
    await expect(page.locator('span.table-count')).toContainText('of 21 tickets')
    await expect(page.locator('span.table-count')).toContainText('1')
  })

  test('search by subject — type "refund request" → only matching tickets visible', async ({ page }) => {
    await login(page, 'agent@example.com', 'password123')
    const initialResponse = page.waitForResponse(r => r.url().includes('/api/tickets'))
    await page.goto('/tickets')
    await initialResponse

    const searchResponse = page.waitForResponse(r => r.url().includes('/api/tickets'))
    await page.fill('.search-input', 'refund request')
    await page.waitForTimeout(400)
    await searchResponse

    const rows = page.locator('table.table tbody tr')
    await expect(rows).not.toHaveCount(0)

    // All visible rows should contain "refund" in the subject cell
    const subjectCells = page.locator('table.table tbody td:nth-child(2)')
    const count = await subjectCells.count()
    for (let i = 0; i < count; i++) {
      const text = await subjectCells.nth(i).textContent()
      expect(text?.toLowerCase()).toContain('refund')
    }
  })

  test('search by sender email — type "maria.santos" → row with that email visible', async ({ page }) => {
    await login(page, 'agent@example.com', 'password123')
    const initialResponse = page.waitForResponse(r => r.url().includes('/api/tickets'))
    await page.goto('/tickets')
    await initialResponse

    const searchResponse = page.waitForResponse(r => r.url().includes('/api/tickets'))
    await page.fill('.search-input', 'maria.santos')
    await page.waitForTimeout(400)
    await searchResponse

    const mariaRow = page.locator('table.table tbody tr').filter({ hasText: 'maria.santos@outlook.com' })
    await expect(mariaRow).toBeVisible()
  })

  test('filter by status OPEN — no RESOLVED or CLOSED rows visible', async ({ page }) => {
    await login(page, 'agent@example.com', 'password123')
    const initialResponse = page.waitForResponse(r => r.url().includes('/api/tickets'))
    await page.goto('/tickets')
    await initialResponse

    const filterResponse = page.waitForResponse(r => r.url().includes('/api/tickets'))
    await page.selectOption('select.filter-select', 'OPEN')
    await filterResponse

    // Known RESOLVED ticket should not be visible
    const resolvedRow = page.locator('table.table tbody tr').filter({ hasText: 'Video lectures not loading on mobile' })
    await expect(resolvedRow).not.toBeVisible()

    // No badge-status-resolved or badge-status-closed should appear
    await expect(page.locator('.badge-status-resolved')).not.toBeVisible()
    await expect(page.locator('.badge-status-closed')).not.toBeVisible()
  })

  test('filter by category "Refund Request" — only refund tickets visible', async ({ page }) => {
    await login(page, 'agent@example.com', 'password123')
    const initialResponse = page.waitForResponse(r => r.url().includes('/api/tickets'))
    await page.goto('/tickets')
    await initialResponse

    // The category select is the second filter-select
    const categorySelect = page.locator('select.filter-select').nth(1)
    const filterResponse = page.waitForResponse(r => r.url().includes('/api/tickets'))
    await categorySelect.selectOption('REFUND_REQUEST')
    await filterResponse

    // Uncategorised ticket should not be visible
    const uncatRow = page.locator('table.table tbody tr').filter({ hasText: 'Typo in course code example' })
    await expect(uncatRow).not.toBeVisible()

    // All visible rows should have "Refund Request" in the category column (5th column)
    const categoryBadges = page.locator('table.table tbody td:nth-child(5)')
    const count = await categoryBadges.count()
    for (let i = 0; i < count; i++) {
      const text = await categoryBadges.nth(i).textContent()
      expect(text).toContain('Refund Request')
    }
  })

  test('filter by "Uncategorised" → shows ticket with null category', async ({ page }) => {
    await login(page, 'agent@example.com', 'password123')
    const initialResponse = page.waitForResponse(r => r.url().includes('/api/tickets'))
    await page.goto('/tickets')
    await initialResponse

    const categorySelect = page.locator('select.filter-select').nth(1)
    const filterResponse = page.waitForResponse(r => r.url().includes('/api/tickets'))
    await categorySelect.selectOption('none')
    await filterResponse

    const uncatRow = page.locator('table.table tbody tr').filter({ hasText: 'Typo in course code example' })
    await expect(uncatRow).toBeVisible()
  })

  test('Clear button appears when search is active and clears all filters when clicked', async ({ page }) => {
    await login(page, 'agent@example.com', 'password123')
    const initialResponse = page.waitForResponse(r => r.url().includes('/api/tickets'))
    await page.goto('/tickets')
    await initialResponse

    // Clear button should not be visible initially
    await expect(page.locator('button.btn-outline', { hasText: 'Clear' })).not.toBeVisible()

    // Type in search box
    const searchResponse = page.waitForResponse(r => r.url().includes('/api/tickets'))
    await page.fill('.search-input', 'refund')
    await page.waitForTimeout(400)
    await searchResponse

    // Clear button should now be visible
    await expect(page.locator('button.btn-outline', { hasText: 'Clear' })).toBeVisible()

    // Click Clear
    const clearResponse = page.waitForResponse(r => r.url().includes('/api/tickets'))
    await page.locator('button.btn-outline', { hasText: 'Clear' }).click()
    await clearResponse

    // Clear button should be gone and all 21 tickets should show again
    await expect(page.locator('button.btn-outline', { hasText: 'Clear' })).not.toBeVisible()
    await expect(page.locator('span.table-count')).toContainText('of 21 tickets')
  })

  test('pagination: page 1 shows "1–20 of 21 tickets"; clicking Next goes to page 2', async ({ page }) => {
    await login(page, 'agent@example.com', 'password123')
    const initialResponse = page.waitForResponse(r => r.url().includes('/api/tickets'))
    await page.goto('/tickets')
    await initialResponse

    // Page 1 footer
    await expect(page.locator('span.table-count')).toContainText('1\u201320 of 21 tickets')

    // Prev button should be disabled on page 1
    const prevBtn = page.locator('.pagination .page-btn', { hasText: /Prev/ })
    await expect(prevBtn).toBeDisabled()

    // Active page button should be 1
    await expect(page.locator('.page-btn--active')).toHaveText('1')

    // Click Next
    const nextBtn = page.locator('.pagination .page-btn', { hasText: /Next/ })
    const nextResponse = page.waitForResponse(r => r.url().includes('/api/tickets'))
    await nextBtn.click()
    await nextResponse

    // Should now be on page 2
    await expect(page.locator('span.table-count')).toContainText('21\u201321 of 21 tickets')
    await expect(page.locator('.page-btn--active')).toHaveText('2')

    // Next button should now be disabled
    await expect(nextBtn).toBeDisabled()
  })
})
