import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { prisma } from './prisma';
import { Role } from '../enums/role.enum';

export const auth = betterAuth({
  database: prismaAdapter(prisma, {
    provider: 'postgresql',
  }),
  trustedOrigins: (process.env.TRUSTED_ORIGINS ?? '').split(',').map(o => o.trim()).filter(Boolean),
  rateLimit: {
    enabled: process.env.NODE_ENV !== 'test',
  },
  emailAndPassword: {
    enabled: true,
  },
  user: {
    additionalFields: {
      role: {
        type: 'string',
        required: true,
        defaultValue: Role.AGENT,
        input: false,
      },
    },
  },
});
