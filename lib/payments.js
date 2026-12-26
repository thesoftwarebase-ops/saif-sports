/**
 * Payments adapter (mock-first).
 *
 * Mock mode → in-process mock with real-shaped IDs/payloads.
 * Live mode → Razorpay using the keys saved in /super-admin/settings.
 *
 * Booking logic only talks to this adapter. Swapping modes changes
 * nothing at the call sites. All money is in paise (integer).
 */
import 'server-only'
import crypto from 'node:crypto'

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

function isDup(err) {
  return err?.code === 11000 || String(err?.message ?? '').includes('E11000')
}

function coded(err) {
  const code = err?.code
  const status = err?.status
  if (typeof code === 'string' && typeof status === 'number') return { code, status }
  return null
}

/*
 * Turn a banked intent into real bookings on Atlas, paid from the
 * first paise. Sequential inserts (M0-class clusters run no
 * multi-doc transactions); the `booked_slot_unique` partial index is
 * the serialization point — a duplicate key means a racing confirm
 * won the slot, so this attempt cleans up only its own partial rows
 * and hands back the winner's set instead of double-booking.
 */
async function createAtlasBookings({ db, orderId, intent, paymentId }) {
  const { quoteBooking } = await import('@/lib/quote.js')
  try {
    await quoteBooking({
      sportSlug: intent.sportSlug,
      date: intent.date,
      slots: intent.lines.map((l) => ({ courtId: l.courtId, slotStart: l.slotStart })),
      ignoreOrderId: orderId,
    })
  } catch (err) {
    await db.collection('slotHolds').deleteMany({ orderId }).catch(() => null)
    await db.collection('bookingIntents').deleteMany({ _id: orderId }).catch(() => null)
    const c = coded(err)
    if (c) throw Object.assign(new Error(c.code), { code: c.code, status: c.status })
    throw err
  }
  // Cancel may have landed while the quote was revalidating. Re-read the
  // intent immediately before writing rows so a dismissed Checkout cannot
  // still be turned into bookings by a late capture.
  const fresh = await db.collection('bookingIntents').findOne({ _id: orderId }, { projection: { abandonedAt: 1 } })
  if (fresh?.abandonedAt) {
    await db.collection('slotHolds').deleteMany({ orderId }).catch(() => null)
    throw Object.assign(new Error('cancelled'), { code: 'cancelled', status: 409 })
  }
  const { getSettings } = await import('@/data/site')
  const { unpaidWindowMs } = await import('@/lib/unpaid.js')
  const unpaidExpiresAt = new Date(Date.now() + unpaidWindowMs(await getSettings()))
  const stamp = Date.now().toString(36) + crypto.randomBytes(2).toString('hex')
  const madeIds = []
  const madePayIds = []
  try {
    for (let i = 0; i < intent.lines.length; i += 1) {
      const line = intent.lines[i]
      const due = intent.mode === 'advance' ? line.advancePaise : line.pricePaise
      const id = `bk-${stamp}-${i}`
      await db.collection('bookings').insertOne({
        _id: id,
        userPhone: intent.userPhone,
        customerName: intent.customerName,
        sportSlug: intent.sportSlug,
        date: intent.date,
        courtId: line.courtId,
        slotStart: line.slotStart,
        slotEnd: line.slotEnd,
        status: due >= line.pricePaise ? 'paid' : 'pending',
        amountPaise: line.pricePaise,
        advancePaise: line.advancePaise,
        paidPaise: Math.min(line.pricePaise, due),
        paymentMode: intent.mode,
        unpaidExpiresAt,
        orderId,
        createdAt: new Date().toISOString(),
      })
      madeIds.push(id)
      const payId = `pay-${stamp}-${i}`
      try {
        await db.collection('payments').insertOne({
          _id: payId,
          bookingId: id,
          orderId,
          razorpayPaymentId: paymentId ?? mockId('pay'),
          amountPaise: due,
          currency: 'INR',
          status: 'captured',
          method: 'mock',
          createdAt: new Date().toISOString(),
        })
      } catch (err) {
        // Same payment recorded by a racing duplicate delivery.
        if (!isDup(err)) throw err
      }
      madePayIds.push(payId)
    }
  } catch (err) {
    await db.collection('bookings').deleteMany({ _id: { $in: madeIds } }).catch(() => null)
    await db.collection('payments').deleteMany({ _id: { $in: madePayIds } }).catch(() => null)
    if (isDup(err)) {
      const live = await db
        .collection('bookings')
        .find({ orderId, status: { $in: ['pending', 'paid'] } })
        .project({ _id: 1 })
        .toArray()
      await db.collection('slotHolds').deleteMany({ orderId }).catch(() => null)
      await db.collection('bookingIntents').deleteMany({ _id: orderId }).catch(() => null)
      // A live booking for THIS order means a racing delivery of the same
      // capture already landed — answer its ids and apply nothing.
      if (live.length > 0) {
        return { applied: 0, status: 'captured', bookings: live.map((b) => String(b._id)), raced: true }
      }
      // The dup came from another order winning the slot. Our rows were
      // cleaned up above; surface `taken` so the caller audits the real
      // captured money for a refund instead of reporting a no-op.
      throw Object.assign(new Error('taken'), { code: 'taken', status: 409 })
    }
    throw err
  }
  await db.collection('slotHolds').deleteMany({ orderId }).catch(() => null)
  await db.collection('bookingIntents').deleteMany({ _id: orderId }).catch(() => null)
  return { applied: madeIds.length, status: 'captured', bookings: madeIds }
}

