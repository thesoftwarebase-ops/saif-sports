/*
 * Money tally, shared. tallyDay reduces one day's bookings + payments +
 * charges + refunds (+ the day's shutdowns) to the headline figures;
 * buildLines turns the same rows into per-line table rows with order ids.
 * Both are pure — the API route and the Money page feed them from the
 * data doorways. getDayMoney wires one date end to end.
 */

import { closureForBlock } from './closures.js'

export function modeOf(method) {
  const m = typeof method === 'string' ? method.toLowerCase() : ''
  if (m === 'cash') return 'cash'
  if (m === 'gpay') return 'gpay'
  return 'online'
}

function coveredBy(closures, courtSport, b) {
  return (
    closureForBlock(
      closures.filter((c) => c.date === b.date),
      { sportId: courtSport.get(b.courtId) ?? b.sportSlug, courtId: b.courtId, start: b.slotStart },
    ) !== null
  )
}

// Which orders still have a live booking, and which open extra charges are
// live with them. An extra charge raised on a WHOLE order lives with that
// order: it stays owed while any slot of the order is live, and dies with
// the order when the last slot closes. Shared by tallyDay and the table
// row builder so the Still owed tab and the day's owed figure can never
// disagree.
function liveChargeContext(bookings, payments) {
  const byId = new Map(bookings.map((b) => [b.id, b]))
  const orderOfBooking = new Map()
  for (const p of payments) {
    if (p.orderId && !orderOfBooking.has(p.bookingId)) orderOfBooking.set(p.bookingId, p.orderId)
  }
  const liveOrders = new Set()
  for (const b of bookings) {
    if (b.status !== 'pending' && b.status !== 'paid') continue
    const o =
      (typeof b.orderId === 'string' && b.orderId ? b.orderId : null) ??
      orderOfBooking.get(b.id)
    if (o) liveOrders.add(o)
  }
  const isLive = (c) => {
    if (c.orderId) return liveOrders.has(c.orderId)
    const b = byId.get(c.bookingId)
    return !!b && (b.status === 'pending' || b.status === 'paid')
  }
  return { byId, isLive }
}

// The compact headline numbers the month calendar cards carry. Additive
// only: the full tally stays the source of truth for the day itself.
export function daySummary(t) {
  return {
    bookings: t.bookings,
    inTotal: t.inTotal,
    inOnline: t.inOnline,
    inCash: t.inCash,
    inGpay: t.inGpay,
    outTotal: t.outTotal,
    expected: t.expected,
    owed: t.owed,
    owedShut: t.owedShut,
    refundsOwed: t.refundsOwed,
    refundsOwedCount: t.refundsOwedCount,
    failedTotal: t.failedTotal,
    failedCount: t.failedCount,
    gap: t.gap,
  }
}

