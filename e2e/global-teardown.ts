import { execSync } from 'child_process'
import path from 'path'

export default async function globalTeardown() {
  const dbUrl = process.env.DATABASE_URL ?? ''

  if (process.env.NODE_ENV !== 'test') {
    throw new Error(`global-teardown: refusing to reset — NODE_ENV is "${process.env.NODE_ENV}", expected "test"`)
  }
  if (!dbUrl.includes('helpdesk_test')) {
    throw new Error(`global-teardown: refusing to reset — DATABASE_URL does not contain "helpdesk_test" (got "${dbUrl}")`)
  }

  const backendDir = path.resolve(__dirname, '../backend')

  console.log('Cleaning up test database...')
  execSync('npx prisma migrate reset --force', {
    cwd: backendDir,
    stdio: 'inherit',
    env: {
      ...process.env,
      NODE_ENV: 'test',
    },
  })

  console.log('Test database cleaned.')
}
