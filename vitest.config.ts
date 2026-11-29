import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { tmpdir } from 'node:os'
import { defineConfig } from 'vitest/config'

const root = dirname(fileURLToPath(import.meta.url))
const posixRoot = root.replace(/\\/g, '/')

export default defineConfig({
  // Keep Vite's transform cache out of the repo. Vitest used to write
  // node_modules/.vitest-cache while `next dev` was running, which made
  // Turbopack report constant filesystem churn and pause HMR.
  cacheDir: join(tmpdir(), 'saif-sports-vitest-cache'),
  resolve: {
    alias: [
      { find: '@/', replacement: `${posixRoot}/` },
      { find: 'server-only', replacement: `${posixRoot}/tests/stub-server-only.js` },
    ],
  },
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.{js,ts}'],
    // A cold transform cache on CI can make the first dynamic route import
    // exceed the 5s default even though the test itself is fast.
    testTimeout: 15000,
    hookTimeout: 15000,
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