export function tallyDay(bookings, payments, charges, refunds, closures, courtSport) {
  const t = {
    inOnline: 0,
    inCash: 0,
    inGpay: 0,
    inTotal: 0,
    inOpen: 0,
    inSettled: 0,
    outTotal: 0,
    outCash: 0,
    outGpay: 0,
    outCount: 0,
    expected: 0,
    expectedBooking: 0,
    expectedSettled: 0,
    owed: 0,
    owedShut: 0,
    owedShutCount: 0,
    refundsOwed: 0,
    refundsOwedCount: 0,
    failedCount: 0,
    failedTotal: 0,
    gap: 0,
    bookings: bookings.length,
  }
  // Which orders still have a live booking, and which open extra charges
  // are live with them — shared with the table row builder so Still owed
  // rows and the day's owed figure can never disagree.
  const { byId, isLive: chargeIsLive } = liveChargeContext(bookings, payments)
  const refunded = new Set(refunds.map((r) => r.bookingId))
  const dayShuts = closures.filter((c) => bookings.some((b) => b.date === c.date))
  const isCovered = (b) => coveredBy(dayShuts, courtSport, b)
  for (const b of bookings) {
    t.expected += b.paidPaise
    t.expectedBooking += b.paidPaise
    if (b.status === 'pending' || b.status === 'paid') {
      const bal = Math.max(0, b.amountPaise - b.paidPaise)
      t.owed += bal
      // Shut slot money cannot be collected (pay wall blocks it) and has
      // nothing to refund yet — it waits for the auto-cancel sweep. Split
      // it out so the owed number stays actionable.
      if (bal > 0 && isCovered(b)) {
        t.owedShut += bal
        t.owedShutCount += 1
      }
    }
  }
  for (const c of charges) {
    if (byId.has(c.bookingId)) {
      const b = byId.get(c.bookingId)
      if (c.status === 'paid') {
        // Settled extra charges are real money in — part of what the day
        // should have brought. (Open ones are still owed, counted below.)
        t.expected += c.amountPaise
        t.expectedSettled += c.amountPaise
      } else if (c.status === 'pending' && c.paymentMode === 'pending') {
        if (chargeIsLive(c)) t.owed += c.amountPaise
      }
    }
  }
  for (const p of payments) {
    const b = byId.get(p.bookingId)
    if (!b) continue
    if (p.status === 'captured') {
      const g = modeOf(p.method)
      if (g === 'cash') t.inCash += p.amountPaise
      else if (g === 'gpay') t.inGpay += p.amountPaise
      else t.inOnline += p.amountPaise
      t.inTotal += p.amountPaise
      if (b.paidPaise >= b.amountPaise) t.inSettled += p.amountPaise
      else t.inOpen += p.amountPaise
    } else if (p.status === 'failed' || p.status === 'created') {
      t.failedCount += 1
      t.failedTotal += p.amountPaise
    }
  }
  for (const r of refunds) {
    if (!byId.has(r.bookingId)) continue
    t.outTotal += r.amountPaise
    t.outCount += 1
    const g = modeOf(r.method)
    if (g === 'cash') t.outCash += r.amountPaise
    else if (g === 'gpay') t.outGpay += r.amountPaise
  }
  for (const b of bookings) {
    if ((b.status !== 'pending' && b.status !== 'paid') || b.paidPaise <= 0 || refunded.has(b.id)) continue
    if (isCovered(b)) {
      t.refundsOwed += b.paidPaise
      t.refundsOwedCount += 1
    }
  }
  t.gap = t.inTotal - t.expected
  return t
}