// ── Capture (mock-today, Razorpay-tomorrow) ─────────────────

/*
 * Turn a banked intent into real bookings, paid from the first paise.
 * Slots are re-validated fresh (taken / shut / elapsed since reserving) —
 * a slot lost meanwhile fails the whole confirm with `taken`, and no
 * row is ever written unpaid. Mock runs single-process, so the checks
 * and writes are sequential with no races to serialize.
 */
async function createMockBookings({ bookings, payments, intents, intent, paymentId }) {
  const { quoteBooking } = await import('@/lib/quote.js')
  const coded = (err) => {
    const code = err?.code
    const status = err?.status
    if (typeof code === 'string' && typeof status === 'number') return { code, status }
    return null
  }
  try {
    await quoteBooking({
      sportSlug: intent.sportSlug,
      date: intent.date,
      slots: intent.lines.map((l) => ({ courtId: l.courtId, slotStart: l.slotStart })),
      ignoreOrderId: intent.orderId,
    })
  } catch (err) {
    const at = intents.findIndex((x) => x.orderId === intent.orderId)
    if (at >= 0) intents.splice(at, 1)
    const c = coded(err)
    if (c) throw Object.assign(new Error(c.code), { code: c.code, status: c.status })
    throw err
  }
  const stamp = Date.now().toString(36) + crypto.randomBytes(2).toString('hex')
  const made = []
  const { getSettings } = await import('@/data/site')
  const { unpaidWindowMs } = await import('@/lib/unpaid.js')
  const unpaidExpiresAt = new Date(Date.now() + unpaidWindowMs(await getSettings())).toISOString()
  intent.lines.forEach((line, i) => {
    const due = intent.mode === 'advance' ? line.advancePaise : line.pricePaise
    const id = `bk-${stamp}-${i}`
    bookings.push({
      id,
      userPhone: intent.userPhone,
      customerName: intent.customerName,
      sportSlug: intent.sportSlug,
      date: intent.date,
      courtId: line.courtId,
      slotStart: line.slotStart,
      slotEnd: line.slotEnd,
      status: due >= line.pricePaise ? 'paid' : 'pending',
      amountPaise: line.pricePaise,
      advancePaise: line.advancePaise,
      paidPaise: Math.min(line.pricePaise, due),
      paymentMode: intent.mode,
      orderId: intent.orderId,
      unpaidExpiresAt,
      createdAt: new Date().toISOString(),
    })
    payments.push({
      id: `pay-${stamp}-${i}`,
      bookingId: id,
      orderId: intent.orderId,
      razorpayPaymentId: paymentId ?? mockId('pay'),
      amountPaise: due,
      currency: 'INR',
      status: 'captured',
      method: 'mock',
      createdAt: new Date().toISOString(),
    })
    made.push(id)
  })
  const at = intents.findIndex((x) => x.orderId === intent.orderId)
  if (at >= 0) intents.splice(at, 1)
  return { applied: made.length, status: 'captured', bookings: made }
}

