import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  atlasBookings: [],
  holds: [],
  queries: [],
}))

vi.mock('@/data/site', () => ({
  getSports: async () => [
    {
      slug: 'cricket-football',
      operatingHours: { open: '06:00', close: '23:00' },
      slotLengthMinutes: 30,
      advancePercent: null,
      basePricePaise: 80000,
      peakStart: null,
      peakEnd: null,
      peakPricePaise: null,
    },
  ],
  getCourts: async () => [
    {
      id: 'ctf-1',
      sportId: 'cricket-football',
      basePricePaise: null,
      advancePercent: null,
      slotLengthMinutes: null,
      peakPricePaise: null,
    },
  ],
  getSettings: async () => ({
    bookingWindowDays: 7,
    defaultAdvancePercent: 30,
    defaultSlotLengthMinutes: 30,
  }),
  getClosures: async () => [],
}))

vi.mock('@/lib/db', () => {
  function matches(doc, query = {}) {
    return Object.entries(query).every(([key, cond]) => {
      if (cond && typeof cond === 'object' && !(cond instanceof Date)) {
        if ('$in' in cond) return cond.$in.includes(doc[key])
        if ('$ne' in cond) return doc[key] !== cond.$ne
        if ('$gt' in cond) {
          const a = doc[key] instanceof Date ? doc[key].getTime() : new Date(doc[key]).getTime()
          const b = cond.$gt instanceof Date ? cond.$gt.getTime() : new Date(cond.$gt).getTime()
          return a > b
        }
      }
      return doc[key] === cond
    })
  }
  return {
    getDb: async () => ({
      collection(name) {
        return {
          find(query = {}) {
            state.queries.push({ name, query })
            const rows =
              name === 'bookings' ? state.atlasBookings : name === 'slotHolds' ? state.holds : []
            return { toArray: async () => rows.filter((r) => matches(r, query)) }
          },
        }
      },
    }),
    toPlain: (d) => d,
  }
})

import { quoteBooking } from '@/lib/quote.js'
import { bookings } from '@/data/mock/booking/bookings.js'
import { addDays, venueToday } from '@/lib/venue-time.js'

function futureDate() {
  return addDays(venueToday(), 1)
}

function mockBooking(overrides) {
  return {
    id: 'bk-mock',
    userPhone: '+919000000001',
    customerName: 'Quote Test',
    sportSlug: 'cricket-football',
    date: futureDate(),
    courtId: 'ctf-1',
    slotStart: '07:00',
    slotEnd: '07:30',
    status: 'pending',
    amountPaise: 80000,
    advancePaise: 24000,
    paidPaise: 0,
    paymentMode: 'advance',
    createdAt: '2099-01-01T00:00:00.000Z',
    ...overrides,
  }
}

beforeEach(() => {
  bookings.length = 0
  state.atlasBookings.length = 0
  state.holds.length = 0
  state.queries.length = 0
  process.env.DATA_PROVIDER = 'mock'
})

