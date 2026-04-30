import 'dotenv/config'
import { prisma } from '../lib/prisma'

// Delete all test data in FK-safe order without resetting the schema.
// Called from global teardown after all e2e tests complete.
async function teardownDb() {
  await prisma.$transaction([
    prisma.message.deleteMany(),
    prisma.ticket.deleteMany(),
    prisma.verification.deleteMany(),
    prisma.session.deleteMany(),
    prisma.account.deleteMany(),
    prisma.user.deleteMany(),
  ])
  console.log('Test database cleaned.')
}

teardownDb()
  .catch(console.error)
  .finally(() => prisma.$disconnect())