// Every line carries the booking's position (total / paid / balance)
// plus its open extra charges and the combined total still to collect,
// so all rows of one booking agree and Total − Paid = Due holds wherever
// the booking is open.
export function buildLines(bookings, payments, charges, refunds, closures, courtSport, usersByPhone, sportName, courtName, avatarOf) {
  const byId = new Map(bookings.map((b) => [b.id, b]))
  const chargeById = new Map(charges.map((c) => [c.id, c]))
  const orderOf = new Map()
  const sorted = [...payments].sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1))
  const firstCaptured = new Map()
  const firstHand = new Map()
  for (const p of sorted) {
    if (p.orderId) orderOf.set(p.bookingId, p.orderId)
    if (p.status === 'captured' && !firstCaptured.has(p.bookingId)) firstCaptured.set(p.bookingId, p)
    // First real money on the booking itself (charge-settling top-ups
    // don't count) — the hand behind every handless row.
    if (p.status === 'captured' && !p.chargeId && !firstHand.has(p.bookingId)) firstHand.set(p.bookingId, modeOf(p.method))
  }
  const slotOf = (b) =>
    `${sportName.get(b.sportSlug) ?? b.sportSlug} · ${courtName.get(b.courtId) ?? ''} · ${b.slotStart}–${b.slotEnd}`
  const whoOf = (b) => usersByPhone.get(b.userPhone)?.username || b.customerName
  const mk = (section, b, extra) => ({
    section,
    method: null,
    player: whoOf(b),
    phone: b.userPhone,
    bookingId: b.id,
    avatar: avatarOf?.get(b.userPhone) ?? null,
    status: b.status,
    slot: slotOf(b),
    orderId: orderOf.get(b.id) ?? null,
    note: '',
    tag: '',
    chargeLabel: '',
    extrasList: [],
    recordedBy: '',
    createdAt: '',
    refundAmount: 0,
    refundMethod: null,
    refundNote: '',
    refundRecordedBy: '',
    total: b.amountPaise,
    paid: b.paidPaise,
    // Closed bookings (refunded, cancelled) owe nothing more — showing the
    // old arithmetic due would read as a debt that no longer exists.
    balance: b.status === 'pending' || b.status === 'paid' ? Math.max(0, b.amountPaise - b.paidPaise) : 0,
    ...extra,
  })
  const refundByBooking = new Map()
  for (const r of refunds) {
    if (!refundByBooking.has(r.bookingId)) refundByBooking.set(r.bookingId, r)
  }
  const lines = []
  for (const p of sorted) {
    const b = byId.get(p.bookingId)
    if (!b) continue
    if (p.status === 'captured') {
      const rf = refundByBooking.get(p.bookingId)
      lines.push(mk('in', b, { method: modeOf(p.method), orderId: p.orderId ?? null, amount: p.amountPaise, createdAt: p.createdAt, refundAmount: rf ? rf.amountPaise : 0, refundMethod: rf ? modeOf(rf.method) : null, refundNote: rf ? rf.note ?? '' : '', refundRecordedBy: rf ? rf.recordedBy ?? '' : '', chargeLabel: (p.chargeId && chargeById.get(p.chargeId)?.label) || '' }))
    } else if (p.status === 'failed' || p.status === 'created') {
      lines.push(mk('failed', b, { method: modeOf(p.method), orderId: p.orderId ?? null, amount: p.amountPaise, createdAt: p.createdAt }))
    }
  }
  const openCharges = new Map()
  for (const c of charges) {
    if (c.status !== 'pending' || c.paymentMode !== 'pending') continue
    const b = byId.get(c.bookingId)
    if (!b || (b.status !== 'pending' && b.status !== 'paid')) continue
    const g = openCharges.get(c.bookingId) ?? { total: 0, rows: [] }
    g.total += c.amountPaise
    g.rows.push(c)
    openCharges.set(c.bookingId, g)
  }
  for (const b of [...bookings].sort((a, c) => (a.slotStart < c.slotStart ? -1 : 1))) {
    if (b.status !== 'pending' && b.status !== 'paid') continue
    const due = Math.max(0, b.amountPaise - b.paidPaise)
    if (due > 0) {
      // One row per owing booking: the balance it owes plus every open
      // charge listed in its note. No per-charge rows here — those live
      // in Extras, one row each.
      const rows = (openCharges.get(b.id)?.rows ?? []).sort((a, x) => (a.label < x.label ? -1 : 1))
      lines.push(
        mk('owed', b, {
          amount: due,
          createdAt: b.createdAt ?? '',
          extrasList: rows.map((c) => ({ label: c.label, amount: c.amountPaise })),
        }),
      )
    }
  }
  const refunded = new Set(refunds.map((r) => r.bookingId))
  for (const r of [...refunds].sort((a, c) => (a.createdAt < c.createdAt ? -1 : 1))) {
    const b = byId.get(r.bookingId)
    if (!b) continue
    const fc = firstCaptured.get(r.bookingId)
    lines.push(mk('out', b, { method: modeOf(r.method), amount: r.amountPaise, note: r.note ?? '', recordedBy: r.recordedBy ?? '', createdAt: r.createdAt }))
  }
  for (const b of [...bookings].sort((a, c) => (a.slotStart < c.slotStart ? -1 : 1))) {
    if ((b.status !== 'pending' && b.status !== 'paid') || b.paidPaise <= 0 || refunded.has(b.id)) continue
    if (!coveredBy(closures, courtSport, b)) continue
    // The money to hand back landed with its first captured payment.
    lines.push(mk('refundsOwed', b, { amount: b.paidPaise, createdAt: firstCaptured.get(b.id)?.createdAt ?? b.createdAt ?? '' }))
  }
  // Every extra charge on the day's bookings — open or settled — as its
  // own row for the Extras lens. Order id rides along when a captured
  // payment already settled it.
  const orderOfCharge = new Map()
  for (const p of sorted) {
    if (p.chargeId) orderOfCharge.set(p.chargeId, p.orderId ?? null)
  }
  for (const c of [...charges].sort((a, x) => (a.createdAt < x.createdAt ? -1 : 1))) {
    const b = byId.get(c.bookingId)
    if (!b) continue
    lines.push(
      mk('extras', b, {
        amount: c.amountPaise,
        tag: c.label,
        recordedBy: c.recordedBy ?? '',
        method: c.paymentMode === "pending" ? null : modeOf(c.paymentMode),
        // A settled charge carries its own order; an open one rides on
        // its booking's order, whose receipt already lists the charge.
        orderId: ((c.id && orderOfCharge.get(c.id)) || orderOf.get(b.id)) ?? null,
        // A charge raised on the WHOLE order hangs on one slot row, but
        // it is not that slot's charge — the flag lets every reader say
        // so instead of mis-attributing it.
        orderWide: !!c.orderId,
        createdAt: c.createdAt ?? '',
        status: c.status,
      }),
    )
  }
  for (const l of lines) {
    const t = openCharges.get(l.bookingId)?.total ?? 0
    l.openExtras = t
    l.totalDue = l.balance + t
    l.firstHand = firstHand.get(l.bookingId) ?? null
  }
  return lines
}

