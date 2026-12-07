import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { z } from 'zod'

/*
 * POST /api/admin/profile/password - an Admin rotates their OWN password.
 *
 * The Admin door is login-only and Super-Admins manage accounts, but an
 * Admin must never be locked out of the account they run the venue on:
 * the current password is proven with bcrypt, the new one is hashed at the
 * same cost, every OTHER session of that Admin is revoked, and the change
 * is audited. The current session survives.
 */

const WINDOW_MS = 60 * 60 * 1000
const MAX_PER_WINDOW = 10
const hits = new Map<string, { count: number; reset: number }>()

function limited(ip: string) {
  const now = Date.now()
  const record = hits.get(ip)
  if (!record || now > record.reset) {
    hits.set(ip, { count: 1, reset: now + WINDOW_MS })
    return 0
  }
  record.count += 1
  if (record.count <= MAX_PER_WINDOW) return 0
  return Math.ceil((record.reset - now) / 1000)
}

const inputSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: z.string().min(8).max(128),
  })
  .strict()

export async function POST(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
  const retryAfter = limited(ip)
  if (retryAfter > 0) {
    const res = NextResponse.json({ ok: false, code: 'slow-down', retryAfterSecs: retryAfter }, { status: 429 })
    res.headers.set('Retry-After', String(retryAfter))
    return res
  }

  const { verifyCsrf } = await import('@/lib/csrf.js')
  if (!verifyCsrf(request)) {
    return NextResponse.json({ ok: false, code: 'csrf' }, { status: 403 })
  }

  const jar = await cookies()
  const { sessionUser, refreshCookieName, hashToken } = await import('@/lib/auth.js')
  const session = await sessionUser(jar.get('saif_access')?.value)
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ ok: false, code: 'unauthorized' }, { status: 401 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false, code: 'bad-body' }, { status: 400 })
  }
  const parsed = inputSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  try {
    const bcrypt = (await import('bcryptjs')).default
    const current = await bcrypt.compare(parsed.data.currentPassword, session.user.passwordHash)
    if (!current) {
      return NextResponse.json({ ok: false, code: 'wrong-current' }, { status: 422 })
    }
    if (parsed.data.currentPassword === parsed.data.newPassword) {
      return NextResponse.json({ ok: false, code: 'same' }, { status: 422 })
    }
    const passwordHash = await bcrypt.hash(parsed.data.newPassword, 12)

    if (process.env.DATA_PROVIDER === 'atlas') {
      const { getDb } = await import('@/lib/db.js')
      const db = await getDb()
      await db.collection('admins').updateOne({ _id: session.id }, { $set: { passwordHash, updatedAt: new Date() } })
      // Every other session of this Admin dies; the one making the change
      // keeps working, so the console never bounces mid-task.
      const currentRefresh = jar.get(refreshCookieName())?.value
      const currentHash = currentRefresh ? hashToken(currentRefresh) : null
      await db
        .collection('refreshTokens')
        .deleteMany({ userId: session.id, ...(currentHash ? { tokenHash: { $ne: currentHash } } : {}) })
        .catch(() => null)
    } else {
      const { admins } = await import('@/data/mock/people/users.js')
      const row = admins.find((a: { id: string }) => a.id === session.id)
      if (!row) return NextResponse.json({ ok: false, code: 'no-account' }, { status: 404 })
      ;(row as { passwordHash?: string }).passwordHash = passwordHash
    }

    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({ actor: session.id, action: 'admin.password.change', target: session.id })
    return NextResponse.json({ ok: true }, { status: 200 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
