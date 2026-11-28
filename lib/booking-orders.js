/*
 * Booking → order lookup (pure). Payments own the orderId; booking rows
 * don't carry it. One batched payments read plus this map attaches each
 * row's order for the console list (one entry per order) and the rooms
 * (reference). First payment wins — a booking's payments share one
 * order by construction (single POST mints a single orderId).
 */
export function orderIdByBooking(bookingIds, payments) {
  const map = new Map()
  for (const id of bookingIds) map.set(id, null)
  for (const p of payments ?? []) {
    if (p && p.bookingId && map.has(p.bookingId) && map.get(p.bookingId) === null && p.orderId) {
      map.set(p.bookingId, p.orderId)
    }
  }
  return map
}

// What may still be paid. A whole-order pay tap must collect the LIVE
// slots only: a cancelled or refunded slot is history and must not block
// the open ones (a counter sale can have a cancelled slot and a pending
// bat charge on another). A single-booking tap on a closed slot is
// refused. Returns the targets to collect and an error code, if any.
export function payableTargets(targets, { wholeOrder = false } = {}) {
  const live = (t) => t.status === 'pending' || t.status === 'paid'
  const open = targets.filter(live)
  if (wholeOrder) {
    if (open.length === 0) return { targets: [], error: 'invalid' }
    return { targets: open, error: null }
  }
  if (open.length !== targets.length) return { targets: [], error: 'invalid' }
  return { targets: open, error: null }
}
