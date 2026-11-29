#!/usr/bin/env node
/**
 * Main Super-Admin bootstrap (one-time, credentials never in `.env`).
 *
 * Fresh database:
 *   npm run main-admin
 *
 * Promote an existing Super-Admin (and optionally set a new password):
 *   npm run main-admin -- --promote superadmin1@gmail.com
 *   npm run main-admin -- --promote superadmin1@gmail.com --keep-password
 *
 * Non-interactive create:
 *   npm run main-admin -- --create --name "Saif" --email owner@example.com --password "long-password"
 *
 * Only one admin can hold `isMainSuperAdmin: true`. The console route for
 * creating further Super-Admins is Main-only.
 */
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const readline = require('readline/promises')
const bcrypt = require('bcryptjs')
const { MongoClient } = require('mongodb')

// Local convenience: load .env when vars aren't already set (process env wins).
try {
  const envFile = path.join(__dirname, '..', '.env')
  if (fs.existsSync(envFile)) {
    for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
      if (!line || line.startsWith('#')) continue
      const i = line.indexOf('=')
      if (i < 0) continue
      const key = line.slice(0, i)
      let value = line.slice(i + 1)
      if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1)
      if (!(key in process.env)) process.env[key] = value
    }
  }
} catch {
  // No local .env — use the process environment.
}

const args = process.argv.slice(2)
const flag = (name) => args.includes(`--${name}`)
const valueOf = (name) => {
  const index = args.indexOf(`--${name}`)
  return index >= 0 && args[index + 1] && !args[index + 1].startsWith('--') ? args[index + 1] : null
}

const uri = process.env.MONGODB_URI
const dbName = process.env.MONGODB_DB ?? 'saif-sports'
if (!uri) {
  console.error('MONGODB_URI is not set.')
  process.exit(1)
}

function ask(query) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
  return rl.question(query).finally(() => rl.close())
}

function askHidden(query) {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY) {
      reject(new Error('A password prompt needs an interactive terminal. Pass --password or --keep-password.'))
      return
    }
    process.stdout.write(query)
    const stdin = process.stdin
    const wasRaw = Boolean(stdin.isRaw)
    stdin.setRawMode(true)
    stdin.resume()
    stdin.setEncoding('utf8')
    let value = ''
    const cleanup = () => {
      stdin.setRawMode(wasRaw)
      stdin.pause()
      stdin.removeListener('data', onData)
    }
    const finish = () => {
      cleanup()
      process.stdout.write('\n')
      resolve(value)
    }
    const onData = (chunk) => {
      for (const ch of chunk) {
        if (ch === '\r' || ch === '\n' || ch === '\u0004') {
          finish()
          return
        }
        if (ch === '\u0003') {
          cleanup()
          process.stdout.write('\n')
          process.exit(1)
        }
        if (ch === '\u007f' || ch === '\b') {
          value = value.slice(0, -1)
          continue
        }
        value += ch
      }
    }
    stdin.on('data', onData)
  })
}

function validPassword(password) {
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    throw new Error('Password must be 8-128 characters.')
  }
}

function normalEmail(email) {
  const value = String(email ?? '').trim().toLowerCase()
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) throw new Error('Enter a valid email address.')
  return value
}

function normalName(name) {
  const value = String(name ?? '').trim()
  if (!value || value.length > 100) throw new Error('Name must be 1-100 characters.')
  return value
}

async function ensureMainIndex(admins) {
  try {
    await admins.createIndex(
      { isMainSuperAdmin: 1 },
      {
        unique: true,
        partialFilterExpression: { isMainSuperAdmin: true },
        name: 'one_main_super_admin',
      },
    )
  } catch {
    console.warn('Could not create the one-main index; check for duplicate Main rows.')
  }
}

async function promote(admins, email, { name = null, keepPassword = false, password = null } = {}) {
  const target = await admins.findOne({ email: normalEmail(email) })
  if (!target) throw new Error(`No admin found with email ${email}.`)
  if (target.role !== 'super-admin') throw new Error('That account is not a Super-Admin.')

  let nextPassword = password
  if (!keepPassword && !nextPassword) {
    nextPassword = await askHidden('New password (leave blank to keep the current one): ')
  }
  if (nextPassword) validPassword(nextPassword)

  const update = { isMainSuperAdmin: true, updatedAt: new Date() }
  if (name) update.username = normalName(name)
  if (nextPassword) update.passwordHash = await bcrypt.hash(nextPassword, 12)

  // Demote first so the partial unique index can never see two Main rows.
  await admins.updateMany(
    { _id: { $ne: target._id }, isMainSuperAdmin: true },
    { $set: { isMainSuperAdmin: false, updatedAt: new Date() } },
  )
  await admins.updateOne({ _id: target._id }, { $set: update })
  await ensureMainIndex(admins)
  console.log(`Main Super-Admin: ${target.email}${nextPassword ? ' (password updated)' : ''}`)
}

async function create(admins, { name, email, password }) {
  const cleanName = normalName(name)
  const cleanEmail = normalEmail(email)
  validPassword(password)
  if (await admins.findOne({ email: cleanEmail })) throw new Error('That email already belongs to an admin.')

  await admins.insertOne({
    _id: `admin-${crypto.randomUUID()}`,
    username: cleanName,
    email: cleanEmail,
    passwordHash: await bcrypt.hash(password, 12),
    role: 'super-admin',
    isMainSuperAdmin: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  })
  await ensureMainIndex(admins)
  console.log(`Main Super-Admin created: ${cleanEmail}`)
}

async function main() {
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8000 })
  await client.connect()
  try {
    const db = client.db(dbName)
    const admins = db.collection('admins')
    const existingMain = await admins.findOne({ isMainSuperAdmin: true })
    const promoteEmail = valueOf('promote')

    if (promoteEmail) {
      await promote(admins, promoteEmail, {
        name: valueOf('name'),
        keepPassword: flag('keep-password'),
        password: valueOf('password'),
      })
      return
    }

    if (existingMain) {
      console.log(`Main Super-Admin already exists: ${existingMain.email}`)
      console.log('To transfer the role: npm run main-admin -- --promote <email>')
      return
    }

    let email = valueOf('email')
    if (!email) {
      const existing = await admins
        .find({ role: 'super-admin' })
        .project({ email: 1 })
        .sort({ createdAt: 1, _id: 1 })
        .toArray()
      if (existing.length > 0) {
        console.log('Existing Super-Admins:')
        for (const row of existing) console.log(`  - ${row.email}`)
        email = (await ask('Email to promote (leave blank to create a new Main): ')).trim()
      }
    }

    if (email) {
      await promote(admins, email, {
        name: valueOf('name'),
        keepPassword: flag('keep-password'),
        password: valueOf('password'),
      })
      return
    }

    const name = valueOf('name') ?? (await ask('Name: '))
    email = valueOf('email') ? normalEmail(valueOf('email')) : (await ask('Email: ')).trim()
    const password = valueOf('password') ?? (await askHidden('Password (min 8): '))
    await create(admins, { name, email, password })
  } finally {
    await client.close()
  }
}

main().catch((error) => {
  console.error(error.message ?? error)
  process.exit(1)
})
