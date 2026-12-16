import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name) => (name === 'saif_access' ? { value: 'sess' } : undefined),
  }),
}))

vi.mock('@/lib/auth.js', () => ({
  sessionUser: async () => ({ user: { email: 'owner@saif', username: 'owner', id: 'u1' }, role: 'super-admin' }),
}))

import { GET as listBookings } from '@/app/api/super-admin/bookings/route'
import { GET as listOrders } from '@/app/api/super-admin/orders/route'
import { getBookingsByDate, getBookingsByIds, getOrdersByDate, saveCounterRows, saveOrder } from '@/data/site'

const DATE = '2099-08-15'

async function seedSale(orderId, prefix = 'cg', date = DATE) {
  const mk = (id, court, start) => ({
    id,
    userPhone: '+919000000007',
    customerName: 'Console Group',
    sportSlug: 'cricket-football',
    date,
    courtId: court,
    slotStart: start,
    slotEnd: '08:00',
    status: 'paid',
    amountPaise: 50000,
    advancePaise: 10000,
    paidPaise: 50000,
    paymentMode: 'full',
    orderId,
    createdAt: '2026-11-27T10:00:00.000Z',
  })
  const bookingDocs = [
    mk(`${prefix}-b1`, `${prefix}-court-1`, '07:00'),
    mk(`${prefix}-b2`, `${prefix}-court-1`, '08:00'),
    mk(`${prefix}-b3`, `${prefix}-court-2`, '07:00'),
  ]
  const paymentDocs = bookingDocs.map((b, i) => ({
    id: `${prefix}-p${i + 1}`,
    bookingId: b.id,
    orderId,
    razorpayPaymentId: `pay_${prefix.toUpperCase()}${i + 1}`,
    amountPaise: 50000,
    currency: 'INR',
    status: 'captured',
    method: 'cash',
    createdAt: '2026-11-27T10:00:00.000Z',
  }))
  // Seeded through the doorway, so the store the route reads is the same
  // one the test wrote to.
  await saveCounterRows(bookingDocs, paymentDocs)
  await saveOrder({
    id: orderId,
    source: 'counter',
    userPhone: '+919000000007',
    customerName: 'Console Group',
    sportSlug: 'cricket-football',
    date,
    mode: 'full',
    method: 'cash',
    amountPaise: 150000,
    paidPaise: 150000,
    status: 'created',
    lines: [],
    createdAt: '2026-11-27T10:00:00.000Z',
  })
}

async function seedClosed(orderId, prefix, status) {
  const booking = {
    id: `${prefix}-b1`,
    userPhone: '+919000000008',
    customerName: 'Closed Sale',
    sportSlug: 'cricket-football',
    date: DATE,
    courtId: `${prefix}-court-1`,
    slotStart: '09:00',
    slotEnd: '10:00',
    status,
    amountPaise: 50000,
    advancePaise: 50000,
    paidPaise: 50000,
    paymentMode: 'full',
    orderId,
    createdAt: '2026-11-27T11:00:00.000Z',
  }
  await saveCounterRows(
    [booking],
    [
      {
        id: `${prefix}-p1`,
        bookingId: booking.id,
        orderId,
        razorpayPaymentId: `pay_${prefix.toUpperCase()}`,
        amountPaise: 50000,
        currency: 'INR',
        status: 'captured',
        method: 'cash',
        createdAt: '2026-11-27T11:00:00.000Z',
      },
    ],
  )
  await saveOrder({
    id: orderId,
    source: 'counter',
    userPhone: '+919000000008',
    customerName: 'Closed Sale',
    sportSlug: 'cricket-football',
    date: DATE,
    mode: 'full',
    method: 'cash',
    amountPaise: 50000,
    paidPaise: 50000,
    status: 'created',
    lines: [],
    createdAt: '2026-11-27T11:00:00.000Z',
  })
}