describe('quoteBooking ignores the order being revalidated', () => {
  it('does not treat its own pending booking as taken (mock)', async () => {
    const date = futureDate()
    bookings.push(mockBooking({ id: 'bk-own', date, orderId: 'order_OWN' }))
    const quote = await quoteBooking({
      sportSlug: 'cricket-football',
      date,
      slots: [{ courtId: 'ctf-1', slotStart: '07:00' }],
      ignoreOrderId: 'order_OWN',
    })
    expect(quote.totalPaise).toBe(80000)
    expect(quote.advancePaise).toBe(24000)
    expect(quote.lines[0]).toMatchObject({
      courtId: 'ctf-1',
      slotStart: '07:00',
      slotEnd: '07:30',
      pricePaise: 80000,
      advancePercent: 30,
    })
  })

  it('still treats its own slot as taken when no ignoreOrderId is supplied', async () => {
    const date = futureDate()
    bookings.push(mockBooking({ id: 'bk-own', date, orderId: 'order_OWN' }))
    await expect(
      quoteBooking({
        sportSlug: 'cricket-football',
        date,
        slots: [{ courtId: 'ctf-1', slotStart: '07:00' }],
      }),
    ).rejects.toMatchObject({ code: 'taken', status: 409, slot: 'ctf-1|07:00' })
  })

  it('ignores own paid bookings but not another order or other starts (mock)', async () => {
    const date = futureDate()
    bookings.push(
      mockBooking({ id: 'bk-own-paid', date, slotStart: '09:00', status: 'paid', orderId: 'order_OWN' }),
      mockBooking({ id: 'bk-other', date, slotStart: '08:00', status: 'pending', orderId: 'order_OTHER' }),
    )
    const quote = await quoteBooking({
      sportSlug: 'cricket-football',
      date,
      slots: [{ courtId: 'ctf-1', slotStart: '09:00' }],
      ignoreOrderId: 'order_OWN',
    })
    expect(quote.totalPaise).toBe(80000)
    await expect(
      quoteBooking({
        sportSlug: 'cricket-football',
        date,
        slots: [{ courtId: 'ctf-1', slotStart: '08:00' }],
        ignoreOrderId: 'order_OWN',
      }),
    ).rejects.toMatchObject({ code: 'taken', status: 409, slot: 'ctf-1|08:00' })
  })

  it('adds orderId $ne filters on Atlas and excludes only its own rows', async () => {
    process.env.DATA_PROVIDER = 'atlas'
    const date = futureDate()
    state.atlasBookings.push(
      {
        _id: 'bk-own',
        courtId: 'ctf-1',
        date,
        slotStart: '07:00',
        status: 'pending',
        orderId: 'order_OWN',
      },
      {
        _id: 'bk-other',
        courtId: 'ctf-1',
        date,
        slotStart: '08:00',
        status: 'paid',
        orderId: 'order_OTHER',
      },
    )
    state.holds.push(
      {
        _id: 'h-own',
        courtId: 'ctf-1',
        date,
        slotStart: '07:00',
        orderId: 'order_OWN',
        expiresAt: new Date(Date.now() + 60000),
      },
      {
        _id: 'h-other',
        courtId: 'ctf-1',
        date,
        slotStart: '09:00',
        orderId: 'order_OTHER',
        expiresAt: new Date(Date.now() + 60000),
      },
    )

    const quote = await quoteBooking({
      sportSlug: 'cricket-football',
      date,
      slots: [{ courtId: 'ctf-1', slotStart: '07:00' }],
      ignoreOrderId: 'order_OWN',
    })
    expect(quote.totalPaise).toBe(80000)

    const bookingsQuery = state.queries.find((q) => q.name === 'bookings')
    const holdsQuery = state.queries.find((q) => q.name === 'slotHolds')
    expect(bookingsQuery?.query.orderId).toEqual({ $ne: 'order_OWN' })
    expect(holdsQuery?.query.orderId).toEqual({ $ne: 'order_OWN' })

    // Another order's paid booking still blocks the slot.
    await expect(
      quoteBooking({
        sportSlug: 'cricket-football',
        date,
        slots: [{ courtId: 'ctf-1', slotStart: '08:00' }],
        ignoreOrderId: 'order_OWN',
      }),
    ).rejects.toMatchObject({ code: 'taken', status: 409, slot: 'ctf-1|08:00' })

    // Another order's hold still blocks the slot.
    await expect(
      quoteBooking({
        sportSlug: 'cricket-football',
        date,
        slots: [{ courtId: 'ctf-1', slotStart: '09:00' }],
        ignoreOrderId: 'order_OWN',
      }),
    ).rejects.toMatchObject({ code: 'taken', status: 409, slot: 'ctf-1|09:00' })

    // Without ignoreOrderId, our own booking is taken again.
    await expect(
      quoteBooking({
        sportSlug: 'cricket-football',
        date,
        slots: [{ courtId: 'ctf-1', slotStart: '07:00' }],
      }),
    ).rejects.toMatchObject({ code: 'taken', status: 409, slot: 'ctf-1|07:00' })
  })
})
