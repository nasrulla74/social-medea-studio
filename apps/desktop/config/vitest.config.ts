import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'

export default defineConfig({
  root: fileURLToPath(
    new URL('../', import.meta.url)
  ),

  plugins: [
    react(),
  ],

  resolve: {
    alias: {
      '@': fileURLToPath(
        new URL('../src', import.meta.url)
      ),
    },
  },

  test: {
    name: 'social-medea-desktop',

    environment: 'jsdom',

    globals: false,

    setupFiles: [
      './tests/setup.ts',
    ],

    include: [
      'tests/**/*.test.ts',
      'tests/**/*.test.tsx',
    ],

    clearMocks: true,
    restoreMocks: true,
    isolate: true,

    testTimeout: 10000,
    hookTimeout: 10000,

    maxWorkers: 2,
    fileParallelism: false,
  },
})
