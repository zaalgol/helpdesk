import { test, expect } from '../fixtures'
import { execSync } from 'child_process'
import path from 'path'

const backendDir = path.resolve(__dirname, '../../backend')

test.afterEach(async () => {
  execSync('npx tsx src/test-helpers/reset-db.ts', {
    cwd: backendDir,
    env: { ...process.env, NODE_ENV: 'test' },
    stdio: 'inherit',
  })
})

async function login(page: any, email: string, password: string) {
  await page.goto('/login')
  await page.fill('#email', email)
  await page.fill('#password', password)
  await page.click('button[type="submit"]')
}

test.describe('Users page access control', () => {
  test('admin can access /users and sees the heading', async ({ page }) => {
    await login(page, 'admin@helpdesk.com', 'Admin1234!')
    await expect(page).toHaveURL('/')
    await page.goto('/users')
    await expect(page).toHaveURL('/users')
    await expect(page.locator('h1')).toHaveText('Users')
  })

  test('agent visiting /users is redirected to /', async ({ page }) => {
    await login(page, 'agent@example.com', 'password123')
    await expect(page).toHaveURL('/')
    await page.goto('/users')
    await expect(page).toHaveURL('/')
  })

  test('unauthenticated user visiting /users is redirected to /login', async ({ page }) => {
    await page.goto('/users')
    await expect(page).toHaveURL('/login')
  })
})

test.describe('Users page — table', () => {
  test('admin sees the users table with at least the seeded admin row', async ({ page }) => {
    await login(page, 'admin@helpdesk.com', 'Admin1234!')
    await expect(page).toHaveURL('/')
    await page.goto('/users')
    await expect(page.locator('h1')).toHaveText('Users')

    await expect(page.locator('table.table th').nth(0)).toHaveText('Name')
    await expect(page.locator('table.table th').nth(1)).toHaveText('Email')
    await expect(page.locator('table.table th').nth(2)).toHaveText('Role')

    const adminRow = page.locator('table.table tbody tr').filter({ hasText: 'admin@helpdesk.com' })
    await expect(adminRow).toBeVisible()
    await expect(adminRow.locator('.badge-admin')).toBeVisible()
  })

  test('Delete button is NOT shown for admin rows', async ({ page }) => {
    await login(page, 'admin@helpdesk.com', 'Admin1234!')
    await expect(page).toHaveURL('/')
    await page.goto('/users')
    await expect(page.locator('h1')).toHaveText('Users')

    const adminRow = page.locator('table.table tbody tr').filter({ hasText: 'admin@helpdesk.com' })
    await expect(adminRow).toBeVisible()
    await expect(adminRow.locator('button.btn-danger-sm')).not.toBeVisible()
  })
})

test.describe('Users page — create agent', () => {
  test('admin fills the form and submits — new agent appears in the table', async ({ page }) => {
    await login(page, 'admin@helpdesk.com', 'Admin1234!')
    await expect(page).toHaveURL('/')
    await page.goto('/users')
    await expect(page.locator('h1')).toHaveText('Users')

    await page.locator('button.btn-primary', { hasText: '+ New Agent' }).click()
    await expect(page.locator('.modal')).toBeVisible()
    await expect(page.locator('.modal h2')).toHaveText('Create Agent')

    await page.fill('.modal input[type="text"]', 'Test Agent')
    await page.fill('.modal input[type="email"]', 'testagent@example.com')
    await page.fill('.modal input[type="password"]', 'TestPass1!')
    await page.click('.modal button[type="submit"]')

    await expect(page.locator('.modal')).not.toBeVisible()
    const newRow = page.locator('table.table tbody tr').filter({ hasText: 'testagent@example.com' })
    await expect(newRow).toBeVisible()
    await expect(newRow.locator('.badge-agent')).toBeVisible()
  })

  test('duplicate email shows an error in the modal', async ({ page }) => {
    await login(page, 'admin@helpdesk.com', 'Admin1234!')
    await expect(page).toHaveURL('/')
    await page.goto('/users')
    await expect(page.locator('h1')).toHaveText('Users')

    await page.locator('button.btn-primary', { hasText: '+ New Agent' }).click()
    await expect(page.locator('.modal')).toBeVisible()

    await page.fill('.modal input[type="text"]', 'Duplicate')
    await page.fill('.modal input[type="email"]', 'admin@helpdesk.com')
    await page.fill('.modal input[type="password"]', 'SomePass1!')
    await page.click('.modal button[type="submit"]')

    await expect(page.locator('.modal')).toBeVisible()
    await expect(page.locator('.modal .error-msg')).toBeVisible()
  })
})

