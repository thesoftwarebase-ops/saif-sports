#!/usr/bin/env node
/**
 * Sweep the uploads volume for abandoned or orphaned local media.
 *
 * Deletes files only when BOTH are true:
 *   1. no document in any non-system collection references the file, and
 *   2. the file group (original + its -400/-800/-1200 variants) has a
 *      newest mtime older than the grace period (default 24h).
 *
 * Run inside the app container (`/app`):
 *   node scripts/cleanup-media.mjs                  # dry-run (default)
 *   node scripts/cleanup-media.mjs --delete         # remove old orphans
 *   node scripts/cleanup-media.mjs --delete --grace-hours=24
 */

import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import mongodb from 'mongodb'
import {
  VARIANT_WIDTHS,
  collectLocalMediaPaths,
  uploadsRoot,
} from '../lib/local-media.js'

const { MongoClient } = mongodb
const here = path.dirname(fileURLToPath(import.meta.url))

function parseArgs(argv) {
  const out = { delete: false, graceHours: 24, error: null }
  for (const arg of argv) {
    if (arg === '--delete') {
      out.delete = true
      continue
    }
    if (arg === '--help' || arg === '-h') {
      out.help = true
      continue
    }
    if (arg.startsWith('--grace-hours')) {
      const m = /^--grace-hours=(\d+(?:\.\d+)?)$/.exec(arg)
      if (!m || !Number.isFinite(Number(m[1])) || Number(m[1]) < 0) {
        out.error = `Invalid ${arg} (expected --grace-hours=<number>, e.g. --grace-hours=24).`
        return out
      }
      out.graceHours = Number(m[1])
      continue
    }
    out.error = `Unknown argument: ${arg}`
    return out
  }
  return out
}

const args = parseArgs(process.argv.slice(2))

// Local convenience: load .env when vars aren't already set (container env wins).
try {
  const envFile = path.join(here, '..', '.env')
  if (fs.existsSync(envFile)) {
    for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
      if (!line || line.startsWith('#')) continue
      const i = line.indexOf('=')
      if (i < 0) continue
      const key = line.slice(0, i)
      let value = line.slice(i + 1)
      if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) {
        value = value.slice(1, -1)
      }
      if (!(key in process.env)) process.env[key] = value
    }
  }
} catch {
  // No local .env — use the process environment.
}

const uri = process.env.MONGODB_URI
const dbName = process.env.MONGODB_DB ?? 'saif-sports'

const VARIANT_FILE_RE = /^(.*)-(\d+)\.webp$/
const VARIANT_WIDTH_SET = new Set(VARIANT_WIDTHS.map(String))

/** Group originals and their variants under `<dir>/<base-without-ext>`. */
function groupKeyFor(rel) {
  const dir = path.posix.dirname(rel)
  const fileName = path.posix.basename(rel)
  const m = VARIANT_FILE_RE.exec(fileName)
  if (m && VARIANT_WIDTH_SET.has(m[2])) {
    return dir === '.' ? m[1] : `${dir}/${m[1]}`
  }
  const ext = path.posix.extname(fileName)
  const base = ext ? fileName.slice(0, -ext.length) : fileName
  return dir === '.' ? base : `${dir}/${base}`
}

/** Walk uploads on disk, skipping hidden files/folders (.migration-backups). */
async function walkFiles(root) {
  const out = []
  async function visit(dir) {
    let entries
    try {
      entries = await fsp.readdir(dir, { withFileTypes: true })
    } catch (err) {
      if (err?.code === 'ENOENT') return
      throw err
    }
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue
      const abs = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        await visit(abs)
        continue
      }
      if (!entry.isFile()) continue
      const stat = await fsp.stat(abs)
      out.push({
        abs,
        rel: path.relative(root, abs).split(path.sep).join('/'),
        size: stat.size,
        mtimeMs: stat.mtimeMs,
      })
    }
  }
  await visit(root)
  return out
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

