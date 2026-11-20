import { NextResponse } from 'next/server'
import { recoveryResetSchema } from '@/data/schemas'

/*
 * POST /api/recovery/reset — forgot-password step two. Checks the security
 * answer (bcrypt, case preserved — the answer was hashed trimmed at
 * registration) and sets the new password. Tight limit: password resets
 * are the most abuse-prone endpoint on the site.
 */

const WINDOW_MS = 60 * 60 * 1000
const MAX_PER_WINDOW = 5
const hits = new Map<string, { count: number; reset: number }>()

// Returns 0 when allowed, otherwise seconds until the window resets.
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

export async function POST(request: Request) {
  const ip =
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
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

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false, code: 'bad-body' }, { status: 400 })
  }

  const parsed = recoveryResetSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  const { getUserByPhone } = await import('@/data/site')
  const { normalizePhone } = await import('@/lib/phone.js')
  const phone = normalizePhone(parsed.data.phone)
  if (!phone) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  const user = await getUserByPhone(phone)
  if (!user || user.role !== 'player') {
    return NextResponse.json({ ok: false, code: 'no-account' }, { status: 404 })
  }

  const bcrypt = (await import('bcryptjs')).default
  const answerMatch = await bcrypt.compare(parsed.data.answer, user.securityAnswerHash)
  if (!answerMatch) {
    return NextResponse.json({ ok: false, code: 'invalid-answer' }, { status: 422 })
  }

  const passwordHash = await bcrypt.hash(parsed.data.newPassword, 12)

  if (process.env.DATA_PROVIDER === 'atlas') {
    try {
      const { getDb } = await import('@/lib/db')
      const db = await getDb()
      await db.collection('users').updateOne({ phone }, { $set: { passwordHash } })
    } catch {
      return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
    }
  } else {
    const { users } = await import('@/data/mock/people/users.js')
    const row = users.find((u) => u.phone === phone)
    if (!row) {
      return NextResponse.json({ ok: false, code: 'no-account' }, { status: 404 })
    }
    row.passwordHash = passwordHash
  }

  const { logAudit } = await import('@/lib/audit.js')
  await logAudit({ actor: user.id, action: 'recovery.reset', target: phone })
  return NextResponse.json({ ok: true }, { status: 200 })
}