async function seedPending(orderId, prefix, date, createdAt = '2026-11-27T10:00:00.000Z') {
  const booking = {
    id: `${prefix}-b1`,
    userPhone: '+919000000009',
    customerName: 'Pending Sale',
    sportSlug: 'cricket-football',
    date,
    courtId: `${prefix}-court-1`,
    slotStart: '10:00',
    slotEnd: '11:00',
    status: 'pending',
    amountPaise: 50000,
    advancePaise: 10000,
    paidPaise: 10000,
    paymentMode: 'advance',
    orderId,
    createdAt,
  }
  await saveCounterRows(
    [booking],
    [
      {
        id: `${prefix}-p1`,
        bookingId: booking.id,
        orderId,
        razorpayPaymentId: `pay_${prefix.toUpperCase()}`,
        amountPaise: 10000,
        currency: 'INR',
        status: 'captured',
        method: 'online',
        createdAt,
      },
    ],
  )
  await saveOrder({
    id: orderId,
    source: 'app',
    userPhone: '+919000000009',
    customerName: 'Pending Sale',
    sportSlug: 'cricket-football',
    date,
    mode: 'advance',
    method: null,
    amountPaise: 50000,
    paidPaise: 10000,
    status: 'created',
    lines: [],
    createdAt,
  })
}

async function clearStore() {
  const orderDocs = await getOrdersByDate(DATE)
  for (const o of orderDocs) await saveOrder({ ...o, id: `__gone__${o.id}` })
}

