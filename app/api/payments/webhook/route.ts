import { NextResponse } from 'next/server'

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
 * Notifications (player + admin confirmations) land in the next step.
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

  const { verifyWebhookSignature, normalizeWebhookEvent, applyCapture } = await import('@/lib/payments.js')
  if (!verifyWebhookSignature({ body: raw, signature })) {
    return NextResponse.json({ ok: false, code: 'forbidden' }, { status: 403 })
  }
  const norm = normalizeWebhookEvent(event)
  if (norm.status !== 'captured' && norm.status !== 'failed') {
    return NextResponse.json({ ok: true, ignored: true }, { status: 200 })
  }
  if (!norm.orderId) return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })

  try {
    if (process.env.DATA_PROVIDER === 'atlas') {
      const { getDb } = await import('@/lib/db')
      const db = await getDb()
      await db.collection('paymentLogs').insertOne({ ...norm, receivedAt: new Date() }).catch(() => null)
    }
    const result = await applyCapture({ orderId: norm.orderId, outcome: norm.status, paymentId: norm.paymentId })
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({
      actor: 'razorpay-webhook',
      action: norm.status === 'captured' ? 'payment.captured' : 'payment.failed',
      target: norm.orderId,
      meta: { applied: result.applied },
    })
    return NextResponse.json({ ok: true, applied: result.applied }, { status: 200 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