/**
 * Mark a reserved-but-unpaid booking order abandoned when the player
 * cancels/dismisses Checkout. The intent is deliberately kept (with
 * `abandonedAt`) so a late captured payment is refused and audited for
 * a refund instead of turning into a booking; its holds are released
 * immediately and the order row is marked cancelled. Refuses when a
 * live booking already exists — money has already been applied.
 *
 * @param {{ orderId: string, reason?: string }} input
 * @returns {Promise<{ ok: boolean, kind: 'intent' | 'booked' | 'none' }>}
 */
export async function abandonBookingOrder({ orderId, reason = 'cancelled' }) {
  if (!orderId) throw new Error('orderId required')
  if (process.env.DATA_PROVIDER !== 'atlas') {
    const { bookings } = await import('@/data/mock/booking/bookings.js')
    const { intents } = await import('@/data/mock/booking/intents.js')
    const { orders } = await import('@/data/mock/booking/orders.js')
    if (bookings.some((b) => b.orderId === orderId && (b.status === 'pending' || b.status === 'paid'))) {
      return { ok: false, kind: 'booked' }
    }
    const intent = intents.find((x) => x.orderId === orderId)
    if (!intent) return { ok: false, kind: 'none' }
    const rec = /** @type {Record<string, unknown>} */ (intent)
    rec.abandonedAt = new Date().toISOString()
    rec.abandonedReason = reason
    const order = orders.find((o) => o.id === orderId)
    if (order) {
      const orderRec = /** @type {Record<string, unknown>} */ (order)
      orderRec.status = 'cancelled'
      orderRec.abandonedAt = rec.abandonedAt
    }
    return { ok: true, kind: 'intent' }
  }

  const { getDb } = await import('./db.js')
  const db = await getDb()
  const live = await db.collection('bookings').findOne(
    { orderId, status: { $in: ['pending', 'paid'] } },
    { projection: { _id: 1 } },
  )
  if (live) return { ok: false, kind: 'booked' }
  const intent = await db.collection('bookingIntents').findOne({ _id: orderId }, { projection: { _id: 1 } })
  if (!intent) return { ok: false, kind: 'none' }
  const now = new Date()
  await db.collection('bookingIntents').updateOne(
    { _id: orderId },
    { $set: { abandonedAt: now, abandonedReason: reason } },
  )
  await db.collection('slotHolds').deleteMany({ orderId }).catch(() => null)
  await db.collection('orders').updateOne(
    { _id: orderId },
    { $set: { status: 'cancelled', abandonedAt: now } },
  ).catch(() => null)
  return { ok: true, kind: 'intent' }
}

/*
 * Apply a captured/failed payment to an order.
 * The ONLY writer that moves money state: both the mock-capture route
 * and the real webhook route come through here — same code, same
 * idempotency, whichever provider minted the order.
 *
 * Booking rows are born HERE, paid from the first paise — never before.
 * The reserve step banks an intent (holds + order, no rows); the first
 * confirmed capture turns it into bookings + captured payments. A second
 * delivery (webhook + client racing, double taps) finds rows already
 * present and changes nothing.
 *
 * captured with an intent → re-validate the slots fresh (taken / shut /
 *   elapsed since reserving), then create bookings paid from the first
 *   paise (advance stays pending with the smaller balance, full flips to
 *   paid — no deadline on the rest, per the brief). A slot lost meanwhile
 *   fails the whole confirm with `taken` (webhook: money is then held
 *   without a booking — audit flags it for manual refund).
 * captured with created payments → each flips to captured, its booking
 *   gains paidPaise (balance top-ups on existing bookings).
 * failed → created payments flip to failed; bookings holding no money
 *   are cancelled (slots free, history kept); holds die with the attempt.
 * Anything for an order with neither open payments nor an intent is a
 * no-op — duplicate deliveries return 200 having changed nothing.
 */
