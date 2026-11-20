import { NextResponse } from 'next/server'
import { loginInputSchema } from '@/data/schemas'

/*
 * POST /api/login — phone + password login. Issues the same session
 * cookies as register (access + refresh httpOnly). Wrong password and
 * unknown phone both read as failed logins; the copy distinguishes
 * no-account from wrong-password for honest UX.
 */

const WINDOW_MS = 60 * 60 * 1000
const MAX_PER_WINDOW = 10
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

// Brute-force guard: 5 wrong passwords per phone → 15-minute lock.
// In-memory like the rate limits (single-standalone; restarts clear it).
// Lock events persist in the audit log.
const MAX_FAILS = 5
const LOCK_MS = 15 * 60 * 1000
const locks = new Map<string, { fails: number; lockedUntil: number }>()

function lockRemainingMs(phone: string) {
  const record = locks.get(phone)
  if (!record) return 0
  return Math.max(0, record.lockedUntil - Date.now())
}

function registerFail(phone: string) {
  const now = Date.now()
  const record = locks.get(phone) ?? { fails: 0, lockedUntil: 0 }
  record.fails += 1
  if (record.fails >= MAX_FAILS) {
    record.lockedUntil = now + LOCK_MS
    record.fails = 0
  }
  locks.set(phone, record)
  return Math.max(0, record.lockedUntil - now)
}

function cookie(name: string, value: string, maxAge: number) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : ''
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax${secure}; Max-Age=${maxAge}`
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

  const parsed = loginInputSchema.safeParse(body)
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
  const { logAudit } = await import('@/lib/audit.js')
  if (!user) {
    await logAudit({ actor: phone, action: 'login.no-account' })
    return NextResponse.json({ ok: false, code: 'no-account' }, { status: 404 })
  }

  const remaining = lockRemainingMs(phone)
  if (remaining > 0) {
    const retryAfter = Math.ceil(remaining / 1000)
    const res = NextResponse.json({ ok: false, code: 'locked', retryAfterSecs: retryAfter }, { status: 423 })
    res.headers.set('Retry-After', String(retryAfter))
    return res
  }

  const bcrypt = (await import('bcryptjs')).default
  const match = await bcrypt.compare(parsed.data.password, user.passwordHash)
  if (!match) {
    const lockedFor = registerFail(phone)
    if (lockedFor > 0) {
      await logAudit({ actor: user.id, action: 'login.locked', target: phone })
      const retryAfter = Math.ceil(lockedFor / 1000)
      const res = NextResponse.json({ ok: false, code: 'locked', retryAfterSecs: retryAfter }, { status: 423 })
      res.headers.set('Retry-After', String(retryAfter))
      return res
    }
    await logAudit({ actor: user.id, action: 'login.fail', target: phone })
    return NextResponse.json({ ok: false, code: 'wrong-password' }, { status: 401 })
  }
  locks.delete(phone)

  const {
    signAccessToken,
    signRefreshToken,
    hashToken,
    storeMockRefresh,
    refreshCookieName,
  } = await import('@/lib/auth.js')
  const role = user.role ?? 'player'
  const [access, refresh] = await Promise.all([
    signAccessToken({ id: user.id, role }),
    signRefreshToken({ id: user.id }),
  ])
  const refreshHash = hashToken(refresh)
  const refreshExpires = Date.now() + 30 * 24 * 3600 * 1000

  if (process.env.DATA_PROVIDER === 'atlas') {
    try {
      const { getDb } = await import('@/lib/db')
      const db = await getDb()
      await db.collection('refreshTokens').insertOne({
        tokenHash: refreshHash,
        userId: user.id,
        expiresAt: new Date(refreshExpires),
        createdAt: new Date(),
      })
    } catch {
      return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
    }
  } else {
    storeMockRefresh({ tokenHash: refreshHash, userId: user.id, expiresAt: refreshExpires })
  }

  const res = NextResponse.json({ ok: true, id: user.id }, { status: 200 })
  res.headers.append('Set-Cookie', cookie('saif_access', access, 15 * 60))
  res.headers.append('Set-Cookie', cookie(refreshCookieName(), refresh, 30 * 24 * 3600))
  const { issueCsrfToken } = await import('@/lib/csrf.js')
  res.headers.append('Set-Cookie', `saif_csrf=${issueCsrfToken()}; Path=/; SameSite=Lax; Max-Age=${30 * 24 * 3600}`)
  await logAudit({ actor: user.id, action: 'login.ok', target: phone })
  return res
}
