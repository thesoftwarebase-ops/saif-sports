import 'server-only'

/*
 * Staff order list (server-only). One entry per ORDER — a sale — with
 * every slot inside it.
 *
 * The list is built from the BOOKINGS and their PAYMENTS, not from the
 * order rows: a sale always has bookings and payments, while the order
 * row only exists for sales made after orders became a stored record.
 * That way every sale ever made shows up exactly once, and the order
 * row (when there is one) adds the customer, the hand paid by, and
 * whether it was a counter sale.
 */

const ALL_STATUSES = ['pending', 'paid', 'cancelled', 'refund-done']

/**
 * @returns {Promise<{
 *   items: StaffOrderRow[],
 *   activeCount: number,
 *   completedCount: number,
 *   statusCounts: { all: number, active: number, paid: number, pending: number, cancelled: number, refundDone: number, completed: number },
 *   truncated: boolean,
 * }>}
 */
export async function listOrdersForStaff({ date, term: rawTerm }) {
  const { getBookingsPage, searchBookings, getPaymentsByBookings, getExtraChargesByBooking, getRefundsByBooking, getOrdersByIds, getSports, getUsersByPhones, getAvatars } =
    await import('@/data/site')
  const { orderStatus, orderTotals } = await import('@/lib/orders.js')

  // The list is always built from BOOKINGS — a sale always has slots,
  // while the order row only exists for sales made after orders became
  // a stored record. A search therefore searches the bookings, exactly
  // like the day view: old and new sales both answer. The term can be a
  // name or any run of digits from the phone.
  const term = typeof rawTerm === 'string' ? rawTerm.trim() : ''
  const PAGE = 1000
  const MAX_PAGES = 10
  const all = []
  let truncated = false
  for (let p = 1; p <= MAX_PAGES; p += 1) {
    const chunk = term
      ? await searchBookings(term, { page: p, limit: PAGE })
      : await getBookingsPage({ statuses: [...ALL_STATUSES], date: date ?? null, phone: null, page: p, limit: PAGE })
    all.push(...chunk.items)
    if (chunk.items.length < PAGE) break
    if (p === MAX_PAGES) truncated = true
  }
  const bookings = all
  if (bookings.length === 0) {
    return {
      items: [],
      activeCount: 0,
      completedCount: 0,
      statusCounts: { all: 0, active: 0, paid: 0, pending: 0, cancelled: 0, refundDone: 0, completed: 0 },
      truncated: false,
    }
  }

  const payments = await getPaymentsByBookings(bookings.map((b) => b.id))
  const orderOfBooking = new Map()
  for (const p of payments) {
    if (p.orderId && !orderOfBooking.has(p.bookingId)) orderOfBooking.set(p.bookingId, p.orderId)
  }
  const orderIds = [...new Set([...orderOfBooking.values()])]
  const orderRows = await getOrdersByIds(orderIds)
  const orderById = new Map(orderRows.map((o) => [o.id, o]))
  const chargesByBooking = await Promise.all(bookings.map((b) => getExtraChargesByBooking(b.id)))
  const refundsByBooking = await Promise.all(bookings.map((b) => getRefundsByBooking(b.id)))
  const sports = await getSports()
  const sportNames = new Map(sports.map((s) => [s.slug, s.name]))
  // The player's own picture (their logo) rides on the order card.
  const usersByPhone = await getUsersByPhones(bookings.map((b) => b.userPhone))
  const avatars = await getAvatars()
  const avatarPath = new Map(avatars.map((a) => [a.id, a.path]))

  // One group per order. A booking with no payment yet has no order: it
  // stands alone so it never disappears from the list.
  const groups = new Map()
  bookings.forEach((b, i) => {
    // A slot charge lives with its slot; an order charge lives with the
    // order (it is counted while any slot of the order is live).
    const open = chargesByBooking[i].filter((c) => c.status === 'pending' && c.paymentMode === 'pending')
    const slotCharges = open.filter((c) => !c.orderId)
    const orderCharges = open.filter((c) => c.orderId)
    const orderId = orderOfBooking.get(b.id) ?? null
    const key = orderId ?? `__none__${b.id}`
    if (!groups.has(key)) {
      groups.set(key, { orderId, bookings: [], orderCharges: 0, chargeLines: [], refunds: [] })
    }
    const group = groups.get(key)
    group.orderCharges += orderCharges.reduce((n, c) => n + c.amountPaise, 0)
    for (const c of chargesByBooking[i]) {
      group.chargeLines.push({
        id: c.id,
        label: c.label,
        amountPaise: c.amountPaise,
        status: c.status,
        paymentMode: c.paymentMode,
        onOrder: !!c.orderId,
        // A pending charge only asks for money while its own slot is
        // live. On a cancelled/refunded slot it is a closed record.
        slotLive: b.status === 'pending' || b.status === 'paid',
      })
    }
    for (const r of refundsByBooking[i]) {
      group.refunds.push({
        amountPaise: r.amountPaise,
        method: r.method,
        note: r.note ?? '',
        recordedBy: r.recordedBy ?? '',
        createdAt: r.createdAt,
      })
    }
    group.bookings.push({
      id: b.id,
      date: b.date,
      slotStart: b.slotStart,
      slotEnd: b.slotEnd,
      courtId: b.courtId,
      sportSlug: b.sportSlug,
      status: b.status,
      amountPaise: b.amountPaise,
      paidPaise: b.paidPaise,
      chargesPaise: slotCharges.reduce((n, c) => n + c.amountPaise, 0),
      userPhone: b.userPhone,
      customerName: b.customerName,
      orderId,
    })
  })

  const items = []
  for (const [, group] of groups) {
    const rows = group.bookings
    const orderRow = group.orderId ? orderById.get(group.orderId) : null
    const first = rows[0]
    const totals = orderTotals(orderRow ?? { amountPaise: 0 }, rows)
    // An order charge stays owed while the order has a live slot.
    const orderLive = rows.some((r) => r.status === 'pending' || r.status === 'paid')
    const orderCharges = orderLive ? group.orderCharges : 0
    const who = usersByPhone.get(first.userPhone)
    const avatarId = who?.avatarId ?? null
    items.push({
      id: group.orderId ?? first.id,
      source: orderRow?.source ?? 'app',
      customerName: orderRow?.customerName ?? first.customerName,
      userPhone: orderRow?.userPhone ?? first.userPhone,
      playerName: who?.username || orderRow?.customerName || first.customerName,
      avatar: (avatarId && avatarPath.get(avatarId)) || null,
      sportSlug: first.sportSlug,
      sportName: sportNames.get(first.sportSlug) ?? first.sportSlug,
      date: first.date,
      mode: orderRow?.mode ?? 'full',
      method: orderRow?.method ?? null,
      createdAt: orderRow?.createdAt ?? '',
      status: orderStatus(rows),
      slots: rows.length,
      liveSlots: rows.filter((r) => r.status === 'pending' || r.status === 'paid').length,
      slotTimes: rows.map((r) => `${r.slotStart}–${r.slotEnd}`),
      total: totals.total,
      paid: totals.paid,
      due: totals.due + orderCharges,
      balance: totals.balance,
      charges: totals.charges + orderCharges,
      chargeLines: group.chargeLines,
      refunds: group.refunds,
      refundTotal: group.refunds.reduce((n, r) => n + r.amountPaise, 0),
    })
  }

  items.sort((a, b) => (a.date === b.date ? (a.createdAt < b.createdAt ? 1 : -1) : a.date < b.date ? 1 : -1))
  const isLive = (o) => o.status === 'paid' || o.status === 'pending'
  const activeCount = items.filter(isLive).length
  const completedCount = items.length - activeCount
  // One count per category the counter filters by. These are totals for
  // the current day/search, not for the selected category, so every chip
  // keeps an honest number while the list is narrowed.
  const statusCounts = {
    all: items.length,
    active: activeCount,
    paid: items.filter((o) => o.status === 'paid').length,
    pending: items.filter((o) => o.status === 'pending').length,
    cancelled: items.filter((o) => o.status === 'cancelled').length,
    refundDone: items.filter((o) => o.status === 'refund-done').length,
    completed: completedCount,
  }
  return {
    items,
    activeCount,
    completedCount,
    statusCounts,
    truncated,
  }
}