function captureMismatch(code) {
  return Object.assign(new Error(code), { code, status: 409 })
}

function intentDuePaise(intent) {
  const lines = Array.isArray(intent?.lines) ? intent.lines : []
  if (lines.length === 0) return null
  let total = 0
  for (const line of lines) {
    const due = intent.mode === 'advance' ? line?.advancePaise : line?.pricePaise
    if (!Number.isInteger(due) || due <= 0) return null
    total += due
  }
  return total
}

function openDuePaise(open) {
  let total = 0
  for (const p of open) {
    if (!Number.isInteger(p?.amountPaise) || p.amountPaise <= 0) return null
    total += p.amountPaise
  }
  return total > 0 ? total : null
}

function assertCaptureAmount(amountPaise, expected) {
  if (amountPaise === null) return
  if (!Number.isInteger(expected) || amountPaise !== expected) throw captureMismatch('amount-mismatch')
}

/**
 * @param {{
 *   orderId: string,
 *   outcome: 'captured' | 'failed',
 *   paymentId?: string | null,
 *   amountPaise?: number | null,
 *   currency?: string | null,
 * }} input
 */
export async function applyCapture({
  orderId,
  outcome,
  paymentId = null,
  amountPaise = null,
  currency = null,
}) {
  if (!orderId || (outcome !== 'captured' && outcome !== 'failed')) {
    throw new Error('orderId + captured|failed required')
  }
  if (outcome === 'captured') {
    if (currency !== null && currency !== 'INR') throw captureMismatch('currency-mismatch')
    if (amountPaise !== null && (!Number.isInteger(amountPaise) || amountPaise <= 0)) {
      throw captureMismatch('amount-mismatch')
    }
  }
  if (process.env.DATA_PROVIDER !== 'atlas') {
    const { bookings } = await import('@/data/mock/booking/bookings.js')
    const { payments } = await import('@/data/mock/booking/payments.js')
    const { extraCharges } = await import('@/data/mock/booking/extra-charges.js')
    const { intents } = await import('@/data/mock/booking/intents.js')
    const open = payments.filter((p) => p.orderId === orderId && p.status === 'created')
    if (outcome === 'captured') {
      const existing = bookings.filter((b) => b.orderId === orderId)
      if (existing.length === 0) {
        const intent = intents.find((x) => x.orderId === orderId)
        if (intent) {
          // A cancelled checkout must never become a booking because a
          // late/retried gateway payment landed after the cancel.
          if (/** @type {{ abandonedAt?: unknown }} */ (intent).abandonedAt) {
            throw Object.assign(new Error('cancelled'), { code: 'cancelled', status: 409 })
          }
          if (amountPaise !== null) assertCaptureAmount(amountPaise, intentDuePaise(intent))
          return createMockBookings({ bookings, payments, intents, intent, paymentId })
        }
      }
    }
    if (open.length === 0) {
      // A failed reserve with no rows yet just evaporates: drop the
      // intent so the slot frees on the next read (mock holds nothing).
      if (outcome === 'failed') {
        const at = intents.findIndex((x) => x.orderId === orderId)
        if (at >= 0) intents.splice(at, 1)
        return { applied: 0, status: 'failed' }
      }
      // Money captured with no intent and no payment row is an orphan:
      // the slot was cancelled before the gateway settled. Never create
      // a booking; the caller audits it for a refund.
      if (paymentId && !payments.some((p) => p.razorpayPaymentId === paymentId)) {
        throw Object.assign(new Error('orphan'), { code: 'orphan', status: 409 })
      }
      return { applied: 0, status: 'noop' }
    }
    if (outcome === 'captured' && amountPaise !== null) {
      assertCaptureAmount(amountPaise, openDuePaise(open))
    }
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
  if (outcome === 'captured') {
    const existing = await db.collection('bookings').find({ orderId }).project({ _id: 1 }).toArray()
    if (existing.length === 0) {
      const intent = await db.collection('bookingIntents').findOne({ _id: orderId })
      if (intent) {
        // A cancelled checkout must never become a booking because a
        // late/retried gateway payment landed after the cancel.
        if (intent.abandonedAt) {
          throw Object.assign(new Error('cancelled'), { code: 'cancelled', status: 409 })
        }
        if (amountPaise !== null) assertCaptureAmount(amountPaise, intentDuePaise(intent))
        return createAtlasBookings({ db, orderId, intent, paymentId })
      }
    }
  }
  if (open.length === 0) {
    // A failed reserve with no rows yet just evaporates: holds die with
    // the attempt and the intent goes with them — the slot is free now,
    // not after hold expiry.
    if (outcome === 'failed') {
      await db.collection('slotHolds').deleteMany({ orderId }).catch(() => null)
      await db.collection('bookingIntents').deleteMany({ _id: orderId }).catch(() => null)
      return { applied: 0, status: 'failed' }
    }
    // Money captured with no intent and no payment row is an orphan:
    // the slot was cancelled before the gateway settled. Never create
    // a booking; the caller audits it for a refund.
    if (paymentId) {
      const recorded = await db.collection('payments').findOne(
        { razorpayPaymentId: paymentId },
        { projection: { _id: 1 } },
      )
      if (!recorded) {
        throw Object.assign(new Error('orphan'), { code: 'orphan', status: 409 })
      }
    }
    return { applied: 0, status: 'noop' }
  }
  if (outcome === 'captured' && amountPaise !== null) {
    assertCaptureAmount(amountPaise, openDuePaise(open))
  }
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
  const { getIntegrationConfig } = await import('./integrations.js')
  const config = await getIntegrationConfig()
  if (config.payments.provider === 'razorpay') {
    const keyId = config.payments.keyId
    const keySecret = config.payments.keySecret
    if (!keyId || !keySecret) throw new Error('Razorpay keys are not configured.')
    const res = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ amount: amountPaise, currency, receipt: receipt ?? undefined }),
      signal: AbortSignal.timeout(15000),
    })
    const data = await res.json().catch(() => null)
    if (!res.ok || !data?.id) throw new Error('Razorpay order creation failed.')
    return {
      id: data.id,
      amount: data.amount,
      currency: data.currency,
      receipt: data.receipt ?? receipt ?? '',
      status: data.status ?? 'created',
    }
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

