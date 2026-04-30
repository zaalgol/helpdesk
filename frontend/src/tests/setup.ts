import '@testing-library/jest-dom'

// Mock better-auth/react so tests don't try to reach a real auth server
vi.mock('../lib/auth-client', () => ({
  authClient: {},
  signIn: { email: vi.fn() },
  signOut: vi.fn(),
  useSession: vi.fn(() => ({ data: null, isPending: false })),
}))
