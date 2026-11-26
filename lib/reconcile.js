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
  const byId = new Map(bookings.map((b) => [b.id, b]))
  const refunded = new Set(refunds.map((r) => r.bookingId))
  const dayShuts = closures.filter((c) => bookings.some((b) => b.date === c.date))
  const isCovered = (b) => coveredBy(dayShuts, courtSport, b)
  for (const b of bookings) {
    t.expected += b.paidPaise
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
      } else if (c.status === 'pending' && c.paymentMode === 'pending') {
        if (b.status === 'pending' || b.status === 'paid') t.owed += c.amountPaise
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
    } else if (p.status === 'failed') {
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

export function buildLines(bookings, payments, charges, refunds, closures, courtSport, usersByPhone, sportName, courtName) {
  const byId = new Map(bookings.map((b) => [b.id, b]))
  const orderOf = new Map()
  const sorted = [...payments].sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1))
  const firstCaptured = new Map()
  for (const p of sorted) {
    if (p.orderId) orderOf.set(p.bookingId, p.orderId)
    if (p.status === 'captured' && !firstCaptured.has(p.bookingId)) firstCaptured.set(p.bookingId, p)
  }
  const slotOf = (b) =>
    `${sportName.get(b.sportSlug) ?? b.sportSlug} · ${courtName.get(b.courtId) ?? ''} · ${b.slotStart}–${b.slotEnd}`
  const whoOf = (b) => usersByPhone.get(b.userPhone)?.username || b.customerName
  const mk = (section, b, extra) => ({
    section,
    method: null,
    player: whoOf(b),
    phone: b.userPhone,
    status: b.status,
    slot: slotOf(b),
    orderId: orderOf.get(b.id) ?? null,
    note: '',
    tag: '',
    recordedBy: '',
    createdAt: '',
    refundAmount: 0,
    refundMethod: null,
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
      lines.push(mk('in', b, { method: modeOf(p.method), orderId: p.orderId ?? null, amount: p.amountPaise, createdAt: p.createdAt, refundAmount: rf ? rf.amountPaise : 0, refundMethod: rf ? modeOf(rf.method) : null }))
    } else if (p.status === 'failed') {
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
      lines.push(mk('owed', b, { amount: due }))
    }
    for (const c of (openCharges.get(b.id)?.rows ?? []).sort((a, x) => (a.label < x.label ? -1 : 1))) {
      lines.push(mk('owed', b, { amount: c.amountPaise, tag: c.label, recordedBy: c.recordedBy, orderId: null }))
    }
  }
  const refunded = new Set(refunds.map((r) => r.bookingId))
  for (const r of [...refunds].sort((a, c) => (a.createdAt < c.createdAt ? -1 : 1))) {
    const b = byId.get(r.bookingId)
    if (!b) continue
    const fc = firstCaptured.get(r.bookingId)
    lines.push(mk('out', b, { method: modeOf(r.method), amount: r.amountPaise, note: r.note ?? '', recordedBy: r.recordedBy ?? '', createdAt: r.createdAt, orig: fc ? modeOf(fc.method) : null }))
  }
  for (const b of [...bookings].sort((a, c) => (a.slotStart < c.slotStart ? -1 : 1))) {
    if ((b.status !== 'pending' && b.status !== 'paid') || b.paidPaise <= 0 || refunded.has(b.id)) continue
    if (!coveredBy(closures, courtSport, b)) continue
    lines.push(mk('refundsOwed', b, { amount: b.paidPaise }))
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
        orderId: (c.id && orderOfCharge.get(c.id)) || null,
        createdAt: c.createdAt ?? '',
        status: c.status,
      }),
    )
  }
  return lines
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
  } = await import('../data/site.js')
  const bookings = await getBookingsByDate(date)
  const ids = bookings.map((b) => b.id)
  const [payments, charges, refunds, closures, usersByPhone, named] = await Promise.all([
    getPaymentsByBookings(ids),
    getExtraChargesByBookings(ids),
    getRefundsByBookings(ids),
    getClosures(),
    getUsersByPhones(bookings.map((b) => b.userPhone)),
    catalogMaps(),
  ])
  const dayShuts = closures.filter((c) => c.date === date)
  const tally = tallyDay(bookings, payments, charges, refunds, dayShuts, named.map)
  const lines = buildLines(bookings, payments, charges, refunds, dayShuts, named.map, usersByPhone, named.sportName, named.courtName)
  return { tally, lines }
}
