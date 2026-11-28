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