// Table rows for the Money page. Same inputs as buildLines, but each row
// carries its own money event accurately: a refund attaches to only one
// payment row per booking, open charges follow the shared live-charge
// rule, owed rows exist whenever anything is due (balance + open extras),
// shut slots are marked, failed rows name the payment state, and pending
// extras never wear a payment hand. CSV/PDF exports keep buildLines/raw
// lines untouched.
export function buildTableLines(bookings, payments, charges, refunds, closures, courtSport, usersByPhone, sportName, courtName, avatarOf) {
  const { byId, isLive } = liveChargeContext(bookings, payments)
  const chargeById = new Map(charges.map((c) => [c.id, c]))
  const orderOf = new Map()
  const sorted = [...payments].sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1))
  const firstCaptured = new Map()
  const firstHand = new Map()
  for (const p of sorted) {
    if (p.orderId) orderOf.set(p.bookingId, p.orderId)
    if (p.status === 'captured' && !firstCaptured.has(p.bookingId)) firstCaptured.set(p.bookingId, p)
    if (p.status === 'captured' && !p.chargeId && !firstHand.has(p.bookingId)) firstHand.set(p.bookingId, modeOf(p.method))
  }
  const slotOf = (b) =>
    `${sportName.get(b.sportSlug) ?? b.sportSlug} · ${courtName.get(b.courtId) ?? ''} · ${b.slotStart}–${b.slotEnd}`
  const whoOf = (b) => usersByPhone.get(b.userPhone)?.username || b.customerName
  const mk = (section, b, extra) => ({
    section,
    method: null,
    player: whoOf(b),
    phone: b.userPhone,
    bookingId: b.id,
    avatar: avatarOf?.get(b.userPhone) ?? null,
    status: b.status,
    bookingStatus: b.status,
    shut: false,
    slot: slotOf(b),
    orderId: orderOf.get(b.id) ?? null,
    note: '',
    tag: '',
    chargeLabel: '',
    extrasList: [],
    recordedBy: '',
    createdAt: '',
    refundAmount: 0,
    refundMethod: null,
    refundNote: '',
    refundRecordedBy: '',
    total: b.amountPaise,
    paid: b.paidPaise,
    balance: b.status === 'pending' || b.status === 'paid' ? Math.max(0, b.amountPaise - b.paidPaise) : 0,
    ...extra,
  })
  const refundByBooking = new Map()
  for (const r of refunds) {
    if (!refundByBooking.has(r.bookingId)) refundByBooking.set(r.bookingId, r)
  }
  const lines = []
  const capturedByBooking = new Map()
  for (const p of sorted) {
    const b = byId.get(p.bookingId)
    if (!b) continue
    if (p.status === 'captured') {
      const line = mk('in', b, {
        method: modeOf(p.method),
        orderId: p.orderId ?? null,
        amount: p.amountPaise,
        createdAt: p.createdAt,
        chargeLabel: (p.chargeId && chargeById.get(p.chargeId)?.label) || '',
      })
      lines.push(line)
      const list = capturedByBooking.get(p.bookingId) ?? []
      list.push(line)
      capturedByBooking.set(p.bookingId, list)
    } else if (p.status === 'failed' || p.status === 'created') {
      lines.push(
        mk('failed', b, {
          method: modeOf(p.method),
          orderId: p.orderId ?? null,
          amount: p.amountPaise,
          createdAt: p.createdAt,
          status: p.status,
          bookingStatus: b.status,
        }),
      )
    }
  }
  // The refund chip rides on the payment row in the same order card as the
  // refund (out) row. The out row carries the booking's latest order id, so
  // the chip and the refund row never split across two split-payment cards.
  for (const [bookingId, rf] of refundByBooking) {
    const ins = capturedByBooking.get(bookingId) ?? []
    if (ins.length === 0) continue
    const outOrder = orderOf.get(bookingId) ?? null
    const target = ins.find((l) => (l.orderId ?? null) === outOrder) ?? ins[0]
    target.refundAmount = rf.amountPaise
    target.refundMethod = modeOf(rf.method)
    target.refundNote = rf.note ?? ''
    target.refundRecordedBy = rf.recordedBy ?? ''
  }
  const openCharges = new Map()
  for (const c of charges) {
    if (c.status !== 'pending' || c.paymentMode !== 'pending') continue
    if (!byId.has(c.bookingId) || !isLive(c)) continue
    const g = openCharges.get(c.bookingId) ?? { total: 0, rows: [] }
    g.total += c.amountPaise
    g.rows.push(c)
    openCharges.set(c.bookingId, g)
  }
  for (const b of [...bookings].sort((a, c) => (a.slotStart < c.slotStart ? -1 : 1))) {
    const open = openCharges.get(b.id)
    const due = Math.max(0, b.amountPaise - b.paidPaise)
    const balance = b.status === 'pending' || b.status === 'paid' ? due : 0
    const totalDue = balance + (open?.total ?? 0)
    if (totalDue <= 0) continue
    const rows = (open?.rows ?? []).sort((a, x) => (a.label < x.label ? -1 : 1))
    lines.push(
      mk('owed', b, {
        amount: totalDue,
        createdAt: b.createdAt ?? '',
        extrasList: rows.map((c) => ({ label: c.label, amount: c.amountPaise })),
        shut: coveredBy(closures, courtSport, b),
      }),
    )
  }
  const refunded = new Set(refunds.map((r) => r.bookingId))
  for (const r of [...refunds].sort((a, c) => (a.createdAt < c.createdAt ? -1 : 1))) {
    const b = byId.get(r.bookingId)
    if (!b) continue
    lines.push(
      mk('out', b, {
        method: modeOf(r.method),
        amount: r.amountPaise,
        note: r.note ?? '',
        recordedBy: r.recordedBy ?? '',
        createdAt: r.createdAt,
      }),
    )
  }
  for (const b of [...bookings].sort((a, c) => (a.slotStart < c.slotStart ? -1 : 1))) {
    if ((b.status !== 'pending' && b.status !== 'paid') || b.paidPaise <= 0 || refunded.has(b.id)) continue
    if (!coveredBy(closures, courtSport, b)) continue
    lines.push(
      mk('refundsOwed', b, {
        amount: b.paidPaise,
        createdAt: firstCaptured.get(b.id)?.createdAt ?? b.createdAt ?? '',
      }),
    )
  }
  const orderOfCharge = new Map()
  for (const p of sorted) {
    if (p.chargeId) orderOfCharge.set(p.chargeId, p.orderId ?? null)
  }
  for (const c of [...charges].sort((a, x) => (a.createdAt < x.createdAt ? -1 : 1))) {
    const b = byId.get(c.bookingId)
    if (!b) continue
    lines.push(
      mk('extras', b, {
        amount: c.amountPaise,
        tag: c.label,
        recordedBy: c.recordedBy ?? '',
        method: c.paymentMode === 'pending' ? null : modeOf(c.paymentMode),
        orderId: ((c.id && orderOfCharge.get(c.id)) || orderOf.get(b.id)) ?? null,
        orderWide: !!c.orderId,
        // Only a live pending charge is still collectable; one on a closed
        // booking (or order with no live slot) is a dead record.
        chargeLive: c.status === 'pending' ? isLive(c) : true,
        createdAt: c.createdAt ?? '',
        status: c.status,
        bookingStatus: b.status,
      }),
    )
  }
  for (const l of lines) {
    const t = openCharges.get(l.bookingId)?.total ?? 0
    l.openExtras = t
    l.totalDue = l.balance + t
    l.firstHand = firstHand.get(l.bookingId) ?? null
  }
  return lines
}

