import { createAuthClient } from 'better-auth/react'

export const authClient = createAuthClient({
  baseURL: typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000',
})

export const { signIn, signOut, useSession } = authClient

// Better Auth additional fields aren't inferred on the client without sharing
// server types across packages. We extend the user type locally instead.
export type SessionUser = typeof authClient.$Infer.Session.user & { role: 'admin' | 'agent' }
