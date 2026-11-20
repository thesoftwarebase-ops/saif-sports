import { NextResponse } from 'next/server'
import { phoneSchema } from '@/data/schemas'

/*
 * POST /api/otp/send — starts phone verification for registration.
 *
 * Validates the phone, refuses already-registered numbers (taken),
 * rate-limits per IP, then asks the notify adapter for an OTP.
 * Mock: OTP prints in the server terminal. WhatsApp: real SMS
 * once the template clears — same call, no endpoint changes.
 */

const bodySchema = phoneSchema.transform((phone) => ({ phone }))

// 5 sends per IP per hour — OTPs are abuse-prone, tighter than enquiries.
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

  const parsed = bodySchema.safeParse((body as { phone?: unknown })?.phone)
  if (!parsed.success) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  const { normalizePhone } = await import('@/lib/phone.js')
  const phone = normalizePhone(parsed.data.phone)
  if (!phone) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  const { getUserByPhone } = await import('@/data/site')
  const existing = await getUserByPhone(phone)
  if (existing) {
    return NextResponse.json({ ok: false, code: 'taken' }, { status: 409 })
  }

  const { sendOtp } = await import('@/lib/notify.js')
  const sent = await sendOtp(phone)
  if (!sent.ok) {
    return NextResponse.json({ ok: false, code: 'send-failed' }, { status: 503 })
  }

  return NextResponse.json({ ok: true }, { status: 200 })
}
