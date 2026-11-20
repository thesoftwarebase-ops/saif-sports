import { fileURLToPath } from 'node:url'
import { dirname } from 'node:path'
import { defineConfig } from 'vitest/config'

const root = dirname(fileURLToPath(import.meta.url))
const posixRoot = root.replace(/\\/g, '/')

export default defineConfig({
  resolve: {
    alias: [
      { find: '@/', replacement: `${posixRoot}/` },
      { find: 'server-only', replacement: `${posixRoot}/tests/stub-server-only.js` },
    ],
  },
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.{js,ts}'],
    alias: [
      { find: '@/', replacement: `${posixRoot}/` },
      { find: 'server-only', replacement: `${posixRoot}/tests/stub-server-only.js` },
    ],
    server: {
      deps: {
        // Transform `server-only` instead of externalizing it to Node,
        // so the stub alias above applies during tests.
        inline: ['server-only'],
      },
    },
  },
})
