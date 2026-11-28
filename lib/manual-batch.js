/*
 * Manual counter-booking batch core (pure — no data doorways inside).
 * One cart confirm must mint exactly one order: these helpers build the
 * booking + payment docs for a whole batch with ONE shared orderId, spot
 * a taken slot before anything is written, and serialize concurrent
 * confirms of the same slots so a double-tap can never mint two orders.
 * The API route feeds them from mock memory or Atlas; the unit test
 * drives them directly.
 */

export function slotKey(date, courtId, slotStart) {
  return `${date}|${courtId}|${slotStart}`
}

// What the cart IS, not just its key. A retried submit (same key) must
// match this fingerprint to be answered with the stored order; the same
// key with a different cart is refused, never answered with the old
// sale. Order of picks does not matter. Extras are part of the cart:
// changing a label, amount or settlement mode is a different sale.
/**
 * @param {{
 *   sport: string,
 *   date: string,
 *   phone: string,
 *   name: string,
 *   method: string,
 *   slots: Array<{ courtId: string, slotStart: string }>,
 *   extras?: Array<{ label: string, amountPaise: number, paymentMode: string }>,
 * }} input
 */
export function cartFingerprint({ sport, date, phone, name, method, slots, extras = [] }) {
  const parts = [...slots].map((s) => `${s.courtId}|${s.slotStart}`).sort()
  const extraParts = [...extras]
    .map((x) => `x:${x.label}|${x.amountPaise}|${x.paymentMode}`)
    .sort()
  return [sport, date, phone, name, method, ...parts, ...extraParts].join('~')
}

// In-process claim set: the mock store has no unique index, and even on
// Atlas there is a quote→write gap, so overlapping confirms of the same
// slots serialize here. claim returns true when every key is now held by
// the caller, false when any key is already held (caller must answer
// 409 taken without writing anything).
export function createSlotLocks() {
  const held = new Set()
  return {
    claim(keys) {
      for (const k of keys) {
        if (held.has(k)) return false
      }
      for (const k of keys) held.add(k)
      return true
    },
    release(keys) {
      for (const k of keys) held.delete(k)
    },
  }
}

// A slot is live when a pending or paid booking already sits on it.
// Cancelled / refund-done rows are history and never block.
export function findClash(existingBookings, date, lines) {
  for (const l of lines) {
    const clash = existingBookings.some(
      (x) => x.courtId === l.courtId && x.date === date && x.slotStart === l.slotStart && (x.status === 'pending' || x.status === 'paid'),
    )
    if (clash) return l
  }
  return null
}

// Every doc of the batch carries the SAME orderId: N slots in, one order
// out. Full payment only — paid equals price on every booking.
export function buildManualDocs({ orderId, stamp, nowIso, phone, name, sport, date, method, lines, advanceFor }) {
  const bookings = []
  const payments = []
  lines.forEach((l, i) => {
    const bid = `bk-manual-${stamp}-${i}`
    payments.push({
      id: `pay-manual-${stamp}-${i}`,
      bookingId: bid,
      orderId,
      amountPaise: l.pricePaise,
      currency: 'INR',
      status: 'captured',
      method,
      createdAt: nowIso,
    })
    bookings.push({
      id: bid,
      userPhone: phone,
      customerName: name,
      sportSlug: sport,
      date,
      courtId: l.courtId,
      slotStart: l.slotStart,
      slotEnd: l.slotEnd,
      status: 'paid',
      amountPaise: l.pricePaise,
      advancePaise: advanceFor(l.pricePaise, l.advancePercent),
      paidPaise: l.pricePaise,
      paymentMode: 'full',
      // Same shape as player bookings born in capture: the order id
      // lives on the booking row itself, not just on its payments.
      orderId,
      createdAt: nowIso,
    })
  })
  return { bookings, payments }
}

export function isDup(err) {
  const e = err
  return e?.code === 11000 || /duplicate key/i.test(String(e?.message ?? ''))
}
