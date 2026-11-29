/*
 * Player order view (pure). The player sees ONE card per sale, so the
 * same order-level math the staff list uses is reused here:
 *
 *   payable = live, non-shut slot balances
 *           + open charges on live, non-shut slots
 *   shutDue = money sitting on shut slots (refund-to-follow, not payable)
 *   paidExtras = settled extra charges (separate from slot `paid`)
 *
 * Nothing here changes a record; it only classifies what the player sees.
 */

export function playerTotals({ slotDetails, chargeLines, dueAll }) {
  const live = (s) => s.status === 'pending' || s.status === 'paid'
  const nonShutLive = slotDetails.filter((s) => live(s) && !s.shut)
  const slotPayable = nonShutLive.reduce((n, s) => n + Math.max(0, s.amountPaise - s.paidPaise), 0)
  const chargePayable = chargeLines
    .filter((c) => c.status === 'pending')
    .filter((c) => (c.onOrder ? nonShutLive.length > 0 : nonShutLive.some((s) => s.id === c.bookingId)))
    .reduce((n, c) => n + c.amountPaise, 0)
  const payableDue = slotPayable + chargePayable
  return {
    payableDue,
    shutDue: Math.max(0, dueAll - payableDue),
    paidExtras: chargeLines.filter((c) => c.status === 'paid').reduce((n, c) => n + c.amountPaise, 0),
  }
}

// Buckets for the player page. Owed first, then shut (refund pending),
// then fully paid upcoming, then history. Order counts, never slot counts.
export function playerOrderView(items, todayIso) {
  const owed = []
  const shut = []
  const paidUpcoming = []
  const history = []
  for (const o of items) {
    const payable = o.payableDue ?? Math.max(0, o.due ?? 0)
    const shutDue = o.shutDue ?? 0
    const hasShutLive = o.hasShutLive ?? shutDue > 0
    if (payable > 0) owed.push(o)
    else if (hasShutLive || shutDue > 0) shut.push(o)
    else if ((o.liveSlots ?? 0) > 0 && o.date >= todayIso) paidUpcoming.push(o)
    else history.push(o)
  }
  const asc = (a, b) => (a.date === b.date ? (a.id < b.id ? -1 : 1) : a.date < b.date ? -1 : 1)
  const desc = (a, b) => (a.date === b.date ? (a.id < b.id ? 1 : -1) : a.date < b.date ? 1 : -1)
  owed.sort(asc)
  shut.sort(asc)
  paidUpcoming.sort(asc)
  history.sort(desc)
  return {
    owed,
    shut,
    paidUpcoming,
    history,
    owedTotal: owed.reduce((n, o) => n + (o.payableDue ?? Math.max(0, o.due ?? 0)), 0),
    owedCount: owed.length,
  }
}
