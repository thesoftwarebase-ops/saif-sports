import { NextResponse, after } from 'next/server'

/*
 * POST /api/payments/callback — Razorpay Checkout callback URL.
 *
 * When callback_url is supplied, Razorpay redirects the customer here with
 * the three signed fields. We verify them with the Key Secret, apply the
 * capture through the same idempotent `applyCapture()`, then send the
 * customer to the receipt. This is what makes the post-payment landing
 * reliable even when Checkout itself would have reloaded the booking page.
 */

export async function POST(request: Request) {
  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return NextResponse.json({ ok: false, code: 'bad-body' }, { status: 400 })
  }
  const orderId = String(form.get('razorpay_order_id') ?? '').trim()
  const paymentId = String(form.get('razorpay_payment_id') ?? '').trim()
  const signature = String(form.get('razorpay_signature') ?? '').trim()
  if (!orderId || !paymentId || !signature) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  const { getIntegrationConfig } = await import('@/lib/integrations.js')
  const integration = await getIntegrationConfig()
  if (integration.payments.provider !== 'razorpay') {
    return NextResponse.json({ ok: false, code: 'mock-only' }, { status: 404 })
  }
  const { verifyCheckoutSignature } = await import('@/lib/payments.js')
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

  const receipt = new URL(`/orders/${encodeURIComponent(orderId)}`, request.url)
  try {
    const { applyCapture } = await import('@/lib/payments.js')
    let result
    try {
      result = await applyCapture({ orderId, outcome: 'captured', paymentId })
    } catch (err) {
      const code = (err as { code?: unknown }).code
      const status = (err as { status?: unknown }).status
      if (typeof code === 'string' && typeof status === 'number') {
        const { logAudit } = await import('@/lib/audit.js')
        await logAudit({
          actor: 'razorpay-callback',
          action: 'payment.needs-refund',
          target: orderId,
          meta: { code, paymentId },
        })
        return NextResponse.redirect(new URL('/pending', request.url), 303)
      }
      throw err
    }
    const { logAudit } = await import('@/lib/audit.js')
    await logAudit({
      actor: 'razorpay-callback',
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
    return NextResponse.redirect(receipt, 303)
  } catch {
    return NextResponse.redirect(new URL('/pending', request.url), 303)
  }
}