async function pruneEmptyDirs(root, dirs) {
  const sorted = [...dirs].sort((a, b) => b.length - a.length)
  for (const start of sorted) {
    let dir = start
    while (true) {
      const rel = path.relative(root, dir)
      if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) break
      if (rel.split(path.sep).some((part) => part.startsWith('.'))) break
      try {
        await fsp.rmdir(dir)
      } catch {
        // Not empty or already gone — nothing higher can be empty either.
        break
      }
      dir = path.dirname(dir)
    }
  }
}

function fail(msg) {
  console.error(msg)
  process.exitCode = 1
}

async function main() {
  if (args.help) {
    console.log('Usage: node scripts/cleanup-media.mjs [--delete] [--grace-hours=24]')
    return
  }
  if (args.error) {
    fail(args.error)
    return
  }
  if (!uri) {
    fail('MONGODB_URI is not set.')
    return
  }

  const root = uploadsRoot()
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 15000 })
  await client.connect()

  try {
    const db = client.db(dbName)
    const names = (await db.listCollections({}, { nameOnly: true }).toArray())
      .map((c) => c.name)
      .filter((name) => !name.startsWith('system.'))
      .sort()

    const referenced = new Set()
    for (const name of names) {
      const docs = await db.collection(name).find({}).toArray()
      for (const doc of docs) {
        for (const rel of collectLocalMediaPaths(doc)) referenced.add(rel)
      }
    }

    const files = await walkFiles(root)
    const groups = new Map()
    for (const file of files) {
      const key = groupKeyFor(file.rel)
      let group = groups.get(key)
      if (!group) {
        group = { key, files: [], size: 0, newestMs: 0 }
        groups.set(key, group)
      }
      group.files.push(file)
      group.size += file.size
      if (file.mtimeMs > group.newestMs) group.newestMs = file.mtimeMs
    }

    const now = Date.now()
    const graceMs = args.graceHours * 60 * 60 * 1000
    const orphans = []
    let youngOrphans = 0
    let orphanBytes = 0
    for (const group of groups.values()) {
      if (group.files.some((file) => referenced.has(file.rel))) continue
      const ageMs = now - group.newestMs
      if (!(ageMs > graceMs)) {
        youngOrphans += 1
        continue
      }
      orphans.push(group)
      orphanBytes += group.size
    }
    orphans.sort((a, b) => a.key.localeCompare(b.key))

    console.log(`DB: ${dbName}`)
    console.log(`Uploads root: ${root}`)
    console.log(`Mode: ${args.delete ? 'DELETE' : 'DRY-RUN (pass --delete to remove)'}`)
    console.log(`Grace period: ${args.graceHours}h`)
    console.log('')
    console.log(`Referenced local files in DB: ${referenced.size}`)
    console.log(`Files on disk (excluding hidden): ${files.length} in ${groups.size} groups`)
    console.log(`Orphan groups older than grace: ${orphans.length} (${formatBytes(orphanBytes)})`)
    for (const group of orphans) {
      const ageH = ((now - group.newestMs) / 3600000).toFixed(1)
      console.log(
        `  ${group.key} — ${formatBytes(group.size)}, ${group.files.length} file(s), newest ${ageH}h old`,
      )
      for (const file of group.files) console.log(`    ${file.rel}`)
    }
    if (youngOrphans > 0) {
      console.log(`Young orphan groups kept within grace period: ${youngOrphans}`)
    }

    if (!args.delete) {
      console.log('')
      console.log('Dry-run complete. No files were deleted.')
      return
    }

    let removedFiles = 0
    let removedBytes = 0
    let failed = 0
    const dirs = new Set()
    for (const group of orphans) {
      for (const file of group.files) {
        try {
          await fsp.rm(file.abs, { force: true })
          removedFiles += 1
          removedBytes += file.size
          dirs.add(path.dirname(file.abs))
        } catch (err) {
          failed += 1
          console.warn(`  FAILED ${file.rel}: ${err?.message ?? err}`)
        }
      }
    }
    await pruneEmptyDirs(root, dirs)

    console.log('')
    console.log(
      `Summary: orphanGroups=${orphans.length} files=${removedFiles} ` +
        `bytes=${removedBytes} failed=${failed}`,
    )
    if (failed > 0) process.exitCode = 1
  } finally {
    await client.close()
  }
}

main().catch((err) => {
  console.error(err?.stack ?? err)
  process.exitCode = 1
})
