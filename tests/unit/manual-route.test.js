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

import { GET as lookup, POST } from '@/app/api/super-admin/bookings/manual/route'
import { getBookingsByIds } from '@/data/site'
import { bookings } from '@/data/mock/booking/bookings.js'
import { payments } from '@/data/mock/booking/payments.js'
import { extraCharges } from '@/data/mock/booking/extra-charges.js'
import { orders } from '@/data/mock/booking/orders.js'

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
    extraCharges.length = 0
    orders.length = 0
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

  it('tells the counter whether a phone belongs to a player', async () => {
    const player = await lookup(new Request('http://test/api/super-admin/bookings/manual?phone=9999999999'))
    expect(player.status).toBe(200)
    const p = await player.json()
    expect(p.registered).toBe(true)
    expect(p.name).toBe('Demo Player')

    const walkin = await lookup(new Request('http://test/api/super-admin/bookings/manual?phone=9000000001'))
    expect(walkin.status).toBe(200)
    expect((await walkin.json()).registered).toBe(false)

    const bad = await lookup(new Request('http://test/api/super-admin/bookings/manual?phone=123'))
    expect(bad.status).toBe(422)
  })

  it('uses the registered account name and ignores the typed name', async () => {
    const typed = await post({
      customerName: 'Someone Else',
      phone: '9999999999',
      sport: 'cricket-football',
      date: '2099-07-05',
      method: 'cash',
      key: `cart-${Date.now().toString(36)}-h1`,
      slots: [SLOTS[0]],
    })
    expect(typed.status).toBe(201)
    const one = await typed.json()
    const order = orders.find((o) => o.id === one.orderId)
    expect(order?.customerName).toBe('Demo Player')
    const made = await getBookingsByIds(one.bookingIds)
    expect(made[0]?.customerName).toBe('Demo Player')

    // An empty typed name is fine for a registered player.
    const blank = await post({
      customerName: '',
      phone: '9999999999',
      sport: 'cricket-football',
      date: '2099-07-06',
      method: 'cash',
      key: `cart-${Date.now().toString(36)}-h2`,
      slots: [SLOTS[0]],
    })
    expect(blank.status).toBe(201)
  })

  it('still requires a name for a new walk-in', async () => {
    const blank = await post({
      customerName: '',
      phone: '9000000001',
      sport: 'cricket-football',
      date: '2099-07-07',
      method: 'cash',
      key: `cart-${Date.now().toString(36)}-h3`,
      slots: [SLOTS[0]],
    })
    expect(blank.status).toBe(422)
    expect((await blank.json()).field).toBe('customerName')
    expect(bookings).toHaveLength(0)
  })

  it('writes a counter extra in exactly the order-level extra shape', async () => {
    const key = `cart-${Date.now().toString(36)}-d`
    const res = await post({
      customerName: 'Registered Player',
      phone: '9999999999',
      sport: 'cricket-football',
      date: '2099-07-01',
      method: 'gpay',
      key,
      slots: SLOTS,
      extras: [
        { label: 'Borrowed Bat', amountPaise: 20000, paymentMode: 'pending' },
        { label: 'Balls', amountPaise: 5000, paymentMode: 'online' },
      ],
    })
    expect(res.status).toBe(201)
    const data = await res.json()
    expect(data.total).toBe(360000)
    expect(data.extrasTotal).toBe(25000)
    expect(data.pendingTotal).toBe(20000)
    expect(data.paidNow).toBe(365000)
    expect(data.grandTotal).toBe(385000)

    // The order row stays slot-only; extras are separate lines.
    const order = orders.find((o) => o.id === data.orderId)
    expect(order).toBeDefined()
    expect(order.amountPaise).toBe(360000)
    expect(order.paidPaise).toBe(360000)
    expect(order.customerName).toBe('Demo Player')

    const charges = extraCharges.filter((c) => c.orderId === data.orderId)
    expect(charges).toHaveLength(2)
    const bat = charges.find((c) => c.label === 'Borrowed Bat')
    const balls = charges.find((c) => c.label === 'Balls')
    expect(bat).toMatchObject({
      bookingId: data.bookingIds[0],
      status: 'pending',
      paymentMode: 'pending',
      amountPaise: 20000,
      recordedBy: 'owner@saif',
    })
    expect(balls).toMatchObject({
      bookingId: data.bookingIds[0],
      status: 'paid',
      paymentMode: 'online',
      amountPaise: 5000,
    })

    // Pending: no money row. Paid: one captured row with chargeId, no
    // second order id — the same shape the staff charge form writes.
    expect(payments.filter((p) => p.chargeId === bat.id)).toHaveLength(0)
    const chargePay = payments.find((p) => p.chargeId === balls.id)
    expect(chargePay).toMatchObject({
      bookingId: data.bookingIds[0],
      chargeId: balls.id,
      amountPaise: 5000,
      status: 'captured',
      method: 'online',
    })
    expect(chargePay.orderId).toBeUndefined()
    expect(payments.filter((p) => p.orderId === data.orderId)).toHaveLength(4)

    // The first slot stays active in the money view while the extra is owed.
    const firstBooking = bookings.find((b) => b.id === data.bookingIds[0])
    expect(firstBooking.hasPendingCharges).toBe(true)
  })

  it('refuses pending extras for a walk-in, and mixed methods', async () => {
    const base = {
      customerName: 'New Walk-in',
      phone: '9000000001',
      sport: 'cricket-football',
      date: '2099-07-02',
      method: 'cash',
      slots: SLOTS,
    }
    const pending = await post({
      ...base,
      key: `cart-${Date.now().toString(36)}-e1`,
      extras: [{ label: 'Bat', amountPaise: 20000, paymentMode: 'pending' }],
    })
    expect(pending.status).toBe(422)
    expect((await pending.json()).code).toBe('no-account')
    expect(bookings).toHaveLength(0)
    expect(extraCharges).toHaveLength(0)

    const mixed = await post({
      ...base,
      key: `cart-${Date.now().toString(36)}-e2`,
      extras: [{ label: 'Bat', amountPaise: 20000, paymentMode: 'online' }],
    })
    expect(mixed.status).toBe(422)
    expect((await mixed.json()).code).toBe('extras-method')
    expect(bookings).toHaveLength(0)
  })

  it('collects a walk-in extra with the sale in one method', async () => {
    const res = await post({
      customerName: 'New Walk-in',
      phone: '9000000001',
      sport: 'cricket-football',
      date: '2099-07-03',
      method: 'cash',
      key: `cart-${Date.now().toString(36)}-f`,
      slots: SLOTS,
      extras: [{ label: 'Bat', amountPaise: 20000, paymentMode: 'cash' }],
    })
    expect(res.status).toBe(201)
    const data = await res.json()
    expect(data.paidNow).toBe(380000)
    expect(data.pendingTotal).toBe(0)
    const charge = extraCharges.find((c) => c.orderId === data.orderId)
    expect(charge?.status).toBe('paid')
    const chargePay = payments.find((p) => p.chargeId === charge?.id)
    expect(chargePay).toMatchObject({ method: 'cash', amountPaise: 20000, status: 'captured' })
    const firstBooking = bookings.find((b) => b.id === data.bookingIds[0])
    expect(firstBooking.hasPendingCharges).toBeUndefined()
  })

  it('replays the same extras and refuses a changed cart on the same key', async () => {
    const key = `cart-${Date.now().toString(36)}-g`
    const body = {
      customerName: 'Registered Player',
      phone: '9999999999',
      sport: 'cricket-football',
      date: '2099-07-04',
      method: 'gpay',
      key,
      slots: SLOTS,
      extras: [{ label: 'Bat', amountPaise: 20000, paymentMode: 'online' }],
    }
    const first = await post(body)
    expect(first.status).toBe(201)
    const one = await first.json()
    const replay = await post(body)
    expect(replay.status).toBe(200)
    const two = await replay.json()
    expect(two.deduped).toBe(true)
    expect(two.paidNow).toBe(380000)
    expect(extraCharges.filter((c) => c.orderId === one.orderId)).toHaveLength(1)

    const changed = await post({ ...body, extras: [{ label: 'Bat', amountPaise: 25000, paymentMode: 'online' }] })
    expect(changed.status).toBe(409)
    expect((await changed.json()).code).toBe('key-mismatch')
    expect(extraCharges.filter((c) => c.orderId === one.orderId)).toHaveLength(1)
  })
})