/**
 * What the browser may know about checkout: the provider and the PUBLIC
 * key id. The key secret and webhook secret never leave the server.
 * @returns {Promise<{ provider: 'mock' | 'razorpay', keyId: string }>}
 */
export async function getCheckoutConfig() {
  const { getIntegrationConfig } = await import('./integrations.js')
  const config = await getIntegrationConfig()
  if (config.payments.provider !== 'razorpay') return { provider: 'mock', keyId: '' }
  return { provider: 'razorpay', keyId: config.payments.keyId }
}

/**
 * Fetch one Razorpay payment by id and validate the fields callers trust
 * before moving money state. Any transport/provider/validation fault throws
 * a coded 502 so routes can fail closed without guessing payment state.
 * @param {{ paymentId: string, keyId: string, keySecret: string }} input
 * @returns {Promise<{ id: string, orderId: string, amountPaise: number, currency: string, status: string }>}
 */
export async function getRazorpayPayment({ paymentId, keyId, keySecret }) {
  if (!paymentId || !keyId || !keySecret) {
    throw Object.assign(new Error('provider-config'), { code: 'provider-config', status: 502 })
  }
  let res
  try {
    res = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
      headers: {
        Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`,
      },
      signal: AbortSignal.timeout(10000),
      cache: 'no-store',
    })
  } catch {
    throw Object.assign(new Error('provider-unreachable'), { code: 'provider-unreachable', status: 502 })
  }
  if (!res.ok) {
    throw Object.assign(new Error(`provider-http-${res.status}`), {
      code: `provider-http-${res.status}`,
      status: 502,
    })
  }
  const data = await res.json().catch(() => null)
  const p = data && typeof data === 'object' ? /** @type {Record<string, unknown>} */ (data) : null
  if (
    !p ||
    p.id !== paymentId ||
    typeof p.order_id !== 'string' ||
    !p.order_id ||
    !Number.isInteger(p.amount) ||
    Number(p.amount) <= 0 ||
    typeof p.currency !== 'string' ||
    !p.currency ||
    typeof p.status !== 'string' ||
    !p.status
  ) {
    throw Object.assign(new Error('provider-invalid'), { code: 'provider-invalid', status: 502 })
  }
  return {
    id: paymentId,
    orderId: p.order_id,
    amountPaise: Number(p.amount),
    currency: p.currency,
    status: p.status,
  }
}

/**
 * Razorpay Checkout signs `order_id|payment_id` with the API key secret.
 * Compare in constant time and fail closed on missing pieces.
 */
/**
 * Turn an `authorized` Razorpay payment into `captured` via the capture
 * API. Checkout only guarantees bank authorization; if the account has
 * manual capture on (or authorization arrives late), the money sits in
 * `authorized` and must be captured before we can confirm the booking.
 * @param {{ paymentId: string, amountPaise: number, currency: string, keyId: string, keySecret: string }} input
 * @returns {Promise<{ status: string }>}
 */
export async function captureRazorpayPayment({ paymentId, amountPaise, currency, keyId, keySecret }) {
  if (!paymentId || !keyId || !keySecret) {
    throw Object.assign(new Error('provider-config'), { code: 'provider-config', status: 502 })
  }
  if (!Number.isInteger(amountPaise) || amountPaise <= 0 || typeof currency !== 'string' || !currency) {
    throw Object.assign(new Error('provider-invalid'), { code: 'provider-invalid', status: 502 })
  }
  let res
  try {
    res = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/capture`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ amount: amountPaise, currency }),
      signal: AbortSignal.timeout(10000),
      cache: 'no-store',
    })
  } catch {
    throw Object.assign(new Error('provider-unreachable'), { code: 'provider-unreachable', status: 502 })
  }
  const data = await res.json().catch(() => null)
  if (res.ok && data?.status === 'captured') return { status: 'captured' }
  if (!res.ok) {
    throw Object.assign(new Error(`provider-http-${res.status}`), {
      code: `provider-http-${res.status}`,
      status: 502,
    })
  }
  throw Object.assign(new Error('provider-invalid'), { code: 'provider-invalid', status: 502 })
}