test.describe('Users page — delete agent', () => {
  test('admin can delete an agent — row disappears from the table', async ({ page }) => {
    await login(page, 'admin@helpdesk.com', 'Admin1234!')
    await expect(page).toHaveURL('/')
    await page.goto('/users')
    await expect(page.locator('h1')).toHaveText('Users')

    await page.locator('button.btn-primary', { hasText: '+ New Agent' }).click()
    await expect(page.locator('.modal')).toBeVisible()
    await page.fill('.modal input[type="text"]', 'Delete Me')
    await page.fill('.modal input[type="email"]', 'deleteme@example.com')
    await page.fill('.modal input[type="password"]', 'DeleteMe1!')
    await page.click('.modal button[type="submit"]')
    await expect(page.locator('.modal')).not.toBeVisible()

    const agentRow = page.locator('table.table tbody tr').filter({ hasText: 'deleteme@example.com' })
    await expect(agentRow).toBeVisible()

    page.on('dialog', dialog => dialog.accept())
    await agentRow.locator('button.btn-danger-sm').click()

    await expect(agentRow).not.toBeVisible()
  })

  test('deleted agent does not reappear after a page reload', async ({ page }) => {
    await login(page, 'admin@helpdesk.com', 'Admin1234!')
    await expect(page).toHaveURL('/')
    await page.goto('/users')
    await expect(page.locator('h1')).toHaveText('Users')

    await page.locator('button.btn-primary', { hasText: '+ New Agent' }).click()
    await expect(page.locator('.modal')).toBeVisible()
    await page.fill('.modal input[type="text"]', 'Soft Delete Test')
    await page.fill('.modal input[type="email"]', 'softdelete@example.com')
    await page.fill('.modal input[type="password"]', 'SoftDel1!')
    await page.click('.modal button[type="submit"]')
    await expect(page.locator('.modal')).not.toBeVisible()

    const agentRow = page.locator('table.table tbody tr').filter({ hasText: 'softdelete@example.com' })
    await expect(agentRow).toBeVisible()

    page.on('dialog', dialog => dialog.accept())
    await agentRow.locator('button.btn-danger-sm').click()

    await expect(agentRow).not.toBeVisible()

    await page.reload()
    await expect(page.locator('table.table')).toBeVisible()

    const reloadedRow = page.locator('table.table tbody tr').filter({ hasText: 'softdelete@example.com' })
    await expect(reloadedRow).not.toBeVisible()
  })
})

