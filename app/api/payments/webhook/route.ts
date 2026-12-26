import { NextResponse, after } from 'next/server'

/*
 * POST /api/payments/webhook — the Razorpay seam, live from day one.
 *
 * Razorpay signs every delivery; we verify the signature, normalize the
 * event, persist the raw payload first, then apply money state through
 * the SAME `applyCapture()` the mock driver uses. Duplicate deliveries
 * (same order, nothing created left) apply zero times and still 200 —
 * idempotency is in the applier, not in this route.
 *
 * Always 200 fast on verified deliveries (even no-ops) so the gateway
 * stops retrying. Anything unverifiable is 403 and never applied.
 * Captures fan out player + admin confirmations via `after()` — the
 * response never waits for WhatsApp.
 *
 * `payment.failed` is not terminal for a Checkout order: the player can
 * retry another method inside the same Razorpay order. Apply failed only
 * from the mock driver; a live failed attempt is logged and the holds
 * expire on their normal timer.
 */

export async function POST(request: Request) {
  let raw = ''
  try {
    raw = await request.text()
  } catch {
    return NextResponse.json({ ok: false, code: 'bad-body' }, { status: 400 })
  }
  const signature = request.headers.get('x-razorpay-signature') ?? ''
  let event: unknown
  try {
    event = JSON.parse(raw)
  } catch {
    return NextResponse.json({ ok: false, code: 'bad-body' }, { status: 400 })
  }

  const { getIntegrationConfig } = await import('@/lib/integrations.js')
  const integration = await getIntegrationConfig()
  const { verifyWebhookSignature, normalizeWebhookEvent, applyCapture } = await import('@/lib/payments.js')
  const valid = verifyWebhookSignature({
    body: raw,
    signature,
    secret: integration.payments.webhookSecret || null,
  })

  // Keep the latest real Razorpay delivery so the Settings tester can prove
  // the dashboard secret against a signature Razorpay actually generated.
  // Our own signed probes are marked and skipped; if Razorpay's secret is
  // wrong, the sample is still stored with `verified:false` for comparison.
  const eventId = request.headers.get('x-razorpay-event-id') ?? ''
  const probe = request.headers.get('x-saif-integration-probe') === '1'
  const eventType = (event as { event?: unknown })?.event
  if (eventId && signature && !probe && process.env.DATA_PROVIDER === 'atlas') {
    try {
      const keyMode = integration.payments.keyId.startsWith('rzp_live_') ? 'live' : 'test'
      const { getDb } = await import('@/lib/db')
      const db = await getDb()
      await db.collection('webhookSamples').updateOne(
        valid ? { _id: keyMode } : { _id: keyMode, verified: { $ne: true } },
        {
          $set: {
            rawBody: raw,
            signature,
            verified: valid,
            eventId,
            eventType: typeof eventType === 'string' ? eventType : 'unknown',
            receivedAt: new Date(),
          },
        },
        { upsert: true },
      )
    } catch {
      // The sample is diagnostic only; never break webhook delivery.
    }
  }

  if (!valid) {
    return NextResponse.json({ ok: false, code: 'forbidden' }, { status: 403 })
  }
  const norm = normalizeWebhookEvent(event)
  const isCapture = norm.status === 'captured' || norm.status === 'authorized'
  if (!isCapture && norm.status !== 'failed') {
    return NextResponse.json({ ok: true, ignored: true }, { status: 200 })
  }
  if (!norm.orderId) return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  if (
    isCapture &&
    (!Number.isInteger(norm.amountPaise) ||
      (norm.amountPaise as number) <= 0 ||
      typeof norm.currency !== 'string' ||
      !norm.currency ||
      (norm.status === 'authorized' && (!norm.paymentId || typeof norm.paymentId !== 'string')))
  ) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  try {
    if (process.env.DATA_PROVIDER === 'atlas') {
      const { getDb } = await import('@/lib/db')
      const db = await getDb()
      await db.collection('paymentLogs').insertOne({ ...norm, receivedAt: new Date() }).catch(() => null)
    }
    if (norm.status === 'failed') {
      // A failed attempt is retryable inside Checkout. Keep the order's
      // intent + holds alive; they free themselves on the hold timer.
      const { logAudit } = await import('@/lib/audit.js')
      await logAudit({
        actor: 'razorpay-webhook',
        action: 'payment.failed',
        target: norm.orderId,
        meta: { paymentId: norm.paymentId, retryable: true },
      })
      return NextResponse.json({ ok: true, ignored: true }, { status: 200 })
    }
    let outcome: 'captured' | 'failed' = 'captured'
    if (norm.status === 'authorized') {
      // Bank authorised the payment but Razorpay has not captured it yet.
      // Capture it now so a closed browser tab cannot leave it unconfirmed.
      const { captureRazorpayPayment, getRazorpayPayment } = await import('@/lib/payments.js')
      try {
        await captureRazorpayPayment({
          paymentId: norm.paymentId as string,
          amountPaise: norm.amountPaise as number,
          currency: norm.currency as string,
          keyId: integration.payments.keyId,
          keySecret: integration.payments.keySecret,
        })
      } catch {
        try {
          const latest = await getRazorpayPayment({
            paymentId: norm.paymentId as string,
            keyId: integration.payments.keyId,
            keySecret: integration.payments.keySecret,
          })
          if (latest.orderId !== norm.orderId || latest.status !== 'captured') {
            return NextResponse.json({ ok: false, code: 'capture-failed' }, { status: 503 })
          }
        } catch {
          return NextResponse.json({ ok: false, code: 'capture-failed' }, { status: 503 })
        }
      }
    }
    let result
    try {
      result = await applyCapture({
        orderId: norm.orderId,
        outcome,
        paymentId: norm.paymentId,
        amountPaise: norm.amountPaise,
        currency: norm.currency,
      })
    } catch (err) {
      // Confirm-time refusal with real money captured but no booking:
      // hold the 200 (gateway stops retrying) and flag the manual refund.
      const code = (err as { code?: unknown }).code
      const status = (err as { status?: unknown }).status
      if (typeof code === 'string' && typeof status === 'number') {
        const { logAudit } = await import('@/lib/audit.js')
        await logAudit({
          actor: 'razorpay-webhook',
          action: 'payment.needs-refund',
          target: norm.orderId,
          meta: { code, paymentId: norm.paymentId },
        })
        return NextResponse.json({ ok: true, code }, { status: 200 })
      }
      throw err
    }
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({
      actor: 'razorpay-webhook',
      action: outcome === 'captured' ? 'payment.captured' : 'payment.failed',
      target: norm.orderId,
      meta: { applied: result.applied },
    })
    if (outcome === 'captured' && result.applied > 0) {
      const orderId = norm.orderId
      after(() => notifyBooking(orderId))
    }
    return NextResponse.json({ ok: true, applied: result.applied }, { status: 200 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}

async function notifyBooking(orderId: string) {
  try {
    const { notifyBookingConfirmed } = await import('@/lib/notify.js')
    await notifyBookingConfirmed({ orderId })
  } catch {
    // notifyBookingConfirmed already never throws; this is belt-and-braces
    // so a notification fault can never surface as a webhook error.
  }
}
