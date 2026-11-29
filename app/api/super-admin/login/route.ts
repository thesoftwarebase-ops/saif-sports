import { NextResponse } from 'next/server'
import { adminLoginInputSchema } from '@/data/schemas'

/*
 * POST /api/super-admin/login — the staff door. Admins sign in with
 * phone + password; Super-Admins sign in with email + password. Accounts
 * are created inside the console, never by self-registration. Same armor
 * as the player login — IP rate limit, per-identifier lockout (5 wrong →
 * 15-min lock, 423 + Retry-After), audit, CSRF, rotating refresh cookies
 * with the staff role claim.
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

// Brute-force guard: 5 wrong passwords per identity → 15-minute lock.
// In-memory like the player limits (single-standalone; restarts clear it).
const MAX_FAILS = 5
const LOCK_MS = 15 * 60 * 1000
const locks = new Map<string, { fails: number; lockedUntil: number }>()

function lockRemainingMs(identity: string) {
  const record = locks.get(identity)
  if (!record) return 0
  return Math.max(0, record.lockedUntil - Date.now())
}

function registerFail(identity: string) {
  const now = Date.now()
  const record = locks.get(identity) ?? { fails: 0, lockedUntil: 0 }
  record.fails += 1
  if (record.fails >= MAX_FAILS) {
    record.lockedUntil = now + LOCK_MS
    record.fails = 0
  }
  locks.set(identity, record)
  return Math.max(0, record.lockedUntil - now)
}

function cookie(name: string, value: string, maxAge: number) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : ''
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax${secure}; Max-Age=${maxAge}`
}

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

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false, code: 'bad-body' }, { status: 400 })
  }

  const parsed = adminLoginInputSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  const identifier = parsed.data.identifier
  const isEmail = identifier.includes('@')
  const { normalizePhone } = await import('@/lib/phone.js')
  const phone = isEmail ? null : normalizePhone(identifier)
  if (!isEmail && !phone) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  const identity = isEmail ? identifier.toLowerCase() : (phone as string)

  const { logAudit } = await import('@/lib/audit.js')
  const { getUserByEmail, getUserByPhone } = await import('@/data/site')
  // Admins use phone + password; Super-Admins use email + password. Players
  // have their own door even if the identifier collides.
  const user = isEmail ? await getUserByEmail(identity) : await getUserByPhone(identity)
  if (!user || (user.role !== 'admin' && user.role !== 'super-admin')) {
    await logAudit({ actor: identity, action: 'super-admin-login.no-account' })
    return NextResponse.json({ ok: false, code: 'no-account' }, { status: 404 })
  }

  const remaining = lockRemainingMs(identity)
  if (remaining > 0) {
    const wait = Math.ceil(remaining / 1000)
    const res = NextResponse.json({ ok: false, code: 'locked', retryAfterSecs: wait }, { status: 423 })
    res.headers.set('Retry-After', String(wait))
    return res
  }

  const bcrypt = (await import('bcryptjs')).default
  const match = await bcrypt.compare(parsed.data.password, user.passwordHash)
  if (!match) {
    const lockedFor = registerFail(identity)
    if (lockedFor > 0) {
      await logAudit({ actor: user.id, action: 'super-admin-login.locked', target: identity })
      const wait = Math.ceil(lockedFor / 1000)
      const res = NextResponse.json({ ok: false, code: 'locked', retryAfterSecs: wait }, { status: 423 })
      res.headers.set('Retry-After', String(wait))
      return res
    }
    await logAudit({ actor: user.id, action: 'super-admin-login.fail', target: identity })
    return NextResponse.json({ ok: false, code: 'wrong-password' }, { status: 401 })
  }
  locks.delete(identity)

  const {
    signAccessToken,
    signRefreshToken,
    hashToken,
    storeMockRefresh,
    refreshCookieName,
  } = await import('@/lib/auth.js')
  const [access, refresh] = await Promise.all([
    signAccessToken({ id: user.id, role: user.role }),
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

  const res = NextResponse.json({ ok: true, id: user.id, role: user.role }, { status: 200 })
  res.headers.append('Set-Cookie', cookie('saif_access', access, 15 * 60))
  res.headers.append('Set-Cookie', cookie(refreshCookieName(), refresh, 30 * 24 * 3600))
  const { issueCsrfToken } = await import('@/lib/csrf.js')
  res.headers.append('Set-Cookie', `saif_csrf=${issueCsrfToken()}; Path=/; SameSite=Lax; Max-Age=${30 * 24 * 3600}`)
  await logAudit({ actor: user.id, action: 'super-admin-login.ok', target: identity })
  return res
}
