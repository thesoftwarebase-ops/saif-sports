import { NextResponse, after } from 'next/server'
import { bookingLandingTarget } from '@/lib/booking-landing.js'

/*
 * POST /api/payments/callback — Razorpay Checkout callback URL.
 *
 * When callback_url is supplied, Razorpay redirects the customer here with
 * the three signed fields. We verify them with the Key Secret, apply the
 * capture through the same idempotent `applyCapture()`, then send the
 * customer to Pending when a balance remains, or to the receipt when the
 * order is settled. This is what makes the post-payment landing reliable
 * even when Checkout itself would have reloaded the booking page.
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
    const { applyCapture, getRazorpayPayment, captureRazorpayPayment } = await import('@/lib/payments.js')
    let payment: { id: string; orderId: string; amountPaise: number; currency: string; status: string }
    try {
      payment = await getRazorpayPayment({
        paymentId,
        keyId: integration.payments.keyId,
        keySecret: integration.payments.keySecret,
      })
    } catch {
      return NextResponse.redirect(new URL('/pending', request.url), 303)
    }
    if (payment.orderId !== orderId) {
      return NextResponse.redirect(new URL('/pending', request.url), 303)
    }
    if (payment.status === 'authorized') {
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
          return NextResponse.redirect(new URL('/pending', request.url), 303)
        }
      }
    }
    if (payment.status !== 'captured') {
      return NextResponse.redirect(new URL('/pending', request.url), 303)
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
    let target = receipt
    try {
      const { orderBookingTerms, orderIsBalanceTopUp } = await import('@/lib/payments.js')
      const terms = await orderBookingTerms(orderId)
      if (terms) {
        target = new URL(bookingLandingTarget({ ...terms, orderId }), request.url)
      } else if (await orderIsBalanceTopUp(orderId)) {
        // A balance top-up has no sale row, so no receipt page exists.
        target = new URL('/pending', request.url)
      }
    } catch {
      // Keep the receipt fallback if the order terms cannot be read.
    }
    return NextResponse.redirect(target, 303)
  } catch {
    return NextResponse.redirect(new URL('/pending', request.url), 303)
  }
}
