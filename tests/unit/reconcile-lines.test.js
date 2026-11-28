import { describe, expect, it } from 'vitest'
import { buildLines, tallyDay } from '@/lib/reconcile.js'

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
