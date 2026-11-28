import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name) => (name === 'saif_access' ? { value: 'sess' } : undefined),
  }),
}))

vi.mock('@/lib/auth.js', () => ({
  sessionUser: async () => ({ user: { email: 'owner@saif', username: 'owner', id: 'u1' }, role: 'super-admin' }),
}))

vi.mock('@/lib/csrf.js', () => ({
  verifyCsrf: () => true,
}))

vi.mock('@/lib/unpaid.js', () => ({
  releaseUnpaidExpired: async () => 0,
}))

// Canned quote: four free slots, no catalog needed. The route's own
// clash check + locks + idempotency still run for real.
vi.mock('@/lib/quote.js', () => ({
  quoteBooking: async ({ slots }) => ({
    lines: slots.map((s) => ({
      courtId: s.courtId,
      slotStart: s.slotStart,
      slotEnd: '08:00',
      pricePaise: 90000,
      advancePercent: 20,
    })),
    totalPaise: 90000 * slots.length,
  }),
}))

import { POST } from '@/app/api/super-admin/bookings/manual/route'
import { getBookingsByIds } from '@/data/site'
import { bookings } from '@/data/mock/booking/bookings.js'
import { payments } from '@/data/mock/booking/payments.js'

const SLOTS = [
  { courtId: 'route-court-1', slotStart: '07:00' },
  { courtId: 'route-court-1', slotStart: '08:00' },
  { courtId: 'route-court-2', slotStart: '07:00' },
  { courtId: 'route-court-2', slotStart: '08:00' },
]

function post(body) {
  return POST(
    new Request('http://test/api/super-admin/bookings/manual', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  )
}

describe('manual route: one cart, one order', () => {
  beforeEach(() => {
    bookings.length = 0
    payments.length = 0
  })

  it('mints exactly one order id for four slots confirmed at once', async () => {
    const key = `cart-${Date.now().toString(36)}-a`
    const body = {
      customerName: 'Ashfaq Khan',
      phone: '9000000001',
      sport: 'cricket-football',
      date: '2099-06-15',
      method: 'cash',
      key,
      slots: SLOTS,
    }
    const res = await post(body)
    expect(res.status).toBe(201)
    const data = await res.json()
    expect(data.bookingIds).toHaveLength(4)
    // Every booking of the batch carries the same order id.
    const made = await getBookingsByIds(data.bookingIds)
    expect(made).toHaveLength(4)
    expect(new Set(made.map((b) => b.orderId))).toEqual(new Set([data.orderId]))
  })

  it('replays the stored order when the same cart submits again', async () => {
    const key = `cart-${Date.now().toString(36)}-b`
    const body = {
      customerName: 'Ashfaq Khan',
      phone: '9000000001',
      sport: 'cricket-football',
      date: '2099-06-16',
      method: 'gpay',
      key,
      slots: SLOTS,
    }
    const first = await post(body)
    expect(first.status).toBe(201)
    const one = await first.json()
    const second = await post(body)
    expect(second.status).toBe(200)
    const two = await second.json()
    expect(two.deduped).toBe(true)
    expect(two.orderId).toBe(one.orderId)
    // No second batch written: still four bookings for that order.
    const made = await getBookingsByIds(one.bookingIds)
    expect(made).toHaveLength(4)
  })

  it('refuses an overlapping fresh cart without writing anything', async () => {
    const first = await post({
      customerName: 'Ashfaq Khan',
      phone: '9000000001',
      sport: 'cricket-football',
      date: '2099-06-17',
      method: 'cash',
      key: `cart-${Date.now().toString(36)}-c1`,
      slots: SLOTS,
    })
    expect(first.status).toBe(201)
    const one = await first.json()
    const clash = await post({
      customerName: 'Ashfaq Khan',
      phone: '9000000001',
      sport: 'cricket-football',
      date: '2099-06-17',
      method: 'cash',
      key: `cart-${Date.now().toString(36)}-c2`,
      slots: [SLOTS[0]],
    })
    expect(clash.status).toBe(409)
    const made = await getBookingsByIds(one.bookingIds)
    expect(made).toHaveLength(4)
  })
})