// Gap forensics: which exact bookings don't add up. Under-recorded =
// the booking claims paid money with no captured payment row behind it
// (legacy/backfilled rows). Over-recorded = more captured money than the
// booking claims (duplicate or stray payment). Charge-linked payments
// belong to their charge, not the booking — they are excluded here
// (they reconcile inside expected/instead).
export function gapRows(bookings, payments, usersByPhone, sportName, courtName, avatarOf) {
  // Biggest discrepancy first — the rows worth looking at float up.
  const byId = new Map(bookings.map((b) => [b.id, b]))
  const got = new Map()
  for (const p of payments) {
    if (p.status !== "captured" || p.chargeId) continue
    const g = got.get(p.bookingId) ?? { sum: 0, count: 0 }
    g.sum += p.amountPaise
    g.count += 1
    got.set(p.bookingId, g)
  }
  const slotOf = (bk) =>
    `${sportName.get(bk.sportSlug) ?? bk.sportSlug} \u00b7 ${courtName.get(bk.courtId) ?? ""} \u00b7 ${bk.slotStart}\u2013${bk.slotEnd}`
  const whoOf = (bk) => usersByPhone.get(bk.userPhone)?.username || bk.customerName
  const under = []
  const over = []
  for (const b of bookings) {
    const r = got.get(b.id) ?? { sum: 0, count: 0 }
    if (b.paidPaise > r.sum) under.push({ bookingId: b.id, player: whoOf(b), slot: slotOf(b), avatar: avatarOf?.get(b.userPhone) ?? null, amount: b.paidPaise - r.sum })
    else if (r.sum > b.paidPaise) over.push({ bookingId: b.id, player: whoOf(b), slot: slotOf(b), avatar: avatarOf?.get(b.userPhone) ?? null, amount: r.sum - b.paidPaise, payments: r.count })
  }
  under.sort((x, y) => y.amount - x.amount)
  over.sort((x, y) => y.amount - x.amount)
  return { under, over }
}

