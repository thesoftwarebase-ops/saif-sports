import 'server-only'

/*
 * Orders (server-only). An order IS a sale: one customer, one date, one
 * sport, and every slot they took. Player checkouts and counter sales
 * both write one of these, so an order is the same thing whoever sold
 * it. Bookings stay the operational unit (each slot owns its status,
 * refund, and shut handling) and carry the order id.
 *
 * Nothing here touches money: the order records what was sold, while
 * payments and bookings remain the ledger. The doorway (data/site.js)
 * does the reading and writing.
 */

function id(prefix) {
  const rand = Math.random().toString(36).slice(2, 10)
  const stamp = Date.now().toString(36)
  return `${prefix}-${stamp}-${rand}`
}

// The id an order WILL have. Generated before the sale is written (the
// bookings need it) but the row is only saved once the sale succeeds —
// a refused sale must never leave an order behind.
export function newOrderId(source) {
  return id(source === 'counter' ? 'manual' : 'order')
}

export async function saveOrderRecord(order) {
  const { saveOrder } = await import('@/data/site')
  await saveOrder(order)
  return order
}

/**
 * Create an order record.
 * @param {object} input
 * @param {'app'|'counter'} input.source
 * @param {string} input.userPhone
 * @param {string} input.customerName
 * @param {string} input.sportSlug
 * @param {string} input.date  YYYY-MM-DD
 * @param {'advance'|'full'} input.mode
 * @param {string|null} input.method  cash | gpay | null (app = gateway)
 * @param {Array<{courtId:string,slotStart:string,slotEnd:string,pricePaise:number,advancePaise?:number,advancePercent?:number}>} input.lines
 * @param {number} input.amountPaise  full value of the sale
 * @param {number} input.paidPaise  taken now
 * @param {string} [input.id]  pre-existing id (gateway order id)
 */
export async function createOrderRecord(input) {
  const {
    source,
    userPhone,
    customerName,
    sportSlug,
    date,
    mode,
    method = null,
    lines,
    amountPaise,
    paidPaise,
    id: forcedId = null,
  } = input
  const order = {
    id: forcedId ?? newOrderId(source),
    source,
    userPhone,
    customerName,
    sportSlug,
    date,
    mode,
    method,
    amountPaise,
    paidPaise,
    status: 'created',
    lines: lines.map((l) => ({
      courtId: l.courtId,
      slotStart: l.slotStart,
      slotEnd: l.slotEnd,
      pricePaise: l.pricePaise,
      advancePaise: l.advancePaise ?? Math.floor((l.pricePaise * (l.advancePercent ?? 0)) / 100),
    })),
    createdAt: new Date().toISOString(),
  }
  return saveOrderRecord(order)
}

// The order's state follows its BOOKINGS and its OPEN EXTRA CHARGES,
// money-first: an order whose live slots are all fully paid is paid,
// even if a slot was cancelled out of it — "pending" must mean money is
// still owed, never that a slot was closed. An open extra charge is
// money the player still owes, so it keeps the order pending until it
// is settled or the slot closes. All slots closed = cancelled (or
// refund done).
export function orderStatus(bookings, hasOpenCharges = false) {
  if (bookings.length === 0) return 'created'
  const closed = (s) => s === 'cancelled' || s === 'refund-done'
  if (bookings.every((b) => closed(b.status))) {
    return bookings.every((b) => b.status === 'refund-done') ? 'refund-done' : 'cancelled'
  }
  const live = bookings.filter((b) => !closed(b.status))
  const owes = live.some((b) => Math.max(0, b.amountPaise - b.paidPaise) > 0)
  return owes || hasOpenCharges ? 'pending' : 'paid'
}

// Money of one order: what it was worth, what was taken, what is still
// owed. Charges are added by the caller (they live on bookings).
export function orderTotals(order, bookings) {
  const total = bookings.reduce((n, b) => n + b.amountPaise, 0)
  const paid = bookings.reduce((n, b) => n + b.paidPaise, 0)
  const charges = bookings.reduce((n, b) => n + (b.chargesPaise ?? 0), 0)
  const open = bookings.filter((b) => b.status === 'pending' || b.status === 'paid')
  const balance = open.reduce((n, b) => n + Math.max(0, b.amountPaise - b.paidPaise), 0)
  // Only a LIVE booking owes anything. A cancelled or refunded slot
  // carries nothing — its open charges die with it, so they must not
  // show up as a due on the order.
  const liveCharges = open.reduce((n, b) => n + (b.chargesPaise ?? 0), 0)
  return {
    total: total || order.amountPaise,
    paid,
    charges: liveCharges,
    balance,
    due: balance + liveCharges,
  }
}
