import { describe, expect, it } from 'vitest'
import {
  bookingDuePaise,
  bookingSource,
  filterPlayerBookings,
  filterPlayerPayments,
  pageCount,
  paginate,
} from '../../lib/player-ledger.js'

const bookings = [
  {
    id: 'bk-manual-1',
    orderId: 'manual-a',
    sportSlug: 'cricket',
    courtId: 'cricket-1',
    date: '2026-11-28',
    status: 'paid',
    amountPaise: 100000,
    paidPaise: 100000,
    customerName: 'Sathik',
  },
  {
    id: 'bk-online-2',
    orderId: 'order-2',
    sportSlug: 'football',
    courtId: 'football-1',
    date: '2026-11-29',
    status: 'pending',
    amountPaise: 80000,
    paidPaise: 30000,
    customerName: 'Anish',
  },
  {
    id: 'bk-online-3',
    orderId: 'order-3',
    sportSlug: 'cricket',
    courtId: 'cricket-2',
    date: '2026-11-30',
    status: 'cancelled',
    amountPaise: 60000,
    paidPaise: 0,
    customerName: 'Anish',
  },
]

describe('player ledger filters', () => {
  it('marks manual counter bookings by id or order prefix', () => {
    expect(bookingSource(bookings[0])).toBe('manual')
    expect(bookingSource(bookings[1])).toBe('online')
  })

  it('never counts cancelled or refunded rows as due', () => {
    expect(bookingDuePaise(bookings[1])).toBe(50000)
    expect(bookingDuePaise(bookings[2])).toBe(0)
  })

  it('filters by status, source, sport and date range together', () => {
    expect(filterPlayerBookings(bookings, { status: 'due', source: 'online' })).toHaveLength(1)
    expect(filterPlayerBookings(bookings, { sport: 'cricket' })).toHaveLength(2)
    expect(filterPlayerBookings(bookings, { from: '2026-11-29', to: '2026-11-29' })).toHaveLength(1)
    expect(filterPlayerBookings(bookings, { status: 'cancelled' })[0].id).toBe('bk-online-3')
  })

  it('searches ids, courts and customer names', () => {
    expect(filterPlayerBookings(bookings, { query: 'cricket-2' })).toHaveLength(1)
    expect(filterPlayerBookings(bookings, { query: 'sathik' })).toHaveLength(1)
    expect(filterPlayerBookings(bookings, { query: 'nothing-here' })).toHaveLength(0)
  })

  it('filters payments by status and reference text', () => {
    const payments = [
      { id: 'pay-1', bookingId: 'bk-1', status: 'captured', method: 'upi', razorpayPaymentId: 'rzp_a' },
      { id: 'pay-2', bookingId: 'bk-2', status: 'failed', method: 'card', razorpayPaymentId: 'rzp_b' },
    ]
    expect(filterPlayerPayments(payments, { status: 'captured' })).toHaveLength(1)
    expect(filterPlayerPayments(payments, { query: 'rzp_b' })[0].id).toBe('pay-2')
  })

  it('clamps pages and returns the visible slice', () => {
    expect(pageCount(0, 8)).toBe(1)
    expect(pageCount(41, 8)).toBe(6)
    const page = paginate(bookings, 9, 2)
    expect(page.page).toBe(2)
    expect(page.items).toHaveLength(1)
    expect(page.start).toBe(3)
    expect(page.end).toBe(3)
    expect(paginate([], 4, 8)).toMatchObject({ page: 1, pages: 1, start: 0, end: 0 })
  })
})
