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

test.describe('Login page', () => {
  test('redirects to / after valid admin login', async ({ page }) => {
    await login(page, 'admin@helpdesk.com', 'Admin1234!')
    await expect(page).toHaveURL('/')
  })

  test('redirects to / after valid agent login', async ({ page }) => {
    await login(page, 'agent@example.com', 'password123')
    await expect(page).toHaveURL('/')
  })

  test('shows error message on wrong password', async ({ page }) => {
    await login(page, 'admin@helpdesk.com', 'WrongPassword!')
    await expect(page.locator('.error-msg')).toBeVisible()
  })

  test('shows error message for non-existent email', async ({ page }) => {
    await login(page, 'nobody@example.com', 'Admin1234!')
    await expect(page.locator('.error-msg')).toBeVisible()
  })

  test('shows field error and invalid class on email when submitted empty', async ({ page }) => {
    await page.goto('/login')
    await page.fill('#password', 'somepassword')
    await page.click('button[type="submit"]')
    await expect(page.locator('.field-error').first()).toBeVisible()
    await expect(page.locator('input.invalid#email')).toBeVisible()
  })

  test('shows field error and invalid class on password when submitted empty', async ({ page }) => {
    await page.goto('/login')
    await page.fill('#email', 'admin@helpdesk.com')
    await page.click('button[type="submit"]')
    await expect(page.locator('.field-error').first()).toBeVisible()
    await expect(page.locator('input.invalid#password')).toBeVisible()
  })

  test('shows field error and invalid class on email when format is invalid', async ({ page }) => {
    await page.goto('/login')
    await page.fill('#email', 'notanemail')
    await page.fill('#password', 'somepassword')
    await page.click('button[type="submit"]')
    await expect(page.locator('.field-error').first()).toBeVisible()
    await expect(page.locator('input.invalid#email')).toBeVisible()
  })

  test('show/hide password toggle changes input type to text and back', async ({ page }) => {
    await page.goto('/login')
    await expect(page.locator('#password')).toHaveAttribute('type', 'password')
    await page.click('.toggle-password')
    await expect(page.locator('#password')).toHaveAttribute('type', 'text')
    await page.click('.toggle-password')
    await expect(page.locator('#password')).toHaveAttribute('type', 'password')
  })

  test('displays user name in nav after login', async ({ page }) => {
    await login(page, 'admin@helpdesk.com', 'Admin1234!')
    await expect(page.locator('.nav-name')).not.toBeEmpty()
  })
})
