import 'server-only'
import {
  MEDIA_REF_COLLECTIONS,
  collectLocalMediaPaths,
  deleteLocalMedia,
  variantRelPaths,
} from '@/lib/local-media.js'

/*
 * Delete-on-replace for local media. Called after a super-admin save (or
 * delete) succeeds with the document(s) as they were before the write:
 * every `/media/*` file only the old value referenced is removed from disk
 * once no remaining document in the content collections points at it.
 * Best-effort by design — a cleanup problem never fails the save.
 */
export async function cleanupReplacedMedia(...oldValues) {
  try {
    if (process.env.DATA_PROVIDER !== 'atlas') return []

    const candidates = new Set()
    for (const value of oldValues) {
      for (const rel of collectLocalMediaPaths(value)) candidates.add(rel)
    }
    if (candidates.size === 0) return []

    const { getDb } = await import('@/lib/db.js')
    const db = await getDb()
    const referenced = new Set()
    for (const name of MEDIA_REF_COLLECTIONS) {
      const docs = await db.collection(name).find({}).toArray()
      for (const doc of docs) {
        for (const rel of collectLocalMediaPaths(doc)) referenced.add(rel)
      }
    }
    // Variants are named from the base name only, so a still-referenced
    // same-base original (e.g. brand-logo.jpg after brand-logo.png) owns the
    // shared variant paths; never delete them with the old original.
    const protectedPaths = new Set()
    for (const rel of referenced) {
      for (const variant of variantRelPaths(rel)) protectedPaths.add(variant)
    }

    const removed = []
    for (const rel of candidates) {
      if (referenced.has(rel)) continue
      try {
        removed.push(...(await deleteLocalMedia(rel, { keepPaths: protectedPaths })))
      } catch (err) {
        console.warn(`[media-cleanup] failed to delete ${rel}: ${err?.message ?? err}`)
      }
    }
    return removed
  } catch (err) {
    console.warn(`[media-cleanup] skipped: ${err?.message ?? err}`)
    return []
  }
}
