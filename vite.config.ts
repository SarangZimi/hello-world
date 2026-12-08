/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  test: {
    // A simulated browser so React components can render in tests
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
  },
})
