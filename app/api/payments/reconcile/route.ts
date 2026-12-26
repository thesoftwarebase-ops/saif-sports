import { NextResponse, after } from 'next/server'
import { cookies } from 'next/headers'

/*
 * POST /api/payments/reconcile — pull fallback for a Razorpay order.
 *
 * Checkout normally hands back a signed payment, and the webhook is the
 * backup. If either is late/lost (handler closed early, webhook URL wrong,
 * network drop), this route asks Razorpay directly for the order's payments.
 * A captured payment is applied through the same idempotent `applyCapture()`
 * as every other path, so polling can never double-book or double-charge.
 *
 * Body: { orderId }. Player session + order ownership required.
 */

const WINDOW_MS = 60 * 60 * 1000
const MAX_PER_WINDOW = 120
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

  const { getIntegrationConfig } = await import('@/lib/integrations.js')
  const integration = await getIntegrationConfig()
  if (integration.payments.provider !== 'razorpay') {
    return NextResponse.json({ ok: false, code: 'mock-only' }, { status: 404 })
  }
  const keyId = integration.payments.keyId
  const keySecret = integration.payments.keySecret
  if (!keyId || !keySecret) {
    return NextResponse.json({ ok: false, code: 'missing-keys' }, { status: 422 })
  }

  try {
    const { orderOwnerPhone } = await import('@/lib/payments.js')
    const owner = await orderOwnerPhone(orderId)
    if (!owner || owner !== session.user.phone) {
      return NextResponse.json({ ok: false, code: 'no-booking' }, { status: 404 })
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
      return NextResponse.json({ ok: false, code: `http-${res.status}` }, { status: 502 })
    }
    const data = await res.json().catch(() => null)
    const items = Array.isArray(data?.items) ? data.items : []
    type Item = { id?: unknown; status?: unknown; order_id?: unknown; amount?: unknown; currency?: unknown }
    const valid = (p: Item): p is { id: string; status: string; order_id: string; amount: number; currency: string } =>
      typeof p?.id === 'string' &&
      p.order_id === orderId &&
      typeof p.amount === 'number' &&
      Number.isInteger(p.amount) &&
      p.amount > 0 &&
      typeof p.currency === 'string' &&
      p.currency.length > 0
    let captured = items.find((p: Item) => valid(p) && p.status === 'captured') as
      | { id: string; amount: number; currency: string }
      | undefined
    const { applyCapture, captureRazorpayPayment } = await import('@/lib/payments.js')
    if (!captured) {
      // Bank authorised but Razorpay has not captured it yet. Capture it
      // now so the player is not left waiting on auto-capture.
      const authorized = items.find((p: Item) => valid(p) && p.status === 'authorized')
      if (authorized) {
        try {
          await captureRazorpayPayment({
            paymentId: String(authorized.id),
            amountPaise: Number(authorized.amount),
            currency: String(authorized.currency),
            keyId,
            keySecret,
          })
          captured = {
            id: String(authorized.id),
            amount: Number(authorized.amount),
            currency: String(authorized.currency),
          }
        } catch {
          return NextResponse.json({ ok: true, status: 'pending', applied: 0 }, { status: 200 })
        }
      }
    }
    if (!captured) {
      return NextResponse.json({ ok: true, status: 'pending', applied: 0 }, { status: 200 })
    }
    let result
    try {
      result = await applyCapture({
        orderId,
        outcome: 'captured',
        paymentId: captured.id,
        amountPaise: captured.amount,
        currency: captured.currency,
      })
    } catch (err) {
      const code = (err as { code?: unknown }).code
      const status = (err as { status?: unknown }).status
      if (typeof code === 'string' && typeof status === 'number') {
        const { logAudit } = await import('@/lib/audit.js')
        await logAudit({
          actor: 'razorpay-reconcile',
          action: 'payment.needs-refund',
          target: orderId,
          meta: { code, paymentId: captured.id },
        })
        return NextResponse.json({ ok: true, code, applied: 0 }, { status: 200 })
      }
      throw err
    }

    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({
      actor: 'razorpay-reconcile',
      action: 'payment.reconciled',
      target: orderId,
      meta: { paymentId: captured.id, applied: result.applied },
    })
    if (result.applied > 0) {
      after(async () => {
        try {
          const { notifyBookingConfirmed } = await import('@/lib/notify.js')
          await notifyBookingConfirmed({ orderId })
        } catch {
          // Notifications never break the money path.
        }
      })
    }
    return NextResponse.json(
      { ok: true, status: 'captured', applied: result.applied, paymentId: captured.id },
      { status: 200 },
    )
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
