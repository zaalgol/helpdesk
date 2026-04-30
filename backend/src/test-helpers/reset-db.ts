import 'dotenv/config';
import { prisma } from '../lib/prisma';
import { auth } from '../lib/auth';
import { Role } from '../enums/role.enum';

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