export function verifyCheckoutSignature({ orderId, paymentId, signature, secret = null }) {
  if (!secret || !orderId || !paymentId || !signature) return false
  if (typeof signature !== 'string') return false
  const expected = crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex')
  if (expected.length !== signature.length) return false
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature))
}

/**
 * Which player owns an order id. Booking orders carry `userPhone` on the
 * orders row; balance orders have no order row, so follow their created
 * payment rows to the bookings. Unknown or mixed-owner orders return null.
 */
export async function orderOwnerPhone(orderId) {
  if (!orderId) return null
  if (process.env.DATA_PROVIDER !== 'atlas') {
    const { orders } = await import('@/data/mock/booking/orders.js')
    const found = orders.find((o) => o.id === orderId)
    if (found?.userPhone) return found.userPhone
    const { intents } = await import('@/data/mock/booking/intents.js')
    const intent = intents.find((x) => x.orderId === orderId)
    if (intent?.userPhone) return intent.userPhone
    const { payments } = await import('@/data/mock/booking/payments.js')
    const { bookings } = await import('@/data/mock/booking/bookings.js')
    const phones = new Set(
      payments
        .filter((p) => p.orderId === orderId)
        .map((p) => bookings.find((b) => b.id === p.bookingId)?.userPhone)
        .filter(Boolean),
    )
    return phones.size === 1 ? [...phones][0] : null
  }
  const { getDb } = await import('./db.js')
  const db = await getDb()
  const order = await db.collection('orders').findOne({ _id: orderId }, { projection: { userPhone: 1 } })
  if (order?.userPhone) return order.userPhone
  const intent = await db
    .collection('bookingIntents')
    .findOne({ _id: orderId }, { projection: { userPhone: 1 } })
  if (intent?.userPhone) return intent.userPhone
  const pays = await db.collection('payments').find({ orderId }).project({ bookingId: 1 }).toArray()
  const ids = [...new Set(pays.map((p) => p.bookingId).filter((v) => typeof v === 'string' && v))]
  if (ids.length === 0) return null
  const bks = await db
    .collection('bookings')
    .find({ _id: { $in: ids } })
    .project({ userPhone: 1 })
    .toArray()
  if (bks.length !== ids.length) return null
  const phones = new Set(bks.map((b) => b.userPhone).filter(Boolean))
  return phones.size === 1 ? [...phones][0] : null
}

