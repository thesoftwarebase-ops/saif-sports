import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name) => (name === 'saif_access' ? { value: 'sess' } : undefined),
  }),
}))

vi.mock('@/lib/auth.js', () => ({
  sessionUser: async () => ({ user: { phone: '+919000000001' }, role: 'player' }),
}))

vi.mock('@/lib/csrf.js', () => ({ verifyCsrf: () => true }))
vi.mock('@/lib/unpaid.js', () => ({ releaseUnpaidExpired: async () => 0 }))
vi.mock('@/lib/audit.js', () => ({ logAudit: async () => {} }))
vi.mock('@/lib/payments.js', () => ({
  createOrder: async ({ amountPaise }) => ({ id: 'bal-test-order', amountPaise }),
}))

const PHONE = '+919000000001'
const ORDER = 'manual-test-order'
const bookings = [
  { _id: 'b1', userPhone: PHONE, status: 'paid', amountPaise: 120000, paidPaise: 120000, date: '2099-07-10', sportSlug: 'cricket-football', courtId: 'c1', slotStart: '08:00' },
  { _id: 'b2', userPhone: PHONE, status: 'paid', amountPaise: 120000, paidPaise: 120000, date: '2099-07-10', sportSlug: 'cricket-football', courtId: 'c1', slotStart: '09:00' },
  { _id: 'b3', userPhone: PHONE, status: 'cancelled', amountPaise: 120000, paidPaise: 120000, date: '2099-07-10', sportSlug: 'cricket-football', courtId: 'c1', slotStart: '10:00' },
  { _id: 'b4', userPhone: PHONE, orderId: 'order-owned', status: 'pending', amountPaise: 120000, paidPaise: 24000, date: '2099-07-11', sportSlug: 'cricket-football', courtId: 'c1', slotStart: '08:00' },
  { _id: 'legacy', userPhone: PHONE, status: 'pending', amountPaise: 120000, paidPaise: 24000, date: '2099-07-12', sportSlug: 'cricket-football', courtId: 'c1', slotStart: '08:00' },
]
const charges = [
  { _id: 'xc-bat', bookingId: 'b1', status: 'pending', paymentMode: 'pending', amountPaise: 60000 },
]
const inserted = []
const payments = [
  { bookingId: 'b1', orderId: ORDER, status: 'captured', createdAt: '2099-01-01T00:00:00.000Z' },
  { bookingId: 'b2', orderId: ORDER, status: 'captured', createdAt: '2099-01-01T00:00:00.000Z' },
  { bookingId: 'b3', orderId: ORDER, status: 'captured', createdAt: '2099-01-01T00:00:00.000Z' },
  { bookingId: 'b2', orderId: 'BALANCE-ORDER', status: 'captured', createdAt: '2099-01-02T00:00:00.000Z' },
]

function match(doc, query = {}) {
  return Object.entries(query).every(([key, value]) => {
    if (value && typeof value === 'object' && '$in' in value) {
      return value.$in.map(String).includes(String(doc[key]))
    }
    return doc[key] === value
  })
}

vi.mock('@/lib/db', () => ({
  getDb: async () => ({
    collection(name) {
      if (name === 'payments') {
        return {
          find: (q = {}) => ({ toArray: async () => payments.filter((p) => match(p, q)) }),
          updateMany: async () => ({ modifiedCount: 0 }),
          insertOne: async (doc) => {
            inserted.push(doc)
            return {}
          },
        }
      }
      if (name === 'bookings') {
        return {
          find: (q = {}) => ({ toArray: async () => bookings.filter((b) => match(b, q)) }),
          findOne: async (q = {}) => bookings.find((b) => match(b, q)) ?? null,
        }
      }
      if (name === 'extraCharges') {
        return {
          find: (q = {}) => ({ toArray: async () => charges.filter((c) => match(c, q)) }),
        }
      }
      return {}
    },
  }),
}))

vi.mock('@/data/site', () => ({
  getClosures: async () => [],
  getSports: async () => [{ slug: 'cricket-football' }],
  getCourts: async () => [{ id: 'c1', sportId: 'cricket-football' }],
}))

beforeAll(() => {
  process.env.DATA_PROVIDER = 'atlas'
})

beforeEach(() => {
  inserted.length = 0
})

function pay(body) {
  return new Request('http://test/api/payments/balance', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

describe('player balance pay with a cancelled slot', () => {
  it('collects the live booking + its pending charge and skips the cancelled slot', async () => {
    const { POST } = await import('@/app/api/payments/balance/route')
    const res = await POST(pay({ orderId: ORDER }))
    expect(res.status).toBe(201)
    const data = await res.json()
    expect(data.due).toBe(60000)
    expect(data.bookingIds).toEqual(['b1', 'b2'])
    // The cancelled slot is not in the fresh balance order; the bat charge is.
    const chargePay = inserted.find((p) => p.chargeId === 'xc-bat')
    expect(chargePay).toMatchObject({
      bookingId: 'b1',
      orderId: 'bal-test-order',
      amountPaise: 60000,
      status: 'created',
    })
    expect(inserted.some((p) => p.bookingId === 'b3')).toBe(false)
  })
})

describe('an order is paid as a whole', () => {
  it('refuses a single-booking payment for a booking linked to an order through payments', async () => {
    const { POST } = await import('@/app/api/payments/balance/route')
    const res = await POST(pay({ bookingId: 'b1' }))
    expect(res.status).toBe(422)
    expect((await res.json()).code).toBe('order-payment-required')
    expect(inserted).toHaveLength(0)
  })

  it('refuses a single-booking payment for a booking with a direct order id', async () => {
    const { POST } = await import('@/app/api/payments/balance/route')
    const res = await POST(pay({ bookingId: 'b4' }))
    expect(res.status).toBe(422)
    expect((await res.json()).code).toBe('order-payment-required')
    expect(inserted).toHaveLength(0)
  })

  it('refuses a balance-order id that names only one booking of a sale', async () => {
    const { POST } = await import('@/app/api/payments/balance/route')
    const res = await POST(pay({ orderId: 'BALANCE-ORDER' }))
    expect(res.status).toBe(422)
    expect((await res.json()).code).toBe('order-mismatch')
    expect(inserted).toHaveLength(0)
  })

  it('pays an order whose bookings carry the order id directly', async () => {
    const { POST } = await import('@/app/api/payments/balance/route')
    const res = await POST(pay({ orderId: 'order-owned' }))
    expect(res.status).toBe(201)
    const data = await res.json()
    expect(data.due).toBe(96000)
    expect(data.bookingIds).toEqual(['b4'])
    expect(inserted).toHaveLength(1)
    expect(inserted[0]).toMatchObject({ bookingId: 'b4', amountPaise: 96000, status: 'created' })
  })

  it('still pays a legacy booking that has no parent order', async () => {
    const { POST } = await import('@/app/api/payments/balance/route')
    const res = await POST(pay({ bookingId: 'legacy' }))
    expect(res.status).toBe(201)
    const data = await res.json()
    expect(data.due).toBe(96000)
    expect(data.bookingIds).toEqual(['legacy'])
    expect(inserted).toHaveLength(1)
    expect(inserted[0]).toMatchObject({ bookingId: 'legacy', amountPaise: 96000, status: 'created' })
  })
})
