import { execSync } from 'child_process'
import path from 'path'

export default async function globalSetup() {
  const backendDir = path.resolve(__dirname, '../backend')

  console.log('Running Prisma migrations against test database...')
  execSync('npx prisma migrate deploy', {
    cwd: backendDir,
    stdio: 'inherit',
    env: {
      ...process.env,
      NODE_ENV: 'test',
    },
  })

  console.log('Seeding test database...')
  execSync('npm run seed', {
    cwd: backendDir,
    stdio: 'inherit',
    env: {
      ...process.env,
      NODE_ENV: 'test',
    },
  })

  console.log('Test database ready.')
}
