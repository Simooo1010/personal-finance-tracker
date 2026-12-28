import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const alias = { '@': fileURLToPath(new URL('.', import.meta.url)) }

export default defineConfig({
  test: {
    projects: [
      { resolve: { alias }, test: { name: 'unit', include: ['tests/*.test.ts'] } },
      // Needs the local sandbox: npm run sandbox && npm run test:db
      { resolve: { alias }, test: { name: 'db', include: ['tests/db/*.test.ts'] } },
    ],
  },
})