test.describe('Users page — edit agent', () => {
  test('edit name only — new name appears in the table and modal closes', async ({ page }) => {
    await login(page, 'admin@helpdesk.com', 'Admin1234!')
    await expect(page).toHaveURL('/')
    await page.goto('/users')
    await expect(page.locator('h1')).toHaveText('Users')

    // Create an agent first
    await page.locator('button.btn-primary', { hasText: '+ New Agent' }).click()
    await expect(page.locator('.modal')).toBeVisible()
    await page.fill('.modal input[type="text"]', 'Original Name')
    await page.fill('.modal input[type="email"]', 'editname@example.com')
    await page.fill('.modal input[type="password"]', 'EditMe1!')
    await page.click('.modal button[type="submit"]')
    await expect(page.locator('.modal')).not.toBeVisible()

    const agentRow = page.locator('table.table tbody tr').filter({ hasText: 'editname@example.com' })
    await expect(agentRow).toBeVisible()

    // Open the edit modal
    await agentRow.locator('button.btn-icon-sm[title="Edit"]').click()
    await expect(page.locator('.modal')).toBeVisible()
    await expect(page.locator('.modal h2')).toHaveText('Edit Agent')

    // Change name only
    await page.fill('#edit-name', 'Updated Name')
    await page.click('.modal button[type="submit"]')

    await expect(page.locator('.modal')).not.toBeVisible()
    const updatedRow = page.locator('table.table tbody tr').filter({ hasText: 'editname@example.com' })
    await expect(updatedRow).toBeVisible()
    await expect(updatedRow).toContainText('Updated Name')
  })

  test('edit with duplicate email — modal stays open with error message', async ({ page }) => {
    await login(page, 'admin@helpdesk.com', 'Admin1234!')
    await expect(page).toHaveURL('/')
    await page.goto('/users')
    await expect(page.locator('h1')).toHaveText('Users')

    // Create an agent first
    await page.locator('button.btn-primary', { hasText: '+ New Agent' }).click()
    await expect(page.locator('.modal')).toBeVisible()
    await page.fill('.modal input[type="text"]', 'Conflict Agent')
    await page.fill('.modal input[type="email"]', 'conflictagent@example.com')
    await page.fill('.modal input[type="password"]', 'Conflict1!')
    await page.click('.modal button[type="submit"]')
    await expect(page.locator('.modal')).not.toBeVisible()

    const agentRow = page.locator('table.table tbody tr').filter({ hasText: 'conflictagent@example.com' })
    await expect(agentRow).toBeVisible()

    // Open the edit modal
    await agentRow.locator('button.btn-icon-sm[title="Edit"]').click()
    await expect(page.locator('.modal')).toBeVisible()
    await expect(page.locator('.modal h2')).toHaveText('Edit Agent')

    // Change email to admin's email (duplicate)
    await page.fill('#edit-email', 'admin@helpdesk.com')
    await page.click('.modal button[type="submit"]')

    // Modal should stay open and show an error
    await expect(page.locator('.modal')).toBeVisible()
    await expect(page.locator('.modal .error-msg')).toBeVisible()
  })

  test('password field is optional — modal closes and name is updated', async ({ page }) => {
    await login(page, 'admin@helpdesk.com', 'Admin1234!')
    await expect(page).toHaveURL('/')
    await page.goto('/users')
    await expect(page.locator('h1')).toHaveText('Users')

    // Create an agent first
    await page.locator('button.btn-primary', { hasText: '+ New Agent' }).click()
    await expect(page.locator('.modal')).toBeVisible()
    await page.fill('.modal input[type="text"]', 'No Password Change')
    await page.fill('.modal input[type="email"]', 'nopasschange@example.com')
    await page.fill('.modal input[type="password"]', 'NoPass1!')
    await page.click('.modal button[type="submit"]')
    await expect(page.locator('.modal')).not.toBeVisible()

    const agentRow = page.locator('table.table tbody tr').filter({ hasText: 'nopasschange@example.com' })
    await expect(agentRow).toBeVisible()

    // Open the edit modal
    await agentRow.locator('button.btn-icon-sm[title="Edit"]').click()
    await expect(page.locator('.modal')).toBeVisible()
    await expect(page.locator('.modal h2')).toHaveText('Edit Agent')

    // Change name only, leave password blank
    await page.fill('#edit-name', 'Name Only Change')
    // #edit-password is left empty intentionally

    await page.click('.modal button[type="submit"]')

    await expect(page.locator('.modal')).not.toBeVisible()
    const updatedRow = page.locator('table.table tbody tr').filter({ hasText: 'nopasschange@example.com' })
    await expect(updatedRow).toBeVisible()
    await expect(updatedRow).toContainText('Name Only Change')
  })
})

test.describe('Navigation — Users link visibility', () => {
  test('admin sees the "Users" nav link on the home page', async ({ page }) => {
    await login(page, 'admin@helpdesk.com', 'Admin1234!')
    await expect(page).toHaveURL('/')
    await expect(page.locator('nav .nav-user a[href="/users"]')).toBeVisible()
    await expect(page.locator('nav .nav-user a[href="/users"]')).toHaveText('Users')
  })

  test('agent does NOT see the "Users" nav link on the home page', async ({ page }) => {
    await login(page, 'agent@example.com', 'password123')
    await expect(page).toHaveURL('/')
    await expect(page.locator('nav .nav-user a[href="/users"]')).not.toBeVisible()
  })
})
