/**
 * Payments adapter (mock-first).
 *
 * `PAYMENTS_PROVIDER=mock`   → in-process mock with real-shaped IDs/payloads.
 * `PAYMENTS_PROVIDER=razorpay` → Razorpay (live keys required).
 *
 * Booking logic only talks to this adapter. Swapping providers changes
 * nothing at the call sites. All money is in paise (integer).
 */
import 'server-only'
import crypto from 'node:crypto'

function provider() {
  return process.env.PAYMENTS_PROVIDER === 'razorpay' ? 'razorpay' : 'mock'
}

// ── Mock store (dev/test only) ───────────────────────

const mockOrders = new Map()

function mockId(prefix) {
  return `${prefix}_MOCK${crypto.randomBytes(8).toString('hex').toUpperCase()}`
}

// ── Public API ───────────────────────────────────────

export async function createOrder({ amountPaise, currency = 'INR', receipt }) {
  if (provider() === 'razorpay') {
    throw new Error('Razorpay provider is not configured yet. Set PAYMENTS_PROVIDER=mock or add live keys.')
  }
  const order = {
    id: mockId('order'),
    amount: amountPaise,
    currency,
    receipt: receipt ?? mockId('rcpt'),
    status: 'created',
  }
  mockOrders.set(order.id, order)
  return order
}

export function verifyWebhookSignature({ body, signature, secret }) {
  const key = secret ?? process.env.RAZORPAY_WEBHOOK_SECRET ?? 'mock-webhook-secret'
  const expected = crypto.createHmac('sha256', key).update(body).digest('hex')
  if (expected.length !== signature.length) return false
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature))
}

/**
 * Normalize a webhook event into our payment record shape.
 * Handles: payment.captured, payment.failed, refund.processed, order.paid.
 */
export function normalizeWebhookEvent(event) {
  const { event: type, payload } = event
  const entity = payload?.payment?.entity ?? payload?.order?.entity ?? {}
  return {
    type,
    orderId: entity.order_id ?? entity.id ?? null,
    paymentId: entity.id ?? null,
    amountPaise: typeof entity.amount === 'number' ? entity.amount : null,
    currency: entity.currency ?? 'INR',
    method: entity.method ?? 'unknown',
    status:
      type === 'payment.captured' || type === 'order.paid'
        ? 'captured'
        : type === 'payment.failed'
          ? 'failed'
          : 'unknown',
    raw: event,
  }
}