describe('staff booking and order lists', () => {
  beforeEach(async () => {
    await clearStore()
  })

  it('lists a three-slot sale as ONE order for staff', async () => {
    await seedSale('cg-order-1', 'cg')
    const res = await listOrders(new Request(`http://test/api/super-admin/orders?date=${DATE}&tab=active&page=1`))
    expect(res.status).toBe(200)
    const data = await res.json()
    const mine = data.items.filter((o) => o.id === 'cg-order-1')
    expect(mine).toHaveLength(1)
    expect(mine[0].slots).toBe(3)
    expect(mine[0].status).toBe('paid')
    expect(mine[0].total).toBe(150000)
  })

  it('keeps one sale together when a balance payment uses another order id', async () => {
    const BALANCE_DATE = '2099-08-16'
    await seedSale('cg-balance-sale', 'cgb', BALANCE_DATE)
    const { payments } = await import('@/data/mock/booking/payments.js')
    // A top-up/balance order has its own gateway order id. It must not
    // re-group the slot it is paying for into a second staff card.
    payments.unshift({
      id: 'cgb-balance-p1',
      bookingId: 'cgb-b1',
      orderId: 'cg-balance-topup',
      razorpayPaymentId: 'pay_CGB_BALANCE',
      amountPaise: 40000,
      currency: 'INR',
      status: 'created',
      method: 'upi',
      createdAt: '2026-11-27T10:05:00.000Z',
    })
    const res = await listOrders(
      new Request(`http://test/api/super-admin/orders?date=${BALANCE_DATE}&tab=active&page=1`),
    )
    expect(res.status).toBe(200)
    const data = await res.json()
    const mine = data.items.filter((o) => o.id === 'cg-balance-sale')
    expect(mine).toHaveLength(1)
    expect(mine[0].slots).toBe(3)
  })

  it('keeps the raw per-slot list for per-slot tools', async () => {
    await seedSale('cg2-order-1', 'cg2')
    const res = await listBookings(new Request(`http://test/api/super-admin/bookings?date=${DATE}&tab=completed&page=1`))
    expect(res.status).toBe(200)
    const data = await res.json()
    // The raw list is one row per slot — that is the per-slot tool.
    const mine = data.items.filter((b) => b.id.startsWith('cg2-'))
    expect(mine).toHaveLength(3)
    expect(mine.map((b) => b.id)).toContain('cg2-b1')
    expect((await getBookingsByIds(['cg2-b1'])).length).toBe(1)
  })

  it('gives every status its own category, count and filter', async () => {
    await seedSale('cat-paid-1', 'catp')
    await seedClosed('cat-cancel-1', 'catc', 'cancelled')
    await seedClosed('cat-refund-1', 'catr', 'refund-done')

    const allRes = await listOrders(new Request(`http://test/api/super-admin/orders?date=${DATE}&status=all&page=1`))
    expect(allRes.status).toBe(200)
    const all = await allRes.json()
    expect(all.counts.paid).toBeGreaterThanOrEqual(1)
    expect(all.counts.cancelled).toBeGreaterThanOrEqual(1)
    expect(all.counts.refundDone).toBeGreaterThanOrEqual(1)
    // Every fixture of this test is dated in the future, so the live ones
    // are exactly the ongoing ones: paid + pending.
    expect(all.counts.ongoing).toBe(all.counts.paid + all.counts.pending)
    expect(all.counts.all).toBeGreaterThanOrEqual(all.counts.ongoing)

    const cancelled = await (
      await listOrders(new Request(`http://test/api/super-admin/orders?date=${DATE}&status=cancelled&page=1`))
    ).json()
    const cancelledIds = cancelled.items.map((o) => o.id)
    expect(cancelledIds).toContain('cat-cancel-1')
    expect(cancelledIds).not.toContain('cat-paid-1')
    expect(cancelledIds).not.toContain('cat-refund-1')

    const refunded = await (
      await listOrders(new Request(`http://test/api/super-admin/orders?date=${DATE}&status=refund-done&page=1`))
    ).json()
    expect(refunded.items.map((o) => o.id)).toContain('cat-refund-1')
    expect(refunded.items.map((o) => o.id)).not.toContain('cat-cancel-1')

    const ongoing = await (
      await listOrders(new Request(`http://test/api/super-admin/orders?date=${DATE}&status=ongoing&page=1`))
    ).json()
    expect(ongoing.items.map((o) => o.id)).toContain('cat-paid-1')
    expect(ongoing.items.map((o) => o.id)).not.toContain('cat-cancel-1')
    expect(ongoing.items.map((o) => o.id)).not.toContain('cat-refund-1')
  })

  it('keeps a settled booking of a past day out of the ongoing list', async () => {
    // The play is over: the order is Paid, not Ongoing. It must not sit
    // in the counter's ongoing list for ever.
    const PAST = '2001-04-02'
    await seedSale('old-settled-1', 'old', PAST)
    const ongoing = await (
      await listOrders(new Request(`http://test/api/super-admin/orders?date=${PAST}&status=ongoing&page=1`))
    ).json()
    expect(ongoing.items.map((o) => o.id)).not.toContain('old-settled-1')

    const paid = await (
      await listOrders(new Request(`http://test/api/super-admin/orders?date=${PAST}&status=paid&page=1`))
    ).json()
    expect(paid.items.map((o) => o.id)).toContain('old-settled-1')
    expect(paid.items[0].status).toBe('paid')
  })

  it('lists every pending order across all dates, oldest date first, ignoring the selected day', async () => {
    await seedPending('pa-later', 'pal', '2099-08-18', '2026-11-27T12:00:00.000Z')
    await seedPending('pa-earlier', 'pae', '2099-08-17', '2026-11-27T11:00:00.000Z')
    await seedSale('pa-paid', 'pap', '2099-08-17')

    const res = await listOrders(new Request('http://test/api/super-admin/orders?status=pending-all&page=1'))
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.items.map((o) => o.id)).toEqual(['pa-earlier', 'pa-later'])
    expect(data.total).toBe(2)
    expect(data.items.every((o) => o.status === 'pending')).toBe(true)

    // A day in the query still does not narrow the all-pending list, while
    // the day's own counts stay attached for the date tabs.
    const dayRes = await listOrders(
      new Request(`http://test/api/super-admin/orders?date=${DATE}&status=pending-all&page=1`),
    )
    expect(dayRes.status).toBe(200)
    const dayData = await dayRes.json()
    expect(dayData.items.map((o) => o.id)).toEqual(['pa-earlier', 'pa-later'])
    expect(dayData.counts.pending).toBe(0)
  })
})
