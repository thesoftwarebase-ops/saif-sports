import { describe, expect, it } from 'vitest'
import { buildLines, buildTableLines, daySummary, tallyDay } from '@/lib/reconcile.js'

const sport = 'cricket-football'
const cid = 'ctf-1'
const user = { username: 'RowProve' }
const usersByPhone = new Map([['+919000000001', user]])
const sportName = new Map([[sport, 'Cricket / Football']])
const courtName = new Map([[cid, 'Court 1']])
const courtSport = new Map([[cid, sport]])
const avatarOf = new Map()

const B = (over) => ({
  id: 'b1',
  userPhone: '+919000000001',
  customerName: 'RowProve',
  sportSlug: sport,
  date: '2099-12-24',
  courtId: cid,
  slotStart: '07:00',
  slotEnd: '08:00',
  status: 'pending',
  amountPaise: 120000,
  advancePaise: 5000,
  paidPaise: 24000,
  paymentMode: 'full',
  createdAt: '2026-11-20T10:00:00.000Z',
  ...over,
})
const P = (over) => ({
  bookingId: 'b1',
  orderId: 'order-1',
  amountPaise: 24000,
  status: 'captured',
  method: 'mock',
  createdAt: '2026-11-26T10:00:00.000Z',
  ...over,
})
const lines = (bookings, payments, charges, refunds = []) =>
  buildLines(bookings, payments, charges, refunds, [], courtSport, usersByPhone, sportName, courtName, avatarOf)
const table = (bookings, payments, charges, refunds = [], closures = []) =>
  buildTableLines(bookings, payments, charges, refunds, closures, courtSport, usersByPhone, sportName, courtName, avatarOf)

describe('buildLines money position', () => {
  it('every row of a booking shares Total/Paid/Due with Due = Total - Paid', () => {
    const ls = lines([B({})], [P({})], [])
    for (const l of ls) {
      expect(l.total).toBe(120000)
      expect(l.paid).toBe(24000)
      expect(l.balance).toBe(96000)
    }
  })

  it('open charges merge into one owed row per booking', () => {
    const c = (id, label, amount) => ({ id, bookingId: 'b1', label, amountPaise: amount, recordedBy: 'C', paymentMode: 'pending', status: 'pending', createdAt: '2026-11-26T10:00:00.000Z' })
    const ls = lines([B({})], [P({})], [c('x1', 'Bat', 20000), c('x2', 'Tape', 5000)])
    const owed = ls.filter((l) => l.section === 'owed')
    expect(owed.length).toBe(1)
    expect(owed[0].extrasList).toEqual([
      { label: 'Bat', amount: 20000 },
      { label: 'Tape', amount: 5000 },
    ])
    expect(owed[0].openExtras).toBe(25000)
    expect(owed[0].totalDue).toBe(121000)
    expect(owed[0].orderId).toBe('order-1')
    // still itemized once each in extras, never duplicated in owed
    expect(ls.filter((l) => l.section === 'extras').length).toBe(2)
    expect(ls.filter((l) => l.tag === 'Bat').length).toBe(1)
  })

  it('settled charges and closed bookings ask nothing extra', () => {
    const c = { id: 'x1', bookingId: 'b1', label: 'Balls', amountPaise: 10000, recordedBy: 'C', paymentMode: 'cash', status: 'paid', createdAt: '2026-11-26T10:00:00.000Z' }
    const ls = lines([B({ status: 'refund-done' })], [P({})], [c])
    for (const l of ls) {
      expect(l.balance).toBe(0)
      expect(l.totalDue).toBe(0)
      expect(l.openExtras).toBe(0)
    }
  })

  it('marks settling payments and fills every Time cell', () => {
    const c = { id: 'x1', bookingId: 'b1', label: 'Balls', amountPaise: 10000, recordedBy: 'C', paymentMode: 'cash', status: 'paid', createdAt: '2026-11-26T10:00:00.000Z' }
    const ls = lines(
      [B({})],
      [P({}), { ...P({}), id: 'p2', chargeId: 'x1', amountPaise: 10000, method: 'cash' }],
      [c],
    )
    const settle = ls.find((l) => l.section === 'in' && l.amount === 10000)
    expect(settle.chargeLabel).toBe('Balls')
    const plain = ls.find((l) => l.section === 'in' && l.amount === 24000)
    expect(plain.chargeLabel).toBe('')
    expect(plain.firstHand).toBe('online')
    const owed = ls.find((l) => l.section === 'owed' && !l.tag)
    expect(owed.createdAt).toBe('2026-11-20T10:00:00.000Z')
    expect(owed.firstHand).toBe('online')
    const extras = ls.find((l) => l.section === 'extras')
    expect(extras.firstHand).toBe('online')
    for (const l of ls) expect(l.createdAt.length).toBeGreaterThan(0)
  })

  it('payment rows carry their refund note and recorder', () => {
    const rf = [{ bookingId: 'b1', amountPaise: 24000, method: 'cash', note: 'Cash back', recordedBy: 'Counter A', createdAt: '2026-11-26T10:00:00.000Z' }]
    const ls = lines([B({})], [P({})], [], rf)
    const plain = ls.find((l) => l.section === 'in')
    expect(plain.refundNote).toBe('Cash back')
    expect(plain.refundRecordedBy).toBe('Counter A')
    const out = ls.find((l) => l.section === 'out')
    expect(out.note).toBe('Cash back')
  })

  it('splits expected into bookings-paid and settled extras', () => {
    const c = { id: 'x1', bookingId: 'b1', label: 'Balls', amountPaise: 10000, recordedBy: 'C', paymentMode: 'cash', status: 'paid', createdAt: '2026-11-26T10:00:00.000Z' }
    const t = tallyDay([B({}), B({ id: 'b2', slotStart: '08:00', slotEnd: '09:00', paidPaise: 10000 })], [P({}), P({ id: 'p2', bookingId: 'b2', amountPaise: 10000 })], [c], [], [], courtSport)
    expect(t.expectedBooking).toBe(34000)
    expect(t.expectedSettled).toBe(10000)
    expect(t.expected).toBe(44000)
  })

  it('surfaces abandoned checkouts as failed money', () => {
    const ls = lines([B({ paidPaise: 0 })], [{ ...P({}), id: 'p9', status: 'created', amountPaise: 15000 }], [])
    const failed = ls.filter((l) => l.section === 'failed')
    expect(failed.length).toBe(1)
    expect(failed[0].amount).toBe(15000)
  })
})

