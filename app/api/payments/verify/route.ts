import { NextResponse, after } from 'next/server'
import { cookies } from 'next/headers'

/*
 * POST /api/payments/verify — Razorpay Checkout success handoff.
 *
 * Razorpay Checkout returns three fields: razorpay_order_id,
 * razorpay_payment_id and razorpay_signature. The signature is an HMAC
 * of `order_id|payment_id` with the API key secret, so this route can
 * prove the payment belongs to the order before moving any money state.
 *
 * Only the owner of the order may verify it, and only when the saved
 * Payments provider is Razorpay. The applier is the same `applyCapture()`
 * used by the webhook: if the webhook already created the bookings this
 * call is a no-op, and a racing double delivery can never double-book.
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

  const { getIntegrationConfig } = await import('@/lib/integrations.js')
  const integration = await getIntegrationConfig()
  if (integration.payments.provider !== 'razorpay') {
    return NextResponse.json({ ok: false, code: 'mock-only' }, { status: 404 })
  }

  const body = (await request.json().catch(() => null)) as
    | {
        razorpay_order_id?: unknown
        razorpay_payment_id?: unknown
        razorpay_signature?: unknown
      }
    | null
  if (!body) return NextResponse.json({ ok: false, code: 'bad-body' }, { status: 400 })

  const orderId = typeof body.razorpay_order_id === 'string' ? body.razorpay_order_id.trim() : ''
  const paymentId = typeof body.razorpay_payment_id === 'string' ? body.razorpay_payment_id.trim() : ''
  const signature = typeof body.razorpay_signature === 'string' ? body.razorpay_signature.trim() : ''
  if (!orderId || !paymentId || !signature) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  const {
    verifyCheckoutSignature,
    orderOwnerPhone,
    applyCapture,
    getRazorpayPayment,
    captureRazorpayPayment,
  } = await import('@/lib/payments.js')
  if (
    !verifyCheckoutSignature({
      orderId,
      paymentId,
      signature,
      secret: integration.payments.keySecret || null,
    })
  ) {
    return NextResponse.json({ ok: false, code: 'bad-signature' }, { status: 403 })
  }

  try {
    const owner = await orderOwnerPhone(orderId)
    if (!owner || owner !== session.user.phone) {
      return NextResponse.json({ ok: false, code: 'no-booking' }, { status: 404 })
    }

    let payment: { id: string; orderId: string; amountPaise: number; currency: string; status: string }
    try {
      payment = await getRazorpayPayment({
        paymentId,
        keyId: integration.payments.keyId,
        keySecret: integration.payments.keySecret,
      })
    } catch (err) {
      const code = (err as { code?: unknown }).code
      return NextResponse.json(
        { ok: false, code: typeof code === 'string' ? code : 'provider-failed' },
        { status: 502 },
      )
    }
    if (payment.orderId !== orderId) {
      return NextResponse.json({ ok: false, code: 'order-mismatch' }, { status: 409 })
    }
    if (payment.status === 'authorized') {
      // Bank approved the payment but Razorpay has not captured it yet.
      // Capture it now; if auto-capture won the race, re-read the status.
      try {
        await captureRazorpayPayment({
          paymentId,
          amountPaise: payment.amountPaise,
          currency: payment.currency,
          keyId: integration.payments.keyId,
          keySecret: integration.payments.keySecret,
        })
        payment = { ...payment, status: 'captured' }
      } catch {
        try {
          payment = await getRazorpayPayment({
            paymentId,
            keyId: integration.payments.keyId,
            keySecret: integration.payments.keySecret,
          })
        } catch {
          return NextResponse.json({ ok: false, code: 'provider-failed' }, { status: 502 })
        }
      }
    }
    if (payment.status === 'authorized') {
      return NextResponse.json({ ok: false, code: 'processing' }, { status: 409 })
    }
    if (payment.status !== 'captured') {
      return NextResponse.json({ ok: false, code: 'not-captured' }, { status: 409 })
    }

    let result
    try {
      result = await applyCapture({
        orderId,
        outcome: 'captured',
        paymentId,
        amountPaise: payment.amountPaise,
        currency: payment.currency,
      })
    } catch (err) {
      // The payment is real but the slot was lost before capture. Hold the
      // response so the player is not asked to pay twice; audit for refund.
      const code = (err as { code?: unknown }).code
      const status = (err as { status?: unknown }).status
      if (typeof code === 'string' && typeof status === 'number') {
        const { logAudit } = await import('@/lib/audit.js')
        await logAudit({
          actor: 'razorpay-checkout',
          action: 'payment.needs-refund',
          target: orderId,
          meta: { code, paymentId },
        })
        return NextResponse.json({ ok: true, code, applied: 0 }, { status: 200 })
      }
      throw err
    }

    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({
      actor: 'razorpay-checkout',
      action: 'payment.captured',
      target: orderId,
      meta: { paymentId, applied: result.applied },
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
    return NextResponse.json({ ok: true, applied: result.applied, status: result.status }, { status: 200 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
