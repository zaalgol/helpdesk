import 'dotenv/config';
import { prisma } from '../lib/prisma';
import { auth } from '../lib/auth';
import { Role } from '../enums/role.enum';

const dbUrl = process.env.DATABASE_URL ?? ''

if (process.env.NODE_ENV !== 'test') {
  throw new Error(`reset-db: refusing to run — NODE_ENV is "${process.env.NODE_ENV}", expected "test"`)
}
if (!dbUrl.includes('helpdesk_test')) {
  throw new Error(`reset-db: refusing to run — DATABASE_URL does not contain "helpdesk_test" (got "${dbUrl}")`)
}

// Delete all data in FK-safe order, then re-seed the admin user.
// Called after each e2e test to ensure a clean state.
async function resetDb() {
  await prisma.$transaction([
    prisma.message.deleteMany(),
    prisma.ticket.deleteMany(),
    prisma.verification.deleteMany(),
    prisma.session.deleteMany(),
    prisma.account.deleteMany(),
    prisma.user.deleteMany(),
  ]);

  await auth.api.signUpEmail({
    body: { name: 'Admin', email: 'admin@helpdesk.com', password: 'Admin1234!' },
  });

  await prisma.user.update({
    where: { email: 'admin@helpdesk.com' },
    data: { role: Role.ADMIN },
  });

  await auth.api.signUpEmail({
    body: { name: 'Agent', email: 'agent@example.com', password: 'password123' },
  });
}

resetDb()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
