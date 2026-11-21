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

// Mock rows are plain objects (their JSDoc shapes are closed), so flag
// writes go through a loose record — same field the queries read.
function setMockChargeFlag(bookings, bookingId, extraCharges) {
  const bk = bookings.find((x) => x.id === bookingId)
  if (!bk) return
  const rec = /** @type {Record<string, unknown>} */ (bk)
  rec.hasPendingCharges = extraCharges.some(
    (x) => x.bookingId === bookingId && x.status === 'pending' && x.paymentMode === 'pending',
  )
}

// ── Capture (mock-today, Razorpay-tomorrow) ─────────────────

/*
 * Apply a captured/failed payment to an order's bookings.
 * The ONLY writer that moves money state: both the mock-capture route
 * and the real webhook route come through here — same code, same
 * idempotency, whichever provider minted the order.
 *
 * captured → each created payment flips to captured, its booking gains
 *   paidPaise; a booking whose paid covers its amount flips to paid,
 *   otherwise it stays pending with a smaller balance (advance case —
 *   the rest stays payable, no deadline, per the brief).
 * failed → payments flip to failed; bookings stay pending (balance owed).
 * Anything for an order with no created payments is a no-op — duplicate
 * deliveries and late arrivals return 200 having changed nothing.
 */
export async function applyCapture({ orderId, outcome, paymentId = null }) {
  if (!orderId || (outcome !== 'captured' && outcome !== 'failed')) {
    throw new Error('orderId + captured|failed required')
  }
  if (process.env.DATA_PROVIDER !== 'atlas') {
    const { bookings } = await import('@/data/mock/booking/bookings.js')
    const { payments } = await import('@/data/mock/booking/payments.js')
    const { extraCharges } = await import('@/data/mock/booking/extra-charges.js')
    const open = payments.filter((p) => p.orderId === orderId && p.status === 'created')
    if (open.length === 0) return { applied: 0, status: 'noop' }
    for (const p of open) {
      p.status = outcome
      if (outcome === 'captured') p.razorpayPaymentId = paymentId ?? mockId('pay')
      if (p.chargeId) {
        // Charge money settles the charge only — the booking's slot
        // math is never touched by equipment money.
        if (outcome === 'captured') {
          const c = extraCharges.find((x) => x.id === p.chargeId)
          if (c && c.status === 'pending') c.status = 'paid'
          setMockChargeFlag(bookings, p.bookingId, extraCharges)
        }
        continue
      }
      const b = bookings.find((x) => x.id === p.bookingId)
      if (b && outcome === 'captured') {
        b.paidPaise = Math.min(b.amountPaise, b.paidPaise + p.amountPaise)
        if (b.paidPaise >= b.amountPaise) b.status = 'paid'
      }
    }
    if (outcome === 'failed') {
      // Unpaid bookings die with the failed attempt — the slots go free
      // and no charge hangs over the player. Bookings that already hold
      // money are never touched: the balance stays payable.
      for (const p of open) {
        const b = bookings.find((x) => x.id === p.bookingId)
        if (b && b.status === 'pending' && (b.paidPaise ?? 0) === 0) b.status = 'cancelled'
      }
    }
    return { applied: open.length, status: outcome }
  }

  const { getDb } = await import('./db.js')
  const db = await getDb()
  const open = await db.collection('payments').find({ orderId, status: 'created' }).toArray()
  if (open.length === 0) return { applied: 0, status: 'noop' }
  if (outcome === 'captured') {
    for (const p of open) {
      const pid = paymentId ?? mockId('pay')
      try {
        await db.collection('payments').updateOne(
          { _id: p._id, status: 'created' },
          { $set: { status: 'captured', razorpayPaymentId: pid } },
        )
      } catch {
        continue
      }
      if (p.chargeId) {
        await db.collection('extraCharges').updateOne(
          { _id: p.chargeId, status: 'pending' },
          { $set: { status: 'paid' } },
        )
        const stillOpen = await db.collection('extraCharges').findOne({
          bookingId: p.bookingId,
          status: 'pending',
          paymentMode: 'pending',
        })
        await db.collection('bookings').updateOne(
          { _id: p.bookingId },
          { $set: { hasPendingCharges: !!stillOpen } },
        )
        continue
      }
      const b = await db.collection('bookings').findOne({ _id: p.bookingId })
      if (!b) continue
      const paid = Math.min(b.amountPaise, (b.paidPaise ?? 0) + p.amountPaise)
      await db.collection('bookings').updateOne(
        { _id: p.bookingId },
        { $set: { paidPaise: paid, status: paid >= b.amountPaise ? 'paid' : 'pending' } },
      )
    }
  } else {
    await db.collection('payments').updateMany({ orderId, status: 'created' }, { $set: { status: 'failed' } })
    // Same rule as mock: unpaid bookings die with the attempt (slots go
    // free, history kept as cancelled); money-holding bookings stay pending.
    await db
      .collection('bookings')
      .updateMany(
        { _id: { $in: open.map((p) => p.bookingId) }, status: 'pending', paidPaise: { $in: [0, null] } },
        { $set: { status: 'cancelled' } },
      )
  }
  return { applied: open.length, status: outcome }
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

export function verifyWebhookSignature({ body, signature, secret = null }) {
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
