import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { otpInputSchema } from '@/data/schemas'

/*
 * POST /api/profile/phone — moves the player's login number.
 * Session required. The new number must arrive with a live OTP
 * (sent via POST /api/otp/send, which already refuses taken numbers);
 * the code is consumed exactly once and the number is re-checked
 * against other accounts before the swap. 5 attempts per IP per hour.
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
  const jar = await cookies()
  const { sessionUser } = await import('@/lib/auth.js')
  const session = await sessionUser(jar.get('saif_access')?.value)
  if (!session || session.role !== 'player') {
    return NextResponse.json({ ok: false, code: 'unauthorized' }, { status: 401 })
  }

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

  const parsed = otpInputSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  const { normalizePhone } = await import('@/lib/phone.js')
  const phone = normalizePhone(parsed.data.phone)
  if (!phone) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  if (phone === session.user.phone) {
    return NextResponse.json({ ok: false, code: 'same' }, { status: 422 })
  }

  const { verifyOtp } = await import('@/lib/notify.js')
  const check = await verifyOtp(phone, parsed.data.otp)
  if (!check.ok) {
    const code = check.reason === 'expired' ? 'expired' : check.reason === 'no-otp' ? 'no-otp' : 'mismatch'
    return NextResponse.json({ ok: false, code }, { status: 422 })
  }

  const { getUserByPhone } = await import('@/data/site')
  const clash = await getUserByPhone(phone)
  if (clash && String((clash as { id?: string; _id?: unknown }).id ?? (clash as { _id?: unknown })._id) !== session.id) {
    return NextResponse.json({ ok: false, code: 'taken' }, { status: 409 })
  }

  if (process.env.DATA_PROVIDER === 'atlas') {
    try {
      const { getDb } = await import('@/lib/db')
      const db = await getDb()
      await db.collection('users').updateOne({ _id: session.id }, { $set: { phone } })
    } catch {
      return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
    }
  } else {
    const { users } = await import('@/data/mock/people/users.js')
    const row = users.find((u) => u.id === session.id)
    if (!row) {
      return NextResponse.json({ ok: false, code: 'no-account' }, { status: 404 })
    }
    row.phone = phone
  }

  const { logAudit } = await import('@/lib/audit.js')
  await logAudit({ actor: session.id, action: 'profile.phone', target: phone })
  return NextResponse.json({ ok: true, phone }, { status: 200 })
}
