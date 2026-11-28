import { beforeAll, describe, expect, it, vi } from 'vitest'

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
]
const charges = [
  { _id: 'xc-bat', bookingId: 'b1', status: 'pending', paymentMode: 'pending', amountPaise: 60000 },
]
const inserted = []
const payments = bookings.map((b) => ({ bookingId: b._id, orderId: ORDER, status: 'captured' }))

vi.mock('@/lib/db', () => ({
  getDb: async () => ({
    collection(name) {
      if (name === 'payments') {
        return {
          find: () => ({ toArray: async () => payments }),
          updateMany: async () => ({ modifiedCount: 0 }),
          insertOne: async (doc) => {
            inserted.push(doc)
            return {}
          },
        }
      }
      if (name === 'bookings') {
        return { find: () => ({ toArray: async () => bookings }) }
      }
      if (name === 'extraCharges') {
        return {
          find: (q) => ({
            toArray: async () =>
              charges.filter((c) => c.bookingId === q.bookingId && c.status === q.status && c.paymentMode === q.paymentMode),
          }),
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

describe('player balance pay with a cancelled slot', () => {
  it('collects the live booking + its pending charge and skips the cancelled slot', async () => {
    const { POST } = await import('@/app/api/payments/balance/route')
    const res = await POST(
      new Request('http://test/api/payments/balance', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ orderId: ORDER }),
      }),
    )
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
