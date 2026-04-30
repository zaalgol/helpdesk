import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    setupFiles: ['./src/tests/setup.ts'],
    env: {
      NODE_ENV: 'test',
      DATABASE_URL: 'postgresql://test:test@localhost:5432/test',
      BETTER_AUTH_SECRET: 'test-secret-for-unit-tests-only-32chars!',
      BETTER_AUTH_URL: 'http://localhost:3001',
      TRUSTED_ORIGINS: 'http://localhost:5174',
    },
  },
})
