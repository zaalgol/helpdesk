import { auth } from './lib/auth';
import { prisma } from './lib/prisma';
import { Role } from './enums/role.enum';
import dotenv from 'dotenv';

dotenv.config();

async function seed() {
  const email = 'admin@helpdesk.com';

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log('Admin already exists, skipping seed.');
    return;
  }

  await auth.api.signUpEmail({
    body: {
      name: 'Admin',
      email,
      password: 'Admin1234!',
    },
  });

  await prisma.user.update({
    where: { email },
    data: { role: Role.ADMIN },
  });

  console.log(`Admin seeded: ${email} / Admin1234!`);
}

seed()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