describe('buildTableLines money rows', () => {
  it('attaches the first refund to only one captured payment per booking', () => {
    const refunds = [
      { bookingId: 'b1', amountPaise: 24000, method: 'cash', note: 'Cash back', recordedBy: 'Counter A', createdAt: '2026-11-27T10:00:00.000Z' },
      { bookingId: 'b1', amountPaise: 1000, method: 'cash', note: 'Second', recordedBy: 'Counter B', createdAt: '2026-11-27T11:00:00.000Z' },
    ]
    const ls = table(
      [B({})],
      [P({}), P({ id: 'p2', amountPaise: 10000, createdAt: '2026-11-26T10:05:00.000Z' })],
      [],
      refunds,
    )
    const ins = ls.filter((l) => l.section === 'in')
    expect(ins).toHaveLength(2)
    const withRefund = ins.filter((l) => l.refundAmount > 0)
    expect(withRefund).toHaveLength(1)
    expect(withRefund[0].refundAmount).toBe(24000)
    expect(withRefund[0].refundMethod).toBe('cash')
    expect(withRefund[0].refundNote).toBe('Cash back')
    expect(withRefund[0].refundRecordedBy).toBe('Counter A')
    expect(ins.find((l) => l.refundAmount === 0).refundMethod).toBeNull()
  })

  it('keeps the refund chip on the same order card as the refund row (split payments)', () => {
    const refunds = [
      { bookingId: 'b1', amountPaise: 90000, method: 'cash', note: 'Paid back', recordedBy: 'Counter A', createdAt: '2026-11-24T11:01:34.000Z' },
    ]
    const ls = table(
      [B({ status: 'refund-done', amountPaise: 90000, paidPaise: 90000 })],
      [
        P({ id: 'p1', orderId: 'order-A', amountPaise: 18000, createdAt: '2026-11-24T10:59:31.000Z' }),
        P({ id: 'p2', orderId: 'order-B', amountPaise: 72000, createdAt: '2026-11-24T11:00:18.000Z' }),
      ],
      [],
      refunds,
    )
    const out = ls.find((l) => l.section === 'out')
    expect(out.orderId).toBe('order-B')
    const withRefund = ls.filter((l) => l.section === 'in' && l.refundAmount > 0)
    expect(withRefund).toHaveLength(1)
    expect(withRefund[0].orderId).toBe(out.orderId)
    const advance = ls.find((l) => l.section === 'in' && l.orderId === 'order-A')
    expect(advance.refundAmount).toBe(0)
    expect(advance.refundMethod).toBeNull()
  })

  it('owes balance plus open extras and lists them on the owed row', () => {
    const charge = {
      id: 'x1',
      bookingId: 'b1',
      label: 'Bat',
      amountPaise: 20000,
      recordedBy: 'C',
      paymentMode: 'pending',
      status: 'pending',
      createdAt: '2026-11-26T10:00:00.000Z',
    }
    const paid = B({ amountPaise: 120000, paidPaise: 120000 })
    const ls = table([paid], [P({ amountPaise: 120000 })], [charge])
    const owed = ls.filter((l) => l.section === 'owed')
    expect(owed).toHaveLength(1)
    expect(owed[0].amount).toBe(20000)
    expect(owed[0].totalDue).toBe(20000)
    expect(owed[0].balance).toBe(0)
    expect(owed[0].openExtras).toBe(20000)
    expect(owed[0].extrasList).toEqual([{ label: 'Bat', amount: 20000 }])
    expect(owed[0].shut).toBe(false)
    const extras = ls.filter((l) => l.section === 'extras')
    expect(extras).toHaveLength(1)
    expect(extras[0].method).toBeNull()
    const tally = tallyDay([paid], [P({ amountPaise: 120000 })], [charge], [], [], courtSport)
    expect(tally.owed).toBe(20000)
    expect(owed.reduce((n, l) => n + l.amount, 0)).toBe(tally.owed)
  })

  it('keeps a whole-order charge live while a sibling booking is live', () => {
    const closed = B({ id: 'b1', status: 'refund-done', amountPaise: 120000, paidPaise: 120000 })
    const live = B({
      id: 'b2',
      slotStart: '09:00',
      slotEnd: '10:00',
      amountPaise: 50000,
      paidPaise: 50000,
    })
    const payments = [
      P({ bookingId: 'b1', orderId: 'order-9', amountPaise: 120000 }),
      P({ bookingId: 'b2', orderId: 'order-9', amountPaise: 50000 }),
    ]
    const charge = {
      id: 'x9',
      bookingId: 'b1',
      orderId: 'order-9',
      label: 'Coaching',
      amountPaise: 20000,
      recordedBy: 'C',
      paymentMode: 'pending',
      status: 'pending',
      createdAt: '2026-11-26T10:00:00.000Z',
    }
    const tally = tallyDay([closed, live], payments, [charge], [], [], courtSport)
    expect(tally.owed).toBe(20000)
    const owed = table([closed, live], payments, [charge]).filter((l) => l.section === 'owed')
    expect(owed).toHaveLength(1)
    expect(owed[0].bookingId).toBe('b1')
    expect(owed[0].amount).toBe(20000)
    expect(owed[0].extrasList).toEqual([{ label: 'Coaching', amount: 20000 }])
    expect(owed.reduce((n, l) => n + l.amount, 0)).toBe(tally.owed)

    const dead = table([closed, { ...live, status: 'cancelled' }], payments, [charge])
    expect(dead.filter((l) => l.section === 'owed')).toHaveLength(0)
  })

  it('marks owed rows on shut slots and keeps settled extras with their hand', () => {
    const closure = { date: '2099-12-24', sport: null, court: null, start: '07:00', end: '08:00' }
    const shutRows = table([B({})], [P({})], [], [], [closure])
    const owed = shutRows.find((l) => l.section === 'owed')
    expect(owed.shut).toBe(true)
    expect(owed.amount).toBe(96000)
    expect(table([B({})], [P({})], []).find((l) => l.section === 'owed').shut).toBe(false)

    const settled = {
      id: 'x2',
      bookingId: 'b1',
      label: 'Tape',
      amountPaise: 5000,
      recordedBy: 'C',
      paymentMode: 'cash',
      status: 'paid',
      createdAt: '2026-11-26T10:00:00.000Z',
    }
    const extras = table(
      [B({})],
      [P({}), P({ id: 'p2', chargeId: 'x2', amountPaise: 5000, method: 'cash' })],
      [settled],
    ).filter((l) => l.section === 'extras')
    expect(extras).toHaveLength(1)
    expect(extras[0].method).toBe('cash')
  })

  it('names failed and abandoned payment states plus the booking status', () => {
    const ls = table(
      [B({})],
      [
        P({ id: 'pf', status: 'failed', method: 'mock', amountPaise: 15000 }),
        P({ id: 'pc', status: 'created', method: 'cash', amountPaise: 10000 }),
      ],
      [],
    )
    const failed = ls.filter((l) => l.section === 'failed')
    expect(failed).toHaveLength(2)
    const f1 = failed.find((l) => l.amount === 15000)
    expect(f1.status).toBe('failed')
    expect(f1.bookingStatus).toBe('pending')
    expect(f1.method).toBe('online')
    const f2 = failed.find((l) => l.amount === 10000)
    expect(f2.status).toBe('created')
    expect(f2.bookingStatus).toBe('pending')
    expect(f2.method).toBe('cash')
  })
})

describe('daySummary', () => {
  it('exposes the compact month-card figures from the day tally', () => {
    const charge = {
      id: 'x1',
      bookingId: 'b1',
      label: 'Bat',
      amountPaise: 20000,
      recordedBy: 'C',
      paymentMode: 'cash',
      status: 'paid',
      createdAt: '2026-11-26T10:00:00.000Z',
    }
    const t = tallyDay([B({})], [P({ method: 'mock' })], [charge], [], [], courtSport)
    expect(daySummary(t)).toEqual({
      bookings: 1,
      inTotal: 24000,
      inOnline: 24000,
      inCash: 0,
      inGpay: 0,
      outTotal: 0,
      expected: 44000,
      owed: 96000,
      owedShut: 0,
      refundsOwed: 0,
      refundsOwedCount: 0,
      failedTotal: 0,
      failedCount: 0,
      gap: -20000,
    })
  })
})