async function catalogMaps() {
  const { getSports, getCourts } = await import('../data/site.js')
  const sports = await getSports()
  const courtsBySport = await Promise.all(sports.map((s) => getCourts(s.slug)))
  const map = new Map()
  const sportName = new Map()
  const courtName = new Map()
  sports.forEach((s, i) => {
    sportName.set(s.slug, s.name)
    for (const c of courtsBySport[i]) {
      map.set(c.id, c.sportId ?? s.slug)
      courtName.set(c.id, c.name)
    }
  })
  return { map, sportName, courtName }
}

// One date end to end: rows in, tally + table lines out. Used by the
// API route (JSON) and the Money page (server first paint).
export async function getDayMoney(date) {
  const {
    getBookingsByDate,
    getPaymentsByBookings,
    getExtraChargesByBookings,
    getRefundsByBookings,
    getClosures,
    getUsersByPhones,
    getAvatars,
  } = await import('../data/site.js')
  const bookings = await getBookingsByDate(date)
  const ids = bookings.map((b) => b.id)
  const [payments, charges, refunds, closures, usersByPhone, named, avatars] = await Promise.all([
    getPaymentsByBookings(ids),
    getExtraChargesByBookings(ids),
    getRefundsByBookings(ids),
    getClosures(),
    getUsersByPhones(bookings.map((b) => b.userPhone)),
    catalogMaps(),
    getAvatars().catch(() => []),
  ])
  const avatarPath = new Map((avatars ?? []).map((a) => [a.id, a.path]))
  const avatarOf = new Map(
    bookings.map((b) => {
      const aid = usersByPhone.get(b.userPhone)?.avatarId ?? null
      return [b.userPhone, (aid && avatarPath.get(aid)) || null]
    }),
  )
  const dayShuts = closures.filter((c) => c.date === date)
  const tally = tallyDay(bookings, payments, charges, refunds, dayShuts, named.map)
  const lines = buildLines(bookings, payments, charges, refunds, dayShuts, named.map, usersByPhone, named.sportName, named.courtName, avatarOf)
  const tableLines = buildTableLines(bookings, payments, charges, refunds, dayShuts, named.map, usersByPhone, named.sportName, named.courtName, avatarOf)
  const summary = daySummary(tally)
  const gaps = gapRows(bookings, payments, usersByPhone, named.sportName, named.courtName, avatarOf)
  return { tally, lines, tableLines, summary, gaps }
}

