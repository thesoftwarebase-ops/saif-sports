import 'server-only'

/*
 * Audit log (server-only). Every auth + profile mutation records
 * { actor, action, target, meta, createdAt }. Atlas persists to
 * `auditLogs` (365-day TTL index ships in migrate); mock keeps memory.
 * Never throws — auditing can never break the player's request.
 */

const mockAudit = []

export async function logAudit(entry) {
  const record = {
    actor: entry.actor ?? 'unknown',
    action: entry.action ?? 'unknown',
    target: entry.target ?? null,
    meta: entry.meta ?? null,
    createdAt: new Date(),
  }
  if (process.env.DATA_PROVIDER === 'atlas') {
    try {
      const { getDb } = await import('./db.js')
      const db = await getDb()
      await db.collection('auditLogs').insertOne(record)
    } catch {
      // Auditing is best-effort; the request already succeeded.
    }
    return
  }
  mockAudit.push(record)
}

/** Dev-only peephole. Never expose in production. */
export function getMockAudit() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Mock audit log is not available in production.')
  }
  return [...mockAudit]
}
