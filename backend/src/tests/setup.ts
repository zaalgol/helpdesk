import { vi } from 'vitest'

// Global test setup for backend unit tests
// Prisma is mocked globally — no real DB connections are made in unit tests
vi.mock('../lib/prisma', () => ({
  prisma: {
    user: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      delete: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    account: {
      updateMany: vi.fn(),
    },
    session: {
      deleteMany: vi.fn(),
    },
    ticket: {
      updateMany: vi.fn(),
    },
    $transaction: vi.fn((operations: Promise<unknown>[]) => Promise.all(operations)),
  },
}))

// Better Auth is mocked globally — no real auth server needed
vi.mock('../lib/auth', () => ({
  auth: {
    api: {
      getSession: vi.fn(),
      signUpEmail: vi.fn(),
    },
    $Infer: {
      Session: { session: {}, user: {} },
    },
  },
}))
