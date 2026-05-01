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

  await prisma.ticket.create({
    data: {
      subject: 'Cannot access my account',
      senderEmail: 'student@university.edu',
      senderName: 'Jane Smith',
      messages: {
        create: {
          body: 'Hi, I have been trying to log into my account for the past two days but keep getting an "invalid credentials" error. I have already tried resetting my password twice but the problem persists. Please help.',
          fromEmail: 'student@university.edu',
        },
      },
    },
  });

  console.log('Example ticket seeded.');
}

seed()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
