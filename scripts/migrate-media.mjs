#!/usr/bin/env node
/**
 * One-time media migration: ImageKit → VPS local storage (Phase 2).
 *
 * Run inside the app container (or locally):
 *   node scripts/migrate-media.mjs           # dry-run: show files + DB changes
 *   node scripts/migrate-media.mjs --apply   # download, variant, rewrite DB
 *
 * - Scans every collection for ImageKit URLs under `/saif-sports/`.
 * - Downloads each unique original into the uploads volume at the same
 *   relative path (`/media/saif-sports/...`); originals stay byte-identical
 *   (SHA-256 verified after writing).
 * - Generates the 400/800/1200 WebP variants beside images; SVG, GIF and
 *   video keep the original only (videos are never transcoded).
 * - Backs up the old documents to `<uploads>/.migration-backups/` before
 *   rewriting, logs every URL change, and updates each collection in a
 *   transaction.
 * - Rewrites exact ImageKit URL strings to `/media/...?v=<updatedAt>`.
 * - Idempotent: re-running after success finds nothing left to migrate.
 */

import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import mongodb from 'mongodb'
import {
  MEDIA_URL_PREFIX,
  VARIANT_WIDTHS,
  sha256,
  skipsVariants,
  uploadsRoot,
  writeVariants,
} from '../lib/local-media.js'

// mongodb is CommonJS; destructure the default export so named ESM imports
// work on every Node 22 build. EJSON lives on the BSON namespace in driver v7.
const { BSON, MongoClient } = mongodb
const EJSON = BSON?.EJSON

