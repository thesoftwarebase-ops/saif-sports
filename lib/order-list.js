import 'server-only'
import { closureForBlock } from '@/lib/closures'
import { playerTotals } from './player-orders.js'
import { venueToday } from './venue-time.js'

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
 * Every order that still owes money, across every date, oldest date first.
 * Used by the staff "All pending" tab, which ignores the selected calendar
 * day and answers the whole history instead.
 * @template {{ id: string, status: string, date: string, createdAt: string }} T
 * @param {T[]} items
 * @returns {T[]}
 */
export function pendingOrdersAcrossDates(items) {
  return items
    .filter((o) => o.status === 'pending')
    .sort((a, b) => {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1
      if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? -1 : 1
      if (a.id === b.id) return 0
      return a.id < b.id ? -1 : 1
    })
}

/**
 * Split rows that belong to a booking back into one list per booking,
 * keeping the booking order of the list itself.
 * @template {{ bookingId: string }} T
 * @param {Array<{ id: string }>} bookings
 * @param {T[]} rows
 * @returns {T[][]}
 */
function groupByBooking(bookings, rows) {
  const byId = new Map()
  for (const r of rows) {
    const list = byId.get(r.bookingId)
    if (list) list.push(r)
    else byId.set(r.bookingId, [r])
  }
  return bookings.map((b) => byId.get(b.id) ?? [])
}

/**
 * Exact-match variants for one stored phone number. Older rows may hold the
 * bare 10 digits (or 91/0 prefixes), so match only those concrete shapes —
 * never a substring regex — and let Mongo use the userPhone index.
 * @param {string} raw
 * @returns {string[]}
 */
function exactPhoneVariants(raw) {
  const text = String(raw ?? '').trim()
  const digits = text.replace(/\D/g, '')
  if (digits.length < 10) return []
  const last10 = digits.slice(-10)
  return [...new Set([text, digits, last10, `+91${last10}`, `91${last10}`, `0${last10}`])].filter(Boolean)
}

function emptyOrderList() {
  return {
    items: [],
    ongoingCount: 0,
    completedCount: 0,
    statusCounts: { all: 0, ongoing: 0, paid: 0, pending: 0, cancelled: 0, refundDone: 0, completed: 0 },
    truncated: false,
  }
}

/**
 * @param {{ date?: string|null, term?: string|null, phone?: string|null, player?: boolean, from?: string|null, to?: string|null }} [options]
 * @returns {Promise<{
 *   items: StaffOrderRow[],
 *   ongoingCount: number,
 *   completedCount: number,
 *   statusCounts: { all: number, ongoing: number, paid: number, pending: number, cancelled: number, refundDone: number, completed: number },
 *   truncated: boolean,
 * }>}
 */
