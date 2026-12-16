import { describe, expect, it } from 'vitest'
import { groupInItems, headerMeta, synthHeader, unanimous } from '@/lib/money-groups.js'

const row = (over = {}) => ({
  section: 'in',
  method: 'cash',
  player: 'Mohammad Salman',
  phone: '+919000000002',
  bookingId: 'b1',
  avatar: null,
  status: 'paid',
  slot: 'Cricket / Football · Court 1 · 10:00–11:00',
  orderId: 'order-9',
  amount: 100000,
  total: 100000,
  paid: 100000,
  balance: 0,
  openExtras: 0,
  totalDue: 0,
  firstHand: 'cash',
  note: '',
  tag: '',
  chargeLabel: '',
  extrasList: [],
  recordedBy: '',
  createdAt: '2026-11-27T10:00:00.000Z',
  refundAmount: 0,
  refundMethod: null,
  refundNote: '',
  refundRecordedBy: '',
  ...over,
})

describe('money order groups', () => {
  it('groups one order with four payments into a single entry', () => {
    const lines = [
      row({ bookingId: 'b1', slot: 'C · Court 1 · 10:00–11:00', amount: 100000, total: 100000, paid: 100000 }),
      row({ bookingId: 'b2', slot: 'C · Court 1 · 11:00–12:00', amount: 100000, total: 100000, paid: 100000 }),
      row({ bookingId: 'b3', slot: 'C · Court 2 · 10:00–11:00', amount: 50000, total: 50000, paid: 50000 }),
      row({ bookingId: 'b4', slot: 'C · Court 2 · 11:00–12:00', amount: 50000, total: 50000, paid: 50000 }),
    ]
    const items = groupInItems(lines)
    expect(items).toHaveLength(1)
    expect(items[0].kind).toBe('group')
    const header = synthHeader('order-9', items[0].members)
    expect(header.amount).toBe(300000)
    expect(header.total).toBe(300000)
    expect(header.paid).toBe(300000)
    expect(header.totalDue).toBe(0)
    expect(header.method).toBe('cash')
    expect(headerMeta.get(header).count).toBe(4)
  })

  it('keeps charge settlements and orderless rows solo', () => {
    const items = groupInItems([
      row({ bookingId: 'b1', chargeLabel: 'Bat' }),
      row({ bookingId: 'b2', orderId: null }),
      row({ bookingId: 'b3', orderId: 'order-lone' }),
    ])
    expect(items).toHaveLength(3)
    expect(items[0].kind).toBe('row')
    expect(items[1].kind).toBe('row')
    // A lone order stays a group of one; the table renders it as a plain row.
    expect(items[2].kind).toBe('group')
    expect(items[2].kind === 'group' ? items[2].members.length : 0).toBe(1)
  })

  it('keeps day order stable across mixed lines', () => {
    const items = groupInItems([
      row({ bookingId: 'b1', orderId: 'order-A' }),
      row({ bookingId: 'b2', orderId: null }),
      row({ bookingId: 'b3', orderId: 'order-A' }),
    ])
    expect(items).toHaveLength(2)
    expect(items[0].kind).toBe('group')
    expect(items[1].kind).toBe('row')
    expect(items[0].members).toHaveLength(2)
  })

  it('returns null for mixed hands and statuses', () => {
    expect(unanimous(['cash', 'cash'])).toBe('cash')
    expect(unanimous(['cash', 'gpay'])).toBeNull()
    expect(unanimous([null, undefined])).toBeNull()
  })

  it('counts booking-level figures once per booking and keeps payment amounts summed', () => {
    const items = groupInItems([
      row({
        bookingId: 'b1',
        amount: 95000,
        total: 200000,
        paid: 190000,
        balance: 10000,
        openExtras: 5000,
        totalDue: 15000,
      }),
      row({
        bookingId: 'b1',
        amount: 95000,
        total: 200000,
        paid: 190000,
        balance: 10000,
        openExtras: 5000,
        totalDue: 15000,
      }),
      row({
        bookingId: 'b2',
        slot: 'Cricket / Football · Court 2 · 11:00–12:00',
        amount: 50000,
        total: 50000,
        paid: 50000,
        balance: 0,
        openExtras: 0,
        totalDue: 0,
      }),
    ])
    const header = synthHeader('order-9', items[0].members)
    expect(header.amount).toBe(240000)
    expect(header.total).toBe(250000)
    expect(header.paid).toBe(240000)
    expect(header.balance).toBe(10000)
    expect(header.openExtras).toBe(5000)
    expect(header.totalDue).toBe(15000)
    const meta = headerMeta.get(header)
    expect(meta.orderId).toBe('order-9')
    expect(meta.count).toBe(3)
    expect(meta.members).toBe(items[0].members)
  })

  it('dedupes refunds per booking and reports mixed refund hands', () => {
    const single = groupInItems([
      row({ bookingId: 'b1', refundAmount: 0 }),
      row({
        bookingId: 'b1',
        refundAmount: 24000,
        refundMethod: 'cash',
        refundNote: 'Cash back',
        refundRecordedBy: 'Counter A',
      }),
    ])
    const header = synthHeader('order-9', single[0].members)
    expect(header.refundAmount).toBe(24000)
    expect(header.refundMethod).toBe('cash')
    expect(header.refundNote).toBe('Cash back')
    expect(header.refundRecordedBy).toBe('Counter A')

    const mixed = groupInItems([
      row({ bookingId: 'b1', refundAmount: 10000, refundMethod: 'cash' }),
      row({ bookingId: 'b2', refundAmount: 5000, refundMethod: 'gpay' }),
    ])
    const mh = synthHeader('order-9', mixed[0].members)
    expect(mh.refundAmount).toBe(15000)
    expect(mh.refundMethod).toBeNull()
  })

  it('nulls the hand when one order was paid by different hands', () => {
    const items = groupInItems([
      row({ bookingId: 'b1', method: 'cash', firstHand: 'cash' }),
      row({
        bookingId: 'b2',
        slot: 'Cricket / Football · Court 2 · 11:00–12:00',
        method: 'gpay',
        firstHand: 'gpay',
      }),
    ])
    const header = synthHeader('order-9', items[0].members)
    expect(header.method).toBeNull()
    expect(header.firstHand).toBeNull()
    expect(header.slot).toBe(
      'Cricket / Football · Court 1 · 10:00–11:00 | Cricket / Football · Court 2 · 11:00–12:00',
    )
  })
})
