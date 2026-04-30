import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    port: process.env.VITE_PORT ? parseInt(process.env.VITE_PORT) : undefined,
    proxy: {
      '/api': {
        target: `http://localhost:${process.env.VITE_API_PORT ?? '3000'}`,
        changeOrigin: true,
      },
    },
  },
})
