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

// Canned quote: four free slots, no catalog needed.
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
import { GET } from '@/app/api/super-admin/orders/route'
import { getBookingsByIds, getOrdersByDate, saveCounterRows, saveOrder } from '@/data/site'

// Each test books its own slots: the mock store lives for the whole
// file, so shared slots would make the next sale "taken".
const slotsFor = (tag) => [
  { courtId: `${tag}-court-1`, slotStart: '07:00' },
  { courtId: `${tag}-court-1`, slotStart: '08:00' },
  { courtId: `${tag}-court-2`, slotStart: '07:00' },
  { courtId: `${tag}-court-2`, slotStart: '08:00' },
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

describe('counter sale is ONE order', () => {
  beforeEach(async () => {
    for (const o of await getOrdersByDate('2099-10-30')) await saveOrder({ ...o, id: `__gone__${o.id}` })
  })

  it('writes one order row holding every slot', async () => {
    const res = await post({
      customerName: 'Sathik',
      phone: '9000000001',
      sport: 'cricket-football',
      date: '2099-10-30',
      method: 'cash',
      key: `cart-${Date.now().toString(36)}-z`,
      slots: slotsFor('oz1'),
    })
    expect(res.status).toBe(201)
    const data = await res.json()

    // ONE order row for the whole sale, with all four slots inside it.
    const rows = (await getOrdersByDate('2099-10-30')).filter((o) => o.customerName === 'Sathik')
    expect(rows).toHaveLength(1)
    const order = rows[0]
    expect(order.id).toBe(data.orderId)
    expect(order.source).toBe('counter')
    expect(order.customerName).toBe('Sathik')
    expect(order.date).toBe('2099-10-30')
    expect(order.lines).toHaveLength(4)
    expect(order.amountPaise).toBe(data.total)
    expect(order.paidPaise).toBe(data.total)

    // Four bookings, all pointing at that ONE order.
    const made = await getBookingsByIds(data.bookingIds)
    expect(made).toHaveLength(4)
    expect(new Set(made.map((b) => b.id))).toEqual(new Set(data.bookingIds))
  })

  it('lists the sale as ONE entry for staff', async () => {
    await post({
      customerName: 'Salman List',
      phone: '9000000001',
      sport: 'cricket-football',
      date: '2099-10-30',
      method: 'cash',
      key: `cart-${Date.now().toString(36)}-y`,
      slots: slotsFor('oz2'),
    })
    const res = await GET(new Request('http://test/api/super-admin/orders?date=2099-10-30&tab=active&page=1'))
    expect(res.status).toBe(200)
    const { getOrdersByDate } = await import('@/data/site')
    const mine = (await getOrdersByDate('2099-10-30')).filter((o) => o.customerName === 'Salman List')
    expect(mine.length).toBe(1)
    const data = await res.json()
    const entry = data.items.find((o) => o.customerName === 'Salman List')
    expect(entry).toBeDefined()
    expect(entry.slots).toBe(4)
    expect(entry.status).toBe('paid')
    expect(entry.total).toBe(360000)
  })

  it('leaves no order behind when the sale is refused', async () => {
    // Same slots twice: the second sale is taken.
    const body = {
      customerName: 'Salman Refused',
      phone: '9000000002',
      sport: 'cricket-football',
      date: '2099-10-30',
      method: 'cash',
      key: `cart-${Date.now().toString(36)}-x`,
      slots: slotsFor('oz3'),
    }
    const first = await post(body)
    expect(first.status).toBe(201)
    const { getOrdersByDate } = await import('@/data/site')
    const before = (await getOrdersByDate('2099-10-30')).filter((o) => o.customerName === 'Salman Refused').length
    const second = await post({ ...body, key: `cart-${Date.now().toString(36)}-w` })
    expect(second.status).toBe(409)
    // The refused sale added no order row.
    const after = (await getOrdersByDate('2099-10-30')).filter((o) => o.customerName === 'Salman Refused').length
    expect(after).toBe(before)
  })

  it('refuses a phone that is not exactly ten digits', async () => {
    const base = {
      customerName: 'Phone Guard',
      sport: 'cricket-football',
      date: '2099-10-31',
      method: 'cash',
      slots: slotsFor('ozp'),
    }
    const short = await post({ ...base, phone: '900000001', key: `cart-${Date.now().toString(36)}-p1` })
    expect(short.status).toBe(422)
    const long = await post({ ...base, phone: '90000000011', key: `cart-${Date.now().toString(36)}-p2` })
    expect(long.status).toBe(422)
    const letters = await post({ ...base, phone: 'abcdefghij', key: `cart-${Date.now().toString(36)}-p3` })
    expect(letters.status).toBe(422)
    const ok = await post({ ...base, phone: '9000000001', key: `cart-${Date.now().toString(36)}-p4` })
    expect(ok.status).toBe(201)
  })

  it('finds a sale by phone even when it has no order row', async () => {
    // An old sale: bookings + payments, no `orders` row (as in the live
    // database before orders were stored). Phone search must still find it.
    const phone = '+919000000099'
    const bid = 'ph-b1'
    await saveCounterRows(
      [
        {
          id: bid,
          userPhone: phone,
          customerName: 'Old Sale',
          sportSlug: 'cricket-football',
          date: '2099-08-16',
          courtId: 'ph-court-1',
          slotStart: '07:00',
          slotEnd: '08:00',
          status: 'paid',
          amountPaise: 50000,
          advancePaise: 10000,
          paidPaise: 50000,
          paymentMode: 'full',
          createdAt: '2026-11-27T10:00:00.000Z',
        },
      ],
      [
        {
          id: 'ph-p1',
          bookingId: bid,
          orderId: 'order_OLD_NO_ROW',
          razorpayPaymentId: 'pay_PH1',
          amountPaise: 50000,
          currency: 'INR',
          status: 'captured',
          method: 'cash',
          createdAt: '2026-11-27T10:00:00.000Z',
        },
      ],
    )
    const res = await GET(new Request('http://test/api/super-admin/orders?phone=9000000099&tab=active&page=1'))
    expect(res.status).toBe(200)
    const data = await res.json()
    const found = data.items.filter((o) => o.id === 'order_OLD_NO_ROW')
    expect(found).toHaveLength(1)
    expect(found[0].customerName).toBe('Old Sale')
    expect(found[0].total).toBe(50000)
  })

  it('finds a sale by the last four digits, or by the customer name', async () => {
    // Counter reality: staff get "…0099" or "Old Sale", never the full
    // number. Both must land on the same sale.
    const byTail = await GET(new Request('http://test/api/super-admin/orders?q=0099&tab=active&page=1'))
    expect(byTail.status).toBe(200)
    const tail = await byTail.json()
    expect(tail.items.filter((o) => o.id === 'order_OLD_NO_ROW')).toHaveLength(1)

    const byName = await GET(new Request('http://test/api/super-admin/orders?q=old%20sale&tab=active&page=1'))
    expect(byName.status).toBe(200)
    const name = await byName.json()
    expect(name.items.filter((o) => o.id === 'order_OLD_NO_ROW')).toHaveLength(1)
  })

  it('searches from a single digit or a single letter', async () => {
    // One key press is enough to start a counter search.
    const oneDigit = await GET(new Request('http://test/api/super-admin/orders?q=0&tab=active&page=1'))
    expect(oneDigit.status).toBe(200)
    const digits = await oneDigit.json()
    expect(digits.items.filter((o) => o.id === 'order_OLD_NO_ROW')).toHaveLength(1)

    const oneLetter = await GET(new Request('http://test/api/super-admin/orders?q=O&tab=active&page=1'))
    expect(oneLetter.status).toBe(200)
    const letter = await oneLetter.json()
    expect(letter.items.filter((o) => o.id === 'order_OLD_NO_ROW')).toHaveLength(1)
  })
})