const APPLY = process.argv.includes('--apply')
const RUN_STAMP = String(Date.now())
const IMAGEKIT_URL =
  /^https?:\/\/ik\.imagekit\.io\/[^/?#]+\/([^?#]+)(?:\?([^#]*))?(?:#.*)?$/i
const SAFE_REL_PATH = /^[A-Za-z0-9._/-]+$/

const here = path.dirname(fileURLToPath(import.meta.url))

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

/** Match an ImageKit asset URL and map it to its `/media/...` replacement. */
function parseAssetUrl(url) {
  if (typeof url !== 'string') return null
  const match = IMAGEKIT_URL.exec(url)
  if (!match) return null
  const relPath = match[1].replace(/\/+$/, '')
  const segments = relPath.split('/')
  // ImageKit path is /<imagekitId>/saif-sports/...; keep only our tree.
  if (segments[0] !== 'saif-sports' || segments.length < 2) return null
  if (segments.some((s) => !s || s.startsWith('.') || s.includes('\\'))) return null
  if (!SAFE_REL_PATH.test(relPath)) return null
  const version = new URLSearchParams(match[2] ?? '').get('updatedAt') || RUN_STAMP
  return { relPath, localUrl: `${MEDIA_URL_PREFIX}/${relPath}?v=${version}` }
}

function isPlainObject(value) {
  if (!value || typeof value !== 'object') return false
  const proto = Object.getPrototypeOf(value)
  return proto === Object.prototype || proto === null
}

function walkStrings(value, visit, parts = []) {
  if (typeof value === 'string') {
    visit(value, parts)
    return
  }
  if (Array.isArray(value)) {
    value.forEach((item, index) => walkStrings(item, visit, [...parts, index]))
    return
  }
  if (isPlainObject(value)) {
    for (const [key, child] of Object.entries(value)) {
      walkStrings(child, visit, [...parts, key])
    }
  }
}

function fail(msg) {
  console.error(msg)
  process.exitCode = 1
}

async function main() {
  if (!uri) {
    fail('MONGODB_URI is not set.')
    return
  }
  if (APPLY && typeof EJSON?.stringify !== 'function') {
    fail('mongodb driver is missing BSON.EJSON; cannot write the backup safely.')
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

    const assets = new Map() // relPath -> { relPath, originals: Map<url, count> }
    const changes = [] // { collection, id, path, from, to }

    for (const name of names) {
      const docs = await db.collection(name).find({}).toArray()
      for (const doc of docs) {
        walkStrings(doc, (value, parts) => {
          const parsed = parseAssetUrl(value)
          if (!parsed) return
          let asset = assets.get(parsed.relPath)
          if (!asset) {
            asset = { relPath: parsed.relPath, originals: new Map() }
            assets.set(parsed.relPath, asset)
          }
          asset.originals.set(value, (asset.originals.get(value) ?? 0) + 1)
          if (parts.length === 0) return
          changes.push({
            collection: name,
            id: doc._id,
            path: parts.join('.'),
            from: value,
            to: parsed.localUrl,
          })
        })
      }
    }

    console.log(`DB: ${dbName}`)
    console.log(`Uploads root: ${root}`)
    console.log(`Mode: ${APPLY ? 'APPLY' : 'DRY-RUN (pass --apply to write files + DB)'}`)
    console.log('')

    if (assets.size === 0 && changes.length === 0) {
      console.log('No ImageKit asset URLs found in the database. Nothing to migrate.')
      return
    }

    console.log(`Unique files: ${assets.size}`)
    for (const asset of [...assets.values()].sort((a, b) => a.relPath.localeCompare(b.relPath))) {
      const target = path.join(root, ...asset.relPath.split('/'))
      console.log(`  ${asset.relPath}`)
      console.log(`    -> ${target} (${fs.existsSync(target) ? 'file exists' : 'missing'})`)
      for (const [original, count] of asset.originals) {
        console.log(`    from ${original}${count > 1 ? ` (x${count})` : ''}`)
      }
    }
    console.log('')
    console.log(`DB field updates: ${changes.length}`)
    for (const change of changes) {
      console.log(`  ${change.collection}/${String(change.id)} ${change.path}`)
      console.log(`    ${change.from}`)
      console.log(`    -> ${change.to}`)
    }
    console.log('')

    if (!APPLY) {
      console.log('Dry-run complete. No files or DB documents were changed.')
      return
    }

    // ── 1. Download originals + compare bytes + generate variants ─────────
    await fsp.mkdir(root, { recursive: true })
    const failures = []
    let downloaded = 0
    let unchangedCount = 0
    let variantsBuilt = 0

    for (const asset of [...assets.values()].sort((a, b) => a.relPath.localeCompare(b.relPath))) {
      const target = path.join(root, ...asset.relPath.split('/'))
      const dir = path.dirname(target)
      const [original] = asset.originals.keys()
      try {
        await fsp.mkdir(dir, { recursive: true })
        const res = await fetch(original, {
          redirect: 'follow',
          signal: AbortSignal.timeout(60000),
        })
        if (!res.ok) throw new Error(`download failed: HTTP ${res.status}`)
        const bytes = Buffer.from(await res.arrayBuffer())
        const headerLength = Number(res.headers.get('content-length') ?? NaN)
        if (Number.isFinite(headerLength) && headerLength > 0 && headerLength !== bytes.length) {
          throw new Error(`size mismatch: header ${headerLength}, body ${bytes.length}`)
        }
        const digest = sha256(bytes)

        let existing = null
        try {
          existing = await fsp.readFile(target)
        } catch {
          // First run: file does not exist yet.
        }
        const sameBytes = existing != null && sha256(existing) === digest
        if (sameBytes) {
          unchangedCount += 1
          console.log(
            `  unchanged ${asset.relPath} (${bytes.length} bytes, sha256=${digest.slice(0, 12)}…)`,
          )
        } else {
          const tmp = `${target}.part-${process.pid}`
          try {
            await fsp.writeFile(tmp, bytes)
            const written = sha256(await fsp.readFile(tmp))
            if (written !== digest) throw new Error('checksum mismatch after write')
            await fsp.rename(tmp, target)
          } finally {
            await fsp.rm(tmp, { force: true }).catch(() => {})
          }
          downloaded += 1
          console.log(
            `  downloaded ${asset.relPath} (${bytes.length} bytes, sha256=${digest.slice(0, 12)}…)`,
          )
        }

        if (!skipsVariants(asset.relPath)) {
          const base = path.basename(asset.relPath).replace(/\.[^.]+$/, '')
          const variantsPresent = VARIANT_WIDTHS.every((width) => {
            try {
              return fs.statSync(path.join(dir, `${base}-${width}.webp`)).size > 0
            } catch {
              return false
            }
          })
          if (!sameBytes || !variantsPresent) {
            // Source of truth is always the stored original, never a variant.
            const source = await fsp.readFile(target)
            const written = await writeVariants(source, target, base)
            variantsBuilt += written.length
            console.log(`    variants ${written.map((v) => v.width).join('/')} webp written`)
          }
        }
      } catch (err) {
        failures.push(asset.relPath)
        console.error(`  FAILED ${asset.relPath}: ${err?.message ?? err}`)
      }
    }

    if (failures.length > 0) {
      console.error('')
      console.error(`Aborted before DB rewrite: ${failures.length} file(s) failed.`)
      process.exitCode = 1
      return
    }

    // ── 2. Group updates per collection (one transaction per collection) ─
    const updatesByCollection = new Map()
    for (const change of changes) {
      let entries = updatesByCollection.get(change.collection)
      if (!entries) {
        entries = new Map()
        updatesByCollection.set(change.collection, entries)
      }
      const key = String(change.id)
      let entry = entries.get(key)
      if (!entry) {
        entry = { id: change.id, set: {} }
        entries.set(key, entry)
      }
      entry.set[change.path] = change.to
    }

    // ── 3. Backup old documents to the uploads volume ────────────────────
    const backup = { createdAt: new Date().toISOString(), db: dbName, documents: [] }
    for (const [collection, entries] of updatesByCollection) {
      for (const entry of entries.values()) {
        const doc = await db.collection(collection).findOne({ _id: entry.id })
        if (doc) backup.documents.push({ collection, _id: entry.id, doc })
      }
    }
    const backupDir = path.join(root, '.migration-backups')
    await fsp.mkdir(backupDir, { recursive: true })
    const backupFile = path.join(
      backupDir,
      `media-urls-${new Date().toISOString().replace(/[-:.]/g, '')}.json`,
    )
    await fsp.writeFile(backupFile, EJSON.stringify(backup, undefined, 2), 'utf8')
    console.log('')
    console.log(`Backup written: ${backupFile} (${backup.documents.length} docs)`)

    // ── 4. Rewrite the stored URLs ───────────────────────────────────────
    let docsUpdated = 0
    for (const [collection, entries] of updatesByCollection) {
      const session = client.startSession()
      try {
        await session.withTransaction(async () => {
          for (const entry of entries.values()) {
            await db
              .collection(collection)
              .updateOne({ _id: entry.id }, { $set: entry.set }, { session })
            docsUpdated += 1
          }
        })
        console.log(`Updated ${entries.size} ${collection} doc(s)`)
      } finally {
        await session.endSession()
      }
    }

    // ── 5. Verify no ImageKit asset URLs remain ──────────────────────────
    let remaining = 0
    for (const name of names) {
      const docs = await db.collection(name).find({}).toArray()
      for (const doc of docs) {
        walkStrings(doc, (value) => {
          if (parseAssetUrl(value)) remaining += 1
        })
      }
    }

    console.log('')
    console.log(
      `Summary: downloaded=${downloaded} unchanged=${unchangedCount} ` +
        `variants=${variantsBuilt} docs=${docsUpdated} ` +
        `backup=${backup.documents.length} remainingImageKitRefs=${remaining}`,
    )
    if (remaining > 0) {
      console.error('Some ImageKit references still remain in the database.')
      process.exitCode = 1
    }
  } finally {
    await client.close()
  }
}

main().catch((err) => {
  console.error(err?.stack ?? err)
  process.exitCode = 1
})
