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

import { POST } from '@/app/api/super-admin/bookings/cancel-order/route'
import { getBookingsByIds, saveCounterRows } from '@/data/site'

const DATE = '2099-09-15'

// Seeded through the doorway — the same store the route reads.
async function seed(extra = []) {
  const mk = (id, start, status, paid) => ({
    id,
    userPhone: '+919000000007',
    customerName: 'No Show',
    sportSlug: 'cricket-football',
    date: DATE,
    courtId: 'cx-court-1',
    slotStart: start,
    slotEnd: '08:00',
    status,
    amountPaise: 50000,
    advancePaise: 10000,
    paidPaise: paid,
    paymentMode: 'full',
    orderId: 'cx-order-1',
    createdAt: '2026-11-27T10:00:00.000Z',
  })
  const docs = [
    mk('cx-b1', '07:00', 'paid', 50000),
    mk('cx-b2', '07:30', 'paid', 50000),
    mk('cx-b3', '08:00', 'paid', 50000),
    mk('cx-b4', '08:30', 'cancelled', 50000),
    ...extra,
  ]
  const payments = docs.map((b, i) => ({
    id: `cx-p${i + 1}`,
    bookingId: b.id,
    orderId: 'cx-order-1',
    razorpayPaymentId: `pay_CX${i + 1}`,
    amountPaise: 50000,
    currency: 'INR',
    status: 'captured',
    method: 'cash',
    createdAt: '2026-11-27T10:00:00.000Z',
  }))
  await saveCounterRows(docs, payments)
  return docs
}

function post(body) {
  return POST(
    new Request('http://test/api/super-admin/bookings/cancel-order', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  )
}

describe('cancel order', () => {
  beforeEach(async () => {
    await seed()
  })

  it('cancels every live booking of the order in one call', async () => {
    const res = await post({ orderId: 'cx-order-1', reason: 'no-show' })
    expect(res.status).toBe(200)
    const data = await res.json()
    expect([...data.cancelled].sort()).toEqual(['cx-b1', 'cx-b2', 'cx-b3'])
    expect(data.skipped).toEqual([{ id: 'cx-b4', code: 'already-closed' }])
    const rows = await getBookingsByIds(['cx-b1', 'cx-b2', 'cx-b3'])
    for (const b of rows) {
      expect(b.status).toBe('cancelled')
      expect(b.cancelReason).toBe('no-show')
    }
  })

  it('answers nothing-to-cancel when the order is already fully closed', async () => {
    await post({ orderId: 'cx-order-1', reason: 'no-show' })
    const again = await post({ orderId: 'cx-order-1' })
    expect(again.status).toBe(422)
    const data = await again.json()
    expect(data.code).toBe('nothing-to-cancel')
  })

  it('answers no-order for unknown ids without writing', async () => {
    const res = await post({ orderId: 'cx-missing' })
    expect(res.status).toBe(404)
  })

  it('frees an unpaid slot of the order with it (no money held)', async () => {
    await seed([
      {
        id: 'cx-b5',
        userPhone: '+919000000007',
        customerName: 'No Show',
        sportSlug: 'cricket-football',
        date: DATE,
        courtId: 'cx-court-1',
        slotStart: '09:00',
        slotEnd: '10:00',
        status: 'pending',
        amountPaise: 50000,
        advancePaise: 10000,
        paidPaise: 0,
        paymentMode: 'advance',
        orderId: 'cx-order-1',
        createdAt: '2026-11-27T10:00:00.000Z',
      },
    ])
    const res = await post({ orderId: 'cx-order-1', reason: 'no-show' })
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.cancelled).toContain('cx-b5')
    expect(data.freed).toContain('cx-b5')
    const row = (await getBookingsByIds(['cx-b5']))[0]
    expect(row.status).toBe('cancelled')
  })
})
