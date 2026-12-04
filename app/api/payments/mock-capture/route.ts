import { NextResponse, after } from 'next/server'
import { cookies } from 'next/headers'

/*
 * POST /api/payments/mock-capture — dev-only stand-in for the Razorpay
 * checkout + webhook round trip.
 *
 * Body: { orderId, outcome: 'captured' | 'failed' }. Builds the same
 * normalized event the real webhook would and runs it through the SAME
 * `applyCapture()` — so everything proven here holds when live keys land.
 * Refused in production and in Live mode (404): real money only ever moves
 * through the Razorpay checkout + webhook.
 */

const WINDOW_MS = 60 * 60 * 1000
const MAX_PER_WINDOW = 30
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

export async function POST(request: Request) {
  if (process.env.NODE_ENV === 'production') {
    return NextResponse.json({ ok: false }, { status: 404 })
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

  const jar = await cookies()
  const { sessionUser } = await import('@/lib/auth.js')
  const session = await sessionUser(jar.get('saif_access')?.value)
  if (!session) return NextResponse.json({ ok: false, code: 'unauthorized' }, { status: 401 })
  if (session.role !== 'player') return NextResponse.json({ ok: false, code: 'forbidden' }, { status: 403 })

  // The mock capture is the mock adapter's payment confirmation. In Live mode
  // only the Razorpay checkout + webhook may move money.
  const { getIntegrationConfig } = await import('@/lib/integrations.js')
  const integration = await getIntegrationConfig()
  if (integration.payments.provider !== 'mock') {
    return NextResponse.json({ ok: false, code: 'mock-only' }, { status: 404 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false, code: 'bad-body' }, { status: 400 })
  }
  const b = body as { orderId?: unknown; outcome?: unknown }
  if (typeof b.orderId !== 'string' || (b.outcome !== 'captured' && b.outcome !== 'failed')) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  try {
    const { applyCapture } = await import('@/lib/payments.js')
    let result
    try {
      result = await applyCapture({ orderId: b.orderId, outcome: b.outcome })
    } catch (err) {
      // Confirm-time refusal (slot taken / shut / elapsed since reserving):
      // no row was written, so the sheet can say exactly why.
      const code = (err as { code?: unknown }).code
      const status = (err as { status?: unknown }).status
      if (typeof code === 'string' && typeof status === 'number') {
        return NextResponse.json({ ok: false, code }, { status })
      }
      throw err
    }
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({
      actor: session.user.phone ?? session.user.id,
      action: b.outcome === 'captured' ? 'payment.captured' : 'payment.failed',
      target: b.orderId,
      meta: { mock: true, applied: result.applied },
    })
    if (b.outcome === 'captured' && result.applied > 0) {
      const orderId = b.orderId
      after(async () => {
        try {
          const { notifyBookingConfirmed } = await import('@/lib/notify.js')
          await notifyBookingConfirmed({ orderId })
        } catch {
          // Notifications never break the money path.
        }
      })
    }
    return NextResponse.json({ ok: true, applied: result.applied, status: result.status }, { status: 200 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