/**
 * Sale terms of a booking order for the post-payment landing. Balance
 * orders have no sale row, so they return null and keep the receipt path.
 * @param {string} orderId
 * @returns {Promise<{ mode: string | null, totalPaise: number | null, advancePaise: number | null } | null>}
 */
export async function orderBookingTerms(orderId) {
  if (!orderId) return null
  if (process.env.DATA_PROVIDER !== 'atlas') {
    const { orders } = await import('@/data/mock/booking/orders.js')
    const found = orders.find((o) => o.id === orderId)
    if (!found) return null
    return {
      mode: found.mode ?? null,
      totalPaise: found.amountPaise ?? null,
      advancePaise: found.paidPaise ?? null,
    }
  }
  const { getDb } = await import('./db.js')
  const db = await getDb()
  const order = await db
    .collection('orders')
    .findOne({ _id: orderId }, { projection: { mode: 1, amountPaise: 1, paidPaise: 1 } })
  if (!order) return null
  return {
    mode: order.mode ?? null,
    totalPaise: order.amountPaise ?? null,
    advancePaise: order.paidPaise ?? null,
  }
}

/**
 * True when an order id is a balance top-up (no sale row, only payment
 * rows pointing at the bookings it settles). Those have no receipt page,
 * so the post-payment landing must go back to Pending.
 * @param {string} orderId
 * @returns {Promise<boolean>}
 */
export async function orderIsBalanceTopUp(orderId) {
  if (!orderId || process.env.DATA_PROVIDER !== 'atlas') return false
  const { getDb } = await import('./db.js')
  const db = await getDb()
  const order = await db.collection('orders').findOne({ _id: orderId }, { projection: { _id: 1 } })
  if (order) return false
  const pay = await db.collection('payments').findOne({ orderId }, { projection: { _id: 1 } })
  return !!pay
}

export function verifyWebhookSignature({ body, signature, secret = null }) {
  if (!secret) return false
  const expected = crypto.createHmac('sha256', secret).update(body).digest('hex')
  if (expected.length !== signature.length) return false
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature))
}

/**
 * Normalize a webhook event into our payment record shape.
 * Only payment.captured / payment.failed move money. order.paid carries
 * an order id, not a payment id, so treating it as a capture would make
 * the orphan guard mistake a duplicate order event for lost money.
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
      type === 'payment.captured'
        ? 'captured'
        : type === 'payment.authorized'
          ? 'authorized'
          : type === 'payment.failed'
            ? 'failed'
            : 'unknown',
    raw: event,
  }
}