function daysInMonth(year, month) {
  return new Date(year, month, 0).getDate()
}

function listMonthDates(month) {
  const [y, m] = month.split('-').map(Number)
  const last = daysInMonth(y, m)
  const out = []
  for (let d = 1; d <= last; d++) out.push(`${month}-${String(d).padStart(2, '0')}`)
  return out
}

function listYearDates(year) {
  const y = Number(year)
  const out = []
  for (let m = 1; m <= 12; m++) {
    const last = daysInMonth(y, m)
    for (let d = 1; d <= last; d++) {
      out.push(`${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`)
    }
  }
  return out
}

// A whole period end to end: one day, one month, or one year. Exactly one
// of date / month / year must be set. Reads in bulk (one range fetch,
// then slices per day) so a year export stays a handful of queries, not
// hundreds of round trips. Returns days in date order, each shaped like
// getDayMoney, plus the scope the CSV header prints.
export async function getMoneyRange({ date, month, year }) {
  const hasDate = typeof date === 'string' && date.length > 0
  const hasMonth = typeof month === 'string' && month.length > 0
  const hasYear = typeof year === 'string' && year.length > 0
  const count = (hasDate ? 1 : 0) + (hasMonth ? 1 : 0) + (hasYear ? 1 : 0)
  if (count !== 1) throw new Error('pick one of date, month, or year')
  let scope = 'day'
  let period = date
  let dates = []
  if (hasDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('bad date')
    scope = 'day'
    period = date
    dates = [date]
  } else if (hasMonth) {
    if (!/^\d{4}-\d{2}$/.test(month)) throw new Error('bad month')
    scope = 'month'
    period = month
    dates = listMonthDates(month)
  } else {
    if (!/^\d{4}$/.test(year)) throw new Error('bad year')
    scope = 'year'
    period = year
    dates = listYearDates(year)
  }
  const from = dates[0]
  const to = dates[dates.length - 1]
  const site = await import('../data/site.js')
  const named = await catalogMaps()
  const provider = process.env.DATA_PROVIDER
  let bookings = []
  let payments = []
  let charges = []
  let refunds = []
  let closures = []
  if (provider !== 'atlas') {
    const [{ bookings: mockBookings }, { payments: mockPayments }, { extraCharges: mockCharges }, { refunds: mockRefunds }, { closures: mockClosures }] =
      await Promise.all([
        import('../data/mock/booking/bookings.js'),
        import('../data/mock/booking/payments.js'),
        import('../data/mock/booking/extra-charges.js'),
        import('../data/mock/booking/refunds.js'),
        import('../data/mock/booking/closures.js'),
      ])
    bookings = mockBookings.filter((b) => b.date >= from && b.date <= to)
    const ids = new Set(bookings.map((b) => b.id))
    payments = mockPayments.filter((p) => ids.has(p.bookingId))
    charges = mockCharges.filter((c) => ids.has(c.bookingId))
    refunds = mockRefunds.filter((r) => ids.has(r.bookingId))
    closures = mockClosures.filter((c) => c.date >= from && c.date <= to)
  } else {
    const { getDb } = await import('./db.js')
    const db = await getDb()
    const toPlain = (d) => {
      const { _id, ...rest } = d
      const plain = { ...rest }
      if (plain.id === undefined || plain.id === null) plain.id = String(_id)
      return plain
    }
    const { bookingSchema, paymentSchema, extraChargeSchema, refundSchema } = await import('../data/schemas.js')
    const bookDocs = await db.collection('bookings').find({ date: { $gte: from, $lte: to } }).toArray()
    bookings = bookDocs.map((d) => bookingSchema.parse(toPlain(d)))
    const ids = bookings.map((b) => b.id)
    const [payDocs, chargeDocs, refundDocs, shutDocs] = await Promise.all([
      ids.length > 0 ? db.collection('payments').find({ bookingId: { $in: ids } }).toArray() : [],
      ids.length > 0 ? db.collection('extraCharges').find({ bookingId: { $in: ids } }).toArray() : [],
      ids.length > 0 ? db.collection('refunds').find({ bookingId: { $in: ids } }).toArray() : [],
      db.collection('closures').find({ date: { $gte: from, $lte: to } }).toArray(),
    ])
    const plainPay = payDocs.map((d) => {
      const p = toPlain(d)
      return paymentSchema.parse(p)
    })
    const plainCharge = chargeDocs.map((d) => {
      const p = toPlain(d)
      return extraChargeSchema.parse(p)
    })
    const plainRefund = refundDocs.map((d) => {
      const p = toPlain(d)
      return refundSchema.parse(p)
    })
    payments = plainPay
    charges = plainCharge
    refunds = plainRefund
    closures = shutDocs.map((d) => {
      const p = toPlain(d)
      return { date: p.date, sport: p.sport ?? null, court: p.court ?? null, start: p.start ?? null, end: p.end ?? null }
    })
  }
  const byDate = new Map(dates.map((d) => [d, []]))
  for (const b of bookings) {
    if (byDate.has(b.date)) byDate.get(b.date).push(b)
  }
  const payByBooking = new Map()
  for (const p of payments) {
    if (!payByBooking.has(p.bookingId)) payByBooking.set(p.bookingId, [])
    payByBooking.get(p.bookingId).push(p)
  }
  const chargeByBooking = new Map()
  for (const c of charges) {
    if (!chargeByBooking.has(c.bookingId)) chargeByBooking.set(c.bookingId, [])
    chargeByBooking.get(c.bookingId).push(c)
  }
  const refundByBooking = new Map()
  for (const r of refunds) {
    if (!refundByBooking.has(r.bookingId)) refundByBooking.set(r.bookingId, [])
    refundByBooking.get(r.bookingId).push(r)
  }
  const usersByPhone = await site.getUsersByPhones(bookings.map((b) => b.userPhone))
  const avatars = await site.getAvatars().catch(() => [])
  const avatarPath = new Map((avatars ?? []).map((a) => [a.id, a.path]))
  const avatarOf = new Map(
    bookings.map((b) => {
      const aid = usersByPhone.get(b.userPhone)?.avatarId ?? null
      return [b.userPhone, (aid && avatarPath.get(aid)) || null]
    }),
  )
  const days = []
  for (const d of dates) {
    const dayBookings = (byDate.get(d) ?? []).sort((a, b) => (a.slotStart < b.slotStart ? -1 : 1))
    const ids = dayBookings.map((b) => b.id)
    const dayPayments = ids.flatMap((id) => payByBooking.get(id) ?? [])
    const dayCharges = ids.flatMap((id) => chargeByBooking.get(id) ?? [])
    const dayRefunds = ids.flatMap((id) => refundByBooking.get(id) ?? [])
    const dayShuts = closures.filter((c) => c.date === d)
    const tally = tallyDay(dayBookings, dayPayments, dayCharges, dayRefunds, dayShuts, named.map)
    const lines = buildLines(dayBookings, dayPayments, dayCharges, dayRefunds, dayShuts, named.map, usersByPhone, named.sportName, named.courtName, avatarOf)
    const gaps = gapRows(dayBookings, dayPayments, usersByPhone, named.sportName, named.courtName, avatarOf)
    days.push({ date: d, tally, lines, gaps })
  }
  return { scope, period, from, to, days }
}
