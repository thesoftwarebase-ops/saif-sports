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

// The quoter is the slot-free guard: canned success here, and each test
// says which slot it refuses.
let refuse = null
vi.mock('@/lib/quote.js', () => ({
  quoteBooking: async ({ slots }) => {
    if (refuse && slots.some((s) => s.slotStart === refuse)) {
      throw Object.assign(new Error('taken'), { code: 'taken', status: 409 })
    }
    return { lines: [], totalPaise: 0, advancePaise: 0 }
  },
}))

import { POST } from '@/app/api/super-admin/bookings/restore-order/route'
import { getBookingsByIds, saveCounterRows, setBookingsCancelled } from '@/data/site'

// Each test gets its own sale: the mock store lives for the whole file.
async function seed(tag) {
  const orderId = `${tag}-order-1`
  const mk = (id, start, status, paid) => ({
    id,
    userPhone: '+919000000007',
    customerName: `Restore ${tag}`,
    sportSlug: 'cricket-football',
    date: '2099-11-20',
    courtId: `${tag}-court-1`,
    slotStart: start,
    slotEnd: '08:00',
    status,
    amountPaise: 50000,
    advancePaise: 10000,
    paidPaise: paid,
    paymentMode: 'full',
    orderId,
    createdAt: '2026-11-27T10:00:00.000Z',
  })
  const docs = [
    mk(`${tag}-b1`, '07:00', 'paid', 50000),
    mk(`${tag}-b2`, '07:30', 'paid', 50000),
    mk(`${tag}-b3`, '08:00', 'cancelled', 50000),
    mk(`${tag}-b4`, '08:30', 'cancelled', 50000),
  ]
  await saveCounterRows(
    docs,
    docs.map((b, i) => ({
      id: `${tag}-p${i + 1}`,
      bookingId: b.id,
      orderId,
      razorpayPaymentId: `pay_${tag.toUpperCase()}${i + 1}`,
      amountPaise: 50000,
      currency: 'INR',
      status: 'captured',
      method: 'cash',
      createdAt: '2026-11-27T10:00:00.000Z',
    })),
  )
  await setBookingsCancelled([`${tag}-b3`, `${tag}-b4`], 'no-show')
  return orderId
}

function post(body) {
  return POST(
    new Request('http://test/api/super-admin/bookings/restore-order', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  )
}

describe('restore order', () => {
  beforeEach(() => {
    refuse = null
  })

  it('brings every cancelled slot of the sale back with its money status', async () => {
    const orderId = await seed('rz1')
    const res = await post({ orderId })
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.restored.map((r) => r.id).sort()).toEqual(['rz1-b3', 'rz1-b4'])
    const rows = await getBookingsByIds(['rz1-b3', 'rz1-b4'])
    for (const b of rows) {
      expect(b.status).toBe('paid')
      expect(b.cancelReason ?? null).toBeNull()
    }
  })

  it('skips a slot that was taken meanwhile and restores the rest', async () => {
    const orderId = await seed('rz2')
    refuse = '08:00'
    const res = await post({ orderId })
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.restored.map((r) => r.id)).toEqual(['rz2-b4'])
    expect(data.skipped).toEqual([{ id: 'rz2-b3', code: 'taken' }])
    const still = (await getBookingsByIds(['rz2-b3']))[0]
    expect(still.status).toBe('cancelled')
  })

  it('answers nothing-to-restore when no cancelled slot is left', async () => {
    const orderId = await seed('rz3')
    await post({ orderId })
    const again = await post({ orderId })
    expect(again.status).toBe(422)
    const data = await again.json()
    expect(data.code).toBe('nothing-to-restore')
  })

  it('refuses a slot that is gone after trying the others', async () => {
    const orderId = await seed('rz4')
    refuse = '08:30'
    const res = await post({ orderId })
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data.restored.map((r) => r.id)).toEqual(['rz4-b3'])
    expect(data.skipped).toEqual([{ id: 'rz4-b4', code: 'taken' }])
  })
})
