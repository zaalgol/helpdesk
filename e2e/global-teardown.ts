import { execSync } from 'child_process'
import path from 'path'

export default async function globalTeardown() {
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
