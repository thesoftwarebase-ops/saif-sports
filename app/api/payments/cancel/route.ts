import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'

/*
 * POST /api/payments/cancel — abandon an unpaid checkout and free its slots.
 *
 * The mock-capture “failed” path is the terminal release for an order: it
 * deletes the banked booking intent + holds (booking orders) or voids the
 * created balance payments. Before doing that on Razorpay, ask the gateway
 * whether money was already captured/authorised. If it was, refuse to
 * cancel — reconcile/verify will finish the booking instead of releasing a
 * slot that has been paid for.
 */

const WINDOW_MS = 60 * 60 * 1000
const MAX_PER_WINDOW = 60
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

  const body = (await request.json().catch(() => null)) as { orderId?: unknown } | null
  const orderId = typeof body?.orderId === 'string' ? body.orderId.trim() : ''
  if (!orderId) return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })

  try {
    const { getIntegrationConfig } = await import('@/lib/integrations.js')
    const integration = await getIntegrationConfig()

    const { orderOwnerPhone } = await import('@/lib/payments.js')
    const owner = await orderOwnerPhone(orderId)
    if (!owner || owner !== session.user.phone) {
      return NextResponse.json({ ok: false, code: 'no-booking' }, { status: 404 })
    }

    if (integration.payments.provider === 'razorpay') {
      const keyId = integration.payments.keyId
      const keySecret = integration.payments.keySecret
      if (!keyId || !keySecret) {
        return NextResponse.json({ ok: false, code: 'missing-keys' }, { status: 422 })
      }
      const res = await fetch(
        `https://api.razorpay.com/v1/orders/${encodeURIComponent(orderId)}/payments`,
        {
          headers: {
            Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`,
          },
          signal: AbortSignal.timeout(10000),
          cache: 'no-store',
        },
      )
      if (!res.ok) {
        return NextResponse.json({ ok: false, code: 'provider' }, { status: 502 })
      }
      const data = await res.json().catch(() => null)
      const items = Array.isArray(data?.items) ? data.items : []
      if (items.some((p: { status?: string }) => p?.status === 'captured')) {
        return NextResponse.json({ ok: false, code: 'paid' }, { status: 409 })
      }
      if (items.some((p: { status?: string }) => p?.status === 'authorized')) {
        return NextResponse.json({ ok: false, code: 'processing' }, { status: 409 })
      }
    }

    const { abandonBookingOrder, applyCapture } = await import('@/lib/payments.js')
    const abandoned = await abandonBookingOrder({ orderId, reason: 'player-cancelled' })
    if (abandoned.kind === 'booked') {
      return NextResponse.json({ ok: false, code: 'paid' }, { status: 409 })
    }
    // A booking order keeps its abandoned intent (so a late capture is
    // refused and audited for refund). A balance order has no intent, so
    // the failed-capture path voids its created payment rows instead.
    const applied = abandoned.ok ? 0 : (await applyCapture({ orderId, outcome: 'failed' })).applied
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({
      actor: session.user.phone ?? session.user.id,
      action: 'payment.cancelled',
      target: orderId,
      meta: { applied, abandoned: abandoned.ok },
    })
    return NextResponse.json(
      { ok: true, cancelled: true, applied, abandoned: abandoned.ok },
      { status: 200 },
    )
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
