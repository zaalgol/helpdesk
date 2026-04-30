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
  await page.waitForURL('/')
}

test.describe('Auth routing', () => {
  test('unauthenticated user visiting / is redirected to /login', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveURL('/login')
  })

  test('unauthenticated user visiting /users is redirected to /login', async ({ page }) => {
    await page.goto('/users')
    await expect(page).toHaveURL('/login')
  })

  test('authenticated user visiting /login is redirected to /', async ({ page }) => {
    await login(page, 'admin@helpdesk.com', 'Admin1234!')
    await expect(page).toHaveURL('/')
    await page.goto('/login')
    await expect(page).toHaveURL('/')
  })

  test('after sign out, user is redirected to /login and / also redirects to /login', async ({ page }) => {
    await login(page, 'admin@helpdesk.com', 'Admin1234!')
    await expect(page).toHaveURL('/')
    await page.click('.btn-outline')
    await expect(page).toHaveURL('/login')
    await page.goto('/')
    await expect(page).toHaveURL('/login')
  })
})
