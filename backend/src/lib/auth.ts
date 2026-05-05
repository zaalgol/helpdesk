import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { prisma } from './prisma';
import { Role } from '../enums/role.enum';
import { getPublicBaseUrl, getTrustedOrigins } from './env';

export const auth = betterAuth({
  baseURL: getPublicBaseUrl(),
  database: prismaAdapter(prisma, {
    provider: 'postgresql',
  }),
  trustedOrigins: getTrustedOrigins(),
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