export async function listOrdersForStaff({ date = null, term: rawTerm, phone: rawPhone = null, player = false, from = null, to = null }) {
  const { getBookingsPage, searchBookings, getPaymentsByBookings, getExtraChargesByBookings, getRefundsByBookings, getOrdersByIds, getSports, getCourts, getClosures, getUsersByPhones, getAvatars } =
    await import('@/data/site')
  const { orderStatus, orderTotals } = await import('@/lib/orders.js')
  // The venue clock decides what is still to come - never the server's
  // timezone and never the reader's device.
  const today = venueToday()

  // The list is always built from BOOKINGS — a sale always has slots,
  // while the order row only exists for sales made after orders became
  // a stored record. A search therefore searches the bookings, exactly
  // like the day view: old and new sales both answer. The term can be a
  // name or any run of digits from the phone. A known full phone (player
  // view) uses the exact indexed shapes instead of a regex scan.
  const term = typeof rawTerm === 'string' ? rawTerm.trim() : ''
  const phoneText = rawPhone == null ? '' : String(rawPhone).trim()
  const phoneVariants = phoneText ? exactPhoneVariants(phoneText) : []
  // A phone filter with no matchable shape (short/malformed stored number)
  // must never widen into the unfiltered staff list — a player page would
  // otherwise expose every player's orders.
  if (phoneText && phoneVariants.length === 0) return emptyOrderList()
  const PAGE = 1000
  const MAX_PAGES = 10
  const all = []
  let truncated = false
  for (let p = 1; p <= MAX_PAGES; p += 1) {
    const chunk = phoneVariants.length > 0
      ? await getBookingsPage({
          statuses: [...ALL_STATUSES],
          date: date ?? null,
          from,
          to,
          phones: phoneVariants,
          page: p,
          limit: PAGE,
        })
      : term
        ? await searchBookings(term, { page: p, limit: PAGE })
        : await getBookingsPage({
            statuses: [...ALL_STATUSES],
            date: date ?? null,
            from,
            to,
            phone: null,
            page: p,
            limit: PAGE,
          })
    all.push(...chunk.items)
    if (chunk.items.length < PAGE) break
    if (p === MAX_PAGES) truncated = true
  }
  const bookings = all
  if (bookings.length === 0) return emptyOrderList()

  const bookingIds = bookings.map((b) => b.id)
  // Everything that only depends on the booking ids loads in one wave.
  const [payments, chargeRows, refundRows, sports, usersByPhone, avatars, closures] = await Promise.all([
    getPaymentsByBookings(bookingIds),
    getExtraChargesByBookings(bookingIds),
    getRefundsByBookings(bookingIds),
    getSports(),
    getUsersByPhones(bookings.map((b) => b.userPhone)),
    getAvatars(),
    player ? getClosures() : Promise.resolve(null),
  ])
  const orderOfBooking = new Map()
  for (const p of payments) {
    if (p.orderId && !orderOfBooking.has(p.bookingId)) orderOfBooking.set(p.bookingId, p.orderId)
  }
  const orderIds = [
    ...new Set([
      ...orderOfBooking.values(),
      ...bookings
        .map((b) => (typeof b.orderId === 'string' && b.orderId ? b.orderId : null))
        .filter((id) => id !== null),
    ]),
  ]
  const [orderRows, courtsBySport] = await Promise.all([
    getOrdersByIds(orderIds),
    player ? Promise.all(sports.map((s) => getCourts(s.slug))) : Promise.resolve(null),
  ])
  const orderById = new Map(orderRows.map((o) => [o.id, o]))
  // One read for every charge and refund - not one read per booking. The
  // staff lists ask for a whole week (or the whole history) at once, and a
  // read per booking turns that into hundreds of queries.
  const chargesByBooking = groupByBooking(bookings, chargeRows)
  const refundsByBooking = groupByBooking(bookings, refundRows)
  const sportNames = new Map(sports.map((s) => [s.slug, s.name]))
  // Player view needs the court names, the shut flags, and the payable
  // figure that excludes shut slots. Staff callers skip these extra reads.
  const courtName = new Map()
  const courtSport = new Map()
  const closuresByDate = new Map()
  if (player) {
    sports.forEach((s, i) => {
      for (const c of courtsBySport[i] ?? []) {
        courtName.set(c.id, c.name)
        courtSport.set(c.id, c.sportId ?? s.slug)
      }
    })
    for (const c of closures ?? []) {
      const list = closuresByDate.get(c.date) ?? []
      list.push(c)
      closuresByDate.set(c.date, list)
    }
  }
  // The player's own picture (their logo) rides on the order card.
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
    // The booking's own orderId is the sale. A balance/top-up payment
    // carries a DIFFERENT gateway order id; following the payment instead
    // would split one sale into one card per slot. Only legacy bookings
    // with no stored orderId fall back to their payment's order id.
    const orderId =
      (typeof b.orderId === 'string' && b.orderId ? b.orderId : null) ??
      orderOfBooking.get(b.id) ??
      null
    const key = orderId ?? `__none__${b.id}`
    if (!groups.has(key)) {
      groups.set(key, { orderId, bookings: [], orderCharges: 0, chargeLines: [], refunds: [] })
    }
    const group = groups.get(key)
    group.orderCharges += orderCharges.reduce((n, c) => n + c.amountPaise, 0)
    for (const c of chargesByBooking[i]) {
      group.chargeLines.push({
        id: c.id,
        bookingId: b.id,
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
      cancelReason: b.cancelReason ?? null,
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
    // Every extra charge the player still owes: on the order itself or on
    // one of its live slots. A charge on a closed slot is dead.
    const openChargeDue = group.chargeLines
      .filter((c) => c.status === 'pending' && (c.onOrder ? orderLive : c.slotLive))
      .reduce((n, c) => n + c.amountPaise, 0)
    const who = usersByPhone.get(first.userPhone)
    const avatarId = who?.avatarId ?? null
    const slotDetails = player
      ? rows.map((r) => {
          const shut =
            closureForBlock(closuresByDate.get(r.date) ?? [], {
              sportId: courtSport.get(r.courtId) ?? r.sportSlug,
              courtId: r.courtId,
              start: r.slotStart,
            }) !== null
          return { ...r, courtName: courtName.get(r.courtId) ?? '', shut }
        })
      : null
    let payableDue = 0
    let shutDue = 0
    let paidExtras = 0
    let totalCollected = totals.paid
    let hasShutLive = false
    if (slotDetails) {
      const t = playerTotals({
        slotDetails,
        chargeLines: group.chargeLines,
        dueAll: totals.due + orderCharges,
      })
      payableDue = t.payableDue
      shutDue = t.shutDue
      paidExtras = t.paidExtras
      totalCollected = totals.paid + t.paidExtras
      hasShutLive = slotDetails.some((s) => s.shut && (s.status === 'pending' || s.status === 'paid'))
    }
    items.push({
      id: group.orderId ?? first.id,
      orderId: group.orderId,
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
      status: orderStatus(rows, openChargeDue > 0),
      // ONGOING is the time truth: the order still has a slot to play -
      // today or later. A money truth alone would keep every settled
      // booking of every past week "live" for ever, which is why the
      // console's Active tab used to swallow the whole history.
      ongoing: rows.some((r) => (r.status === 'pending' || r.status === 'paid') && r.date >= today),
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
      ...(slotDetails ? { slotDetails, payableDue, shutDue, paidExtras, totalCollected, hasShutLive } : {}),
    })
  }

  items.sort((a, b) => (a.date === b.date ? (a.createdAt < b.createdAt ? 1 : -1) : a.date < b.date ? 1 : -1))
  const ongoingCount = items.filter((o) => o.ongoing).length
  const completedCount = items.length - ongoingCount
  // One count per category the counter filters by. These are totals for
  // the current day/search, not for the selected category, so every chip
  // keeps an honest number while the list is narrowed. The categories
  // overlap on purpose: an order that is still to come AND settled is
  // both "Ongoing" and "Paid".
  const statusCounts = {
    all: items.length,
    ongoing: ongoingCount,
    paid: items.filter((o) => o.status === 'paid').length,
    pending: items.filter((o) => o.status === 'pending').length,
    cancelled: items.filter((o) => o.status === 'cancelled').length,
    refundDone: items.filter((o) => o.status === 'refund-done').length,
    completed: completedCount,
  }
  return {
    items,
    ongoingCount,
    completedCount,
    statusCounts,
    truncated,
  }
}
