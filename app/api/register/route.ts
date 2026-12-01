import { NextResponse } from 'next/server'
import { registerInputSchema } from '@/data/schemas'
import { z } from 'zod'

/*
 * POST /api/register — creates a player account after phone verification.
 *
 * The form sends details + the OTP together; this route verifies the OTP
 * inline (same codes as /api/otp/verify: invalid | expired | no-otp),
 * refuses taken phones or emails (409), hashes password + security answer
 * (bcrypt 12), inserts the player (mock rows now, `users` collection on Atlas), then
 * issues access + refresh JWTs as httpOnly cookies. Channel-blind: the OTP
 * may have arrived by mock terminal or real WhatsApp — this route never knows.
 */

const bodySchema = registerInputSchema.extend({
  otp: z.string().length(6),
})

// 10 registrations per IP per hour — generous for humans, cheap against bots.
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

  const parsed = bodySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json(
      { ok: false, code: 'invalid', issues: parsed.error.issues.map((i) => i.path.join('.')) },
      { status: 422 },
    )
  }
  const { otp, ...fields } = parsed.data
  const { normalizePhone } = await import('@/lib/phone.js')
  const phone = normalizePhone(fields.phone)
  if (!phone) {
    return NextResponse.json({ ok: false, code: 'invalid', issues: ['phone'] }, { status: 422 })
  }

  const { getUserByPhone, getUserByEmail, getSecurityQuestions } = await import('@/data/site')
  const [phoneTaken, emailOwner] = await Promise.all([
    getUserByPhone(phone),
    fields.email ? getUserByEmail(fields.email) : Promise.resolve(null),
  ])
  if (phoneTaken) {
    return NextResponse.json({ ok: false, code: 'taken' }, { status: 409 })
  }
  if (emailOwner) {
    return NextResponse.json({ ok: false, code: 'email-taken' }, { status: 409 })
  }
  const questions = await getSecurityQuestions()
  if (!questions.some((q: { id: string }) => q.id === fields.securityQuestionId)) {
    return NextResponse.json({ ok: false, code: 'invalid', issues: ['securityQuestionId'] }, { status: 422 })
  }

  const { verifyOtp } = await import('@/lib/notify.js')
  const check = await verifyOtp(phone, otp)
  if (!check.ok) {
    if (check.reason === 'expired') {
      return NextResponse.json({ ok: false, code: 'expired' }, { status: 422 })
    }
    if (check.reason === 'no-otp') {
      return NextResponse.json({ ok: false, code: 'no-otp' }, { status: 404 })
    }
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  const bcrypt = (await import('bcryptjs')).default
  const [passwordHash, securityAnswerHash] = await Promise.all([
    bcrypt.hash(fields.password, 12),
    bcrypt.hash(fields.securityAnswer.trim(), 12),
  ])

  const id = `user-${Date.now().toString(36)}`
  const record = {
    id,
    username: fields.username.trim(),
    phone,
    ...(fields.email ? { email: fields.email } : {}),
    passwordHash,
    tagline: (fields.tagline ?? '').trim(),
    // Null until the player picks one (avatar picker ships with profile).
    avatarId: null,
    avatarBg: null,
    securityQuestionId: fields.securityQuestionId,
    securityAnswerHash,
    role: 'player' as const,
    createdAt: new Date().toISOString(),
  }

  const {
    signAccessToken,
    signRefreshToken,
    hashToken,
    storeMockRefresh,
    refreshCookieName,
  } = await import('@/lib/auth.js')
  const [access, refresh] = await Promise.all([
    signAccessToken({ id, role: 'player' }),
    signRefreshToken({ id }),
  ])
  const refreshHash = hashToken(refresh)
  const refreshExpires = Date.now() + 30 * 24 * 3600 * 1000

  if (process.env.DATA_PROVIDER === 'atlas') {
    try {
      const { getDb } = await import('@/lib/db')
      const db = await getDb()
      const { id: _omit, ...doc } = record
      await db.collection('users').insertOne({ ...doc, _id: id })
      await db.collection('refreshTokens').insertOne({
        tokenHash: refreshHash,
        userId: id,
        expiresAt: new Date(refreshExpires),
        createdAt: new Date(),
      })
    } catch (error) {
      if ((error as { code?: number })?.code === 11000) {
        const keyPattern = (error as { keyPattern?: Record<string, number> }).keyPattern ?? {}
        return NextResponse.json(
          { ok: false, code: keyPattern.email ? 'email-taken' : 'taken' },
          { status: 409 },
        )
      }
      return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
    }
  } else {
    const { users } = await import('@/data/mock/people/users.js')
    const { userSchema } = await import('@/data/schemas.js')
    users.push(userSchema.parse(record))
    storeMockRefresh({ tokenHash: refreshHash, userId: id, expiresAt: refreshExpires })
  }

  const res = NextResponse.json({ ok: true, id }, { status: 201 })
  res.headers.append('Set-Cookie', cookie('saif_access', access, 15 * 60))
  res.headers.append('Set-Cookie', cookie(refreshCookieName(), refresh, 30 * 24 * 3600))
  const { issueCsrfToken } = await import('@/lib/csrf.js')
  res.headers.append('Set-Cookie', `saif_csrf=${issueCsrfToken()}; Path=/; SameSite=Lax; Max-Age=${30 * 24 * 3600}`)
  const { logAudit } = await import('@/lib/audit.js')
  await logAudit({ actor: id, action: 'register.ok', target: phone })
  return res
}
