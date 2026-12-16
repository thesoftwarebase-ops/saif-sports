/*
 * Money order groups (pure — no UI, no data doorways). One cart confirm
 * mints one order but writes one payment row per slot, so a four-slot
 * counter sale reads as four Money-in entries. Group an order's plain
 * payments into one entry: same order id, no charge attached. Charge
 * settlements stay solo (one names its own charge), as do rows with no
 * order id. The Money table renders one header per multi-payment order
 * with every money figure summed (Total − Paid = Due still holds) and
 * the full payments one expand away. CSV, PDF, and gap forensics keep
 * the raw per-payment rows untouched.
 */

/**
 * Group an order's plain rows into one entry per order id.
 * The row shape stays generic — bookings and money lines both work —
 * so every consumer keeps its own row type.
 * @template T
 * @param {T[]} lines
 * @returns {Array<{ kind: 'row', line: T } | { kind: 'group', orderId: string, members: T[] }>}
 */
export function groupInItems(lines) {
  const items = []
  const byOrder = new Map()
  for (const l of lines) {
    if (l.chargeLabel || !l.orderId) {
      items.push({ kind: 'row', line: l })
      continue
    }
    let members = byOrder.get(l.orderId)
    if (!members) {
      members = []
      byOrder.set(l.orderId, members)
      items.push({ kind: 'group', orderId: l.orderId, members })
    }
    members.push(l)
  }
  return items
}

// One value when every member agrees, else null (the cell shows a dash
// and the expanded rows name each hand).
export function unanimous(vals) {
  const seen = [...new Set(vals.filter((v) => v !== null && v !== undefined))]
  return seen.length === 1 ? seen[0] : null
}

// Which synthesized header belongs to which order (and how many
// payments sit behind it). The table checks this to draw the expander
// and to link the Manage cell at the order receipt instead of one of
// the booking rooms.
export const headerMeta = new WeakMap()

// One entry for a whole order: every money figure summed so Total −
// Paid = Due still holds on the header, slots and notes joined so no
// detail is swallowed. Single-member groups never reach here — they
// render as plain rows.
export function synthHeader(orderId, members) {
  const sum = (f) => members.reduce((n, l) => n + f(l), 0)
  // Booking-level figures are the same on every payment row of one booking,
  // so summing them over members would multiply a booking that paid twice
  // under the same order. Take one row per booking for those fields; the
  // payment amount itself still sums over every member.
  const bookingReps = new Map()
  const refundReps = new Map()
  for (const l of members) {
    if (!bookingReps.has(l.bookingId)) bookingReps.set(l.bookingId, l)
    const prev = refundReps.get(l.bookingId)
    if (!prev || ((prev.refundAmount ?? 0) === 0 && (l.refundAmount ?? 0) > 0)) {
      refundReps.set(l.bookingId, l)
    }
  }
  const reps = [...bookingReps.values()]
  const refundsOf = [...refundReps.values()]
  const sumBy = (rows, f) => rows.reduce((n, l) => n + f(l), 0)
  const first = members[0]
  const distinct = (f) => [...new Set(members.map(f).filter((s) => s.length > 0))]
  const distinctOf = (rows, f) => [...new Set(rows.map(f).filter((s) => s.length > 0))]
  const stamps = members
    .map((l) => l.createdAt)
    .filter((s) => s.length > 0)
    .sort()
  const header = {
    section: 'in',
    method: unanimous(members.map((l) => l.method)),
    player: first.player,
    phone: first.phone,
    bookingId: first.bookingId,
    avatar: first.avatar,
    status: unanimous(members.map((l) => l.status)),
    slot: members.map((l) => l.slot).join(' | '),
    orderId,
    amount: sum((l) => l.amount),
    total: sumBy(reps, (l) => l.total),
    paid: sumBy(reps, (l) => l.paid),
    balance: sumBy(reps, (l) => l.balance),
    openExtras: sumBy(reps, (l) => l.openExtras),
    totalDue: sumBy(reps, (l) => l.totalDue),
    firstHand: unanimous(members.map((l) => l.firstHand)),
    note: distinct((l) => l.note).join(' | '),
    tag: '',
    chargeLabel: '',
    extrasList: [],
    recordedBy: '',
    createdAt: stamps[0] ?? '',
    refundAmount: sumBy(refundsOf, (l) => l.refundAmount ?? 0),
    refundMethod: unanimous(refundsOf.map((l) => l.refundMethod)),
    refundNote: distinctOf(refundsOf, (l) => l.refundNote ?? '').join(' | '),
    refundRecordedBy: distinctOf(refundsOf, (l) => l.refundRecordedBy ?? '').join(' | '),
  }
  headerMeta.set(header, { orderId, count: members.length, members })
  return header
}
