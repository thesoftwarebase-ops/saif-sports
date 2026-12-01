/**
 * Player ledger filters (client-safe). One player's booking history and
 * payment list can grow long, so the detail room filters and pages them in
 * the browser. Money stays in paise; no floats.
 */

export function isManualBooking(booking) {
  const id = String(booking?.id ?? '')
  const orderId = String(booking?.orderId ?? '')
  return id.startsWith('bk-manual-') || orderId.startsWith('manual-')
}

export function bookingSource(booking) {
  return isManualBooking(booking) ? 'manual' : 'online'
}

export function bookingDuePaise(booking) {
  const status = String(booking?.status ?? '')
  if (status === 'cancelled' || status === 'refund-done') return 0
  return Math.max(0, Number(booking?.amountPaise ?? 0) - Number(booking?.paidPaise ?? 0))
}

export function filterPlayerBookings(
  bookings,
  { status = 'all', source = 'all', sport = 'all', query = '', from = '', to = '' } = {},
) {
  const needle = String(query ?? '').trim().toLowerCase()
  return (bookings ?? []).filter((booking) => {
    if (status === 'due') {
      if (bookingDuePaise(booking) <= 0) return false
    } else if (status !== 'all' && booking?.status !== status) {
      return false
    }
    if (source !== 'all' && bookingSource(booking) !== source) return false
    if (sport !== 'all' && booking?.sportSlug !== sport) return false
    const date = String(booking?.date ?? '')
    if (from && date < from) return false
    if (to && date > to) return false
    if (needle) {
      const haystack = [
        booking?.id,
        booking?.orderId,
        booking?.courtId,
        booking?.sportSlug,
        booking?.status,
        booking?.customerName,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(needle)) return false
    }
    return true
  })
}

export function filterPlayerPayments(payments, { status = 'all', query = '' } = {}) {
  const needle = String(query ?? '').trim().toLowerCase()
  return (payments ?? []).filter((payment) => {
    if (status !== 'all' && payment?.status !== status) return false
    if (!needle) return true
    const haystack = [
      payment?.id,
      payment?.bookingId,
      payment?.orderId,
      payment?.razorpayPaymentId,
      payment?.method,
      payment?.status,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
    return haystack.includes(needle)
  })
}

export function pageCount(total, pageSize) {
  const size = Math.max(1, Number(pageSize) || 1)
  return Math.max(1, Math.ceil(Math.max(0, Number(total) || 0) / size))
}

export function paginate(items, page, pageSize) {
  const rows = items ?? []
  const size = Math.max(1, Number(pageSize) || 1)
  const pages = pageCount(rows.length, size)
  const current = Math.min(Math.max(Number(page) || 1, 1), pages)
  const start = rows.length === 0 ? 0 : (current - 1) * size + 1
  const end = Math.min(current * size, rows.length)
  return {
    items: rows.slice((current - 1) * size, current * size),
    page: current,
    pages,
    total: rows.length,
    pageSize: size,
    start,
    end,
  }
}
