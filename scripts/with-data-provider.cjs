#!/usr/bin/env node

/*
 * Run Next with an explicit data provider, without editing .env.
 *
 *   node scripts/with-data-provider.cjs dev mock
 *   node scripts/with-data-provider.cjs dev prod
 *   node scripts/with-data-provider.cjs build mock
 *   node scripts/with-data-provider.cjs build prod
 *
 * `prod` means the real Atlas data source (the production provider).
 * The process environment wins over .env, so this is safe for local
 * test runs and release builds. It never changes the .env file.
 */

const { spawn } = require('node:child_process')

const command = process.argv[2]
const requested = process.argv[3]
const commands = new Set(['dev', 'build', 'start'])
const providers = { mock: 'mock', prod: 'atlas', atlas: 'atlas' }

if (!commands.has(command) || !providers[requested]) {
  console.error('Usage: node scripts/with-data-provider.cjs <dev|build|start> <mock|prod|atlas>')
  process.exit(1)
}

let nextBin
try {
  nextBin = require.resolve('next/dist/bin/next')
} catch {
  console.error('Next is not installed. Run npm install first.')
  process.exit(1)
}

const child = spawn(process.execPath, [nextBin, command], {
  stdio: 'inherit',
  env: {
    ...process.env,
    DATA_PROVIDER: providers[requested],
  },
})

child.on('error', (error) => {
  console.error(error.message)
  process.exit(1)
})
child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal)
  else process.exit(code ?? 1)
})
