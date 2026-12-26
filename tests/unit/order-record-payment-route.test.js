import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  receipt: null,
  closures: [],
  saved: [],
  credited: [],
  reversed: [],
  voided: [],
  audits: [],
  creditHook: null,
  saveHook: null,
  session: null,
  csrfValid: true,
}))

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name) => (name === 'saif_access' ? { value: 'sess' } : undefined),
  }),
}))

vi.mock('@/lib/auth.js', () => ({
  sessionUser: async () => state.session,
}))

vi.mock('@/lib/csrf.js', () => ({
  verifyCsrf: () => state.csrfValid,
}))

vi.mock('@/lib/audit.js', () => ({
  logAudit: async (entry) => {
    state.audits.push(entry)
  },
}))

vi.mock('@/data/site', () => ({
  getOrderReceipt: async () => state.receipt,
  getSports: async () => [],
  getCourts: async () => [],
  getClosures: async () => state.closures,
  savePaymentRow: async (row) => {
    const index = state.saved.length
    if (state.saveHook) await state.saveHook(row, index)
    state.saved.push(row)
    return row
  },
  creditBookingPaid: async (bookingId, amountPaise) => {
    state.credited.push({ bookingId, amountPaise })
    if (state.creditHook) return state.creditHook(bookingId, amountPaise, state.credited.length)
    return { ok: true, paidPaise: amountPaise, status: 'pending' }
  },
  reverseBookingPaid: async (bookingId, amountPaise) => {
    state.reversed.push({ bookingId, amountPaise })
    return { ok: true, paidPaise: 0, status: 'pending' }
  },
  voidPaymentRow: async (paymentId) => {
    state.voided.push(paymentId)
    return true
  },
}))

import { POST } from '@/app/api/super-admin/bookings/order/record-payment/route'

let ipSeq = 0

function request(body, { headers = {} } = {}) {
  return new Request('http://test/api/super-admin/bookings/order/record-payment', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-forwarded-for': `10.3.0.${++ipSeq}`,
      ...headers,
    },
    body: JSON.stringify(body),
  })
}

function slot(overrides = {}) {
  return {
    id: 'b-1',
    userPhone: '+919000000001',
    customerName: 'Order Pay',
    sportSlug: 'cricket-football',
    date: '2099-01-01',
    courtId: 'ctf-1',
    slotStart: '07:00',
    slotEnd: '07:30',
    status: 'pending',
    amountPaise: 100000,
    advancePaise: 30000,
    paidPaise: 0,
    paymentMode: 'advance',
    createdAt: '2099-01-01T00:00:00.000Z',
    ...overrides,
  }
}

function receipt(bookings) {
  return { orderId: 'order_ORD1', bookings, payments: [] }
}

beforeEach(() => {
  state.receipt = receipt([
    slot({ id: 'b-late', slotStart: '08:00', amountPaise: 100000, paidPaise: 60000 }),
    slot({ id: 'b-early', slotStart: '07:00', amountPaise: 100000, paidPaise: 20000 }),
  ])
  state.closures = []
  state.saved = []
  state.credited = []
  state.reversed = []
  state.voided = []
  state.audits = []
  state.creditHook = null
  state.saveHook = null
  state.session = {
    user: { email: 'counter@saif', username: 'counter', id: 'u1' },
    role: 'admin',
  }
  state.csrfValid = true
})

describe('POST /api/super-admin/bookings/order/record-payment', () => {
  it('pays down eligible slots oldest first and splits the ledger rows', async () => {
    const res = await POST(
      request({ orderId: 'order_ORD1', amountPaise: 90000, method: 'gpay' }),
    )
    expect(res.status).toBe(200)
    const data = await res.json()
    expect(data).toMatchObject({
      ok: true,
      orderId: 'order_ORD1',
      amountPaise: 90000,
      slots: 2,
    })
    expect(state.saved.map((p) => [p.bookingId, p.amountPaise])).toEqual([
      ['b-early', 80000],
      ['b-late', 10000],
    ])
    for (const row of state.saved) {
      expect(row).toMatchObject({
        orderId: 'order_ORD1',
        currency: 'INR',
        status: 'captured',
        method: 'gpay',
      })
      expect(row.id).toMatch(/^pay-manual-/)
      expect(row.razorpayPaymentId).toMatch(/^pay_MANUAL[0-9A-F]{16}$/)
      expect(typeof row.createdAt).toBe('string')
    }
    expect(new Set(state.saved.map((p) => p.id)).size).toBe(2)
    expect(state.credited).toEqual([
      { bookingId: 'b-early', amountPaise: 80000 },
      { bookingId: 'b-late', amountPaise: 10000 },
    ])
    expect(state.reversed).toEqual([])
    expect(state.voided).toEqual([])
    expect(state.audits).toHaveLength(2)
    expect(state.audits[0]).toMatchObject({
      actor: 'counter@saif',
      action: 'bookings.recordPayment',
      target: 'b-early',
      meta: { orderId: 'order_ORD1', amount: 80000, method: 'gpay' },
    })
    expect(state.audits[1]).toMatchObject({
      actor: 'counter@saif',
      action: 'bookings.recordPayment',
      target: 'b-late',
      meta: { orderId: 'order_ORD1', amount: 10000, method: 'gpay' },
    })
  })

  it('records a partial payment against the first slot only', async () => {
    const res = await POST(
      request({ orderId: 'order_ORD1', amountPaise: 50000, method: 'cash' }),
    )
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({
      ok: true,
      orderId: 'order_ORD1',
      amountPaise: 50000,
      slots: 1,
    })
    expect(state.saved.map((p) => [p.bookingId, p.amountPaise])).toEqual([['b-early', 50000]])
    expect(state.credited).toEqual([{ bookingId: 'b-early', amountPaise: 50000 }])
    expect(state.audits).toHaveLength(1)
    expect(state.audits[0].target).toBe('b-early')
  })

  it('settles every slot in full when the payment covers the whole order', async () => {
    state.receipt = receipt([
      slot({ id: 'b-2', slotStart: '08:00', amountPaise: 40000, paidPaise: 10000 }),
      slot({ id: 'b-1', slotStart: '07:00', amountPaise: 30000, paidPaise: 5000 }),
    ])
    const res = await POST(
      request({ orderId: 'order_ORD1', amountPaise: 55000, method: 'gpay' }),
    )
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({
      ok: true,
      amountPaise: 55000,
      slots: 2,
    })
    expect(state.saved.map((p) => [p.bookingId, p.amountPaise])).toEqual([
      ['b-1', 25000],
      ['b-2', 30000],
    ])
    expect(state.credited).toEqual([
      { bookingId: 'b-1', amountPaise: 25000 },
      { bookingId: 'b-2', amountPaise: 30000 },
    ])
    expect(state.reversed).toEqual([])
    expect(state.voided).toEqual([])
  })

  it('ignores closed, fully paid and shut slots and caps the amount at their combined balance', async () => {
    state.receipt = receipt([
      slot({ id: 'b-open', slotStart: '09:00', amountPaise: 100000, paidPaise: 20000 }),
      slot({
        id: 'b-shut',
        slotStart: '08:00',
        courtId: 'court-bad',
        sportSlug: 'badminton',
        amountPaise: 100000,
        paidPaise: 20000,
      }),
      slot({ id: 'b-cancel', slotStart: '07:00', status: 'cancelled', amountPaise: 100000, paidPaise: 10000 }),
      slot({ id: 'b-paid', slotStart: '06:00', status: 'paid', amountPaise: 100000, paidPaise: 100000 }),
    ])
    state.closures = [
      { date: '2099-01-01', sport: 'badminton', court: null, start: null, end: null },
    ]

    let res = await POST(
      request({ orderId: 'order_ORD1', amountPaise: 90000, method: 'cash' }),
    )
    expect(res.status).toBe(422)
    expect(await res.json()).toEqual({ ok: false, code: 'invalid', field: 'amountPaise' })
    expect(state.saved).toHaveLength(0)
    expect(state.credited).toHaveLength(0)
    expect(state.audits).toHaveLength(0)

    res = await POST(request({ orderId: 'order_ORD1', amountPaise: 80000, method: 'cash' }))
    expect(res.status).toBe(200)
    expect(await res.json()).toMatchObject({ ok: true, amountPaise: 80000, slots: 1 })
    expect(state.saved.map((p) => [p.bookingId, p.amountPaise])).toEqual([['b-open', 80000]])
    expect(state.credited).toEqual([{ bookingId: 'b-open', amountPaise: 80000 }])
    expect(state.reversed).toEqual([])
    expect(state.voided).toEqual([])
  })

  it('rolls back earlier credits and voids created rows when a later slot credit fails', async () => {
    state.receipt = receipt([
      slot({ id: 'b-1', slotStart: '07:00', amountPaise: 100000, paidPaise: 50000 }),
      slot({ id: 'b-2', slotStart: '08:00', amountPaise: 100000, paidPaise: 50000 }),
    ])
    state.creditHook = (bookingId) =>
      bookingId === 'b-2' ? { ok: false, code: 'not-live' } : { ok: true, paidPaise: 100000, status: 'paid' }

    const res = await POST(
      request({ orderId: 'order_ORD1', amountPaise: 70000, method: 'cash' }),
    )
    expect(res.status).toBe(422)
    expect(await res.json()).toEqual({ ok: false, code: 'invalid', field: 'bookingId' })
    expect(state.saved.map((p) => [p.bookingId, p.amountPaise])).toEqual([
      ['b-1', 50000],
      ['b-2', 20000],
    ])
    expect(state.reversed).toEqual([{ bookingId: 'b-1', amountPaise: 50000 }])
    expect(state.voided).toEqual([state.saved[1].id, state.saved[0].id])
    expect(state.audits).toHaveLength(0)
  })

  it('maps credit failure codes after compensating without writing audit rows', async () => {
    const cases = [
      { code: 'overpay', status: 422, body: { ok: false, code: 'invalid', field: 'amountPaise' } },
      { code: 'invalid', status: 422, body: { ok: false, code: 'invalid', field: 'amountPaise' } },
      { code: 'not-live', status: 422, body: { ok: false, code: 'invalid', field: 'bookingId' } },
      { code: 'no-booking', status: 404, body: { ok: false, code: 'no-order' } },
      { code: 'busy', status: 503, body: { ok: false, code: 'store-failed' } },
      { code: 'weird', status: 503, body: { ok: false, code: 'store-failed' } },
    ]
    for (const item of cases) {
      state.receipt = receipt([slot({ id: 'b-1', slotStart: '07:00', amountPaise: 100000, paidPaise: 0 })])
      state.saved = []
      state.credited = []
      state.reversed = []
      state.voided = []
      state.audits = []
      state.creditHook = () => ({ ok: false, code: item.code })
      const res = await POST(
        request({ orderId: 'order_ORD1', amountPaise: 20000, method: 'cash' }),
      )
      expect(res.status).toBe(item.status)
      expect(await res.json()).toEqual(item.body)
      expect(state.saved).toHaveLength(1)
      expect(state.voided).toEqual([state.saved[0].id])
      expect(state.reversed).toEqual([])
      expect(state.audits).toHaveLength(0)
    }
  })

  it('rolls back when saving a later payment row throws', async () => {
    state.receipt = receipt([
      slot({ id: 'b-1', slotStart: '07:00', amountPaise: 100000, paidPaise: 50000 }),
      slot({ id: 'b-2', slotStart: '08:00', amountPaise: 100000, paidPaise: 50000 }),
    ])
    state.saveHook = (_row, index) => {
      if (index === 1) throw new Error('payment write failed')
    }

    const res = await POST(
      request({ orderId: 'order_ORD1', amountPaise: 70000, method: 'cash' }),
    )
    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ ok: false, code: 'store-failed' })
    expect(state.saved).toHaveLength(1)
    expect(state.saved[0]).toMatchObject({ bookingId: 'b-1', amountPaise: 50000 })
    expect(state.credited).toEqual([{ bookingId: 'b-1', amountPaise: 50000 }])
    expect(state.reversed).toEqual([{ bookingId: 'b-1', amountPaise: 50000 }])
    expect(state.voided).toEqual([state.saved[0].id])
    expect(state.audits).toHaveLength(0)
  })

  it('rolls back when a later booking credit throws', async () => {
    state.receipt = receipt([
      slot({ id: 'b-1', slotStart: '07:00', amountPaise: 100000, paidPaise: 50000 }),
      slot({ id: 'b-2', slotStart: '08:00', amountPaise: 100000, paidPaise: 50000 }),
    ])
    state.creditHook = (bookingId) => {
      if (bookingId === 'b-2') throw new Error('credit crashed')
      return { ok: true, paidPaise: 100000, status: 'paid' }
    }

    const res = await POST(
      request({ orderId: 'order_ORD1', amountPaise: 70000, method: 'cash' }),
    )
    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ ok: false, code: 'store-failed' })
    expect(state.saved.map((p) => [p.bookingId, p.amountPaise])).toEqual([
      ['b-1', 50000],
      ['b-2', 20000],
    ])
    expect(state.credited).toEqual([
      { bookingId: 'b-1', amountPaise: 50000 },
      { bookingId: 'b-2', amountPaise: 20000 },
    ])
    expect(state.reversed).toEqual([{ bookingId: 'b-1', amountPaise: 50000 }])
    expect(state.voided).toEqual([state.saved[1].id, state.saved[0].id])
    expect(state.audits).toHaveLength(0)
  })

  it('returns no-order for a missing receipt or an empty booking list', async () => {
    state.receipt = null
    let res = await POST(request({ orderId: 'order_ORD1', amountPaise: 1000, method: 'cash' }))
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ ok: false, code: 'no-order' })

    state.receipt = { orderId: 'order_ORD1', bookings: [], payments: [] }
    res = await POST(request({ orderId: 'order_ORD1', amountPaise: 1000, method: 'cash' }))
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ ok: false, code: 'no-order' })
    expect(state.saved).toHaveLength(0)
    expect(state.credited).toHaveLength(0)
    expect(state.audits).toHaveLength(0)
  })

  it('validates order id, method and amount before writing', async () => {
    let res = await POST(request({ amountPaise: 1000, method: 'cash' }))
    expect(res.status).toBe(422)
    expect(await res.json()).toEqual({ ok: false, code: 'invalid', field: 'orderId' })

    res = await POST(request({ orderId: 'order_ORD1', amountPaise: 1000, method: 'card' }))
    expect(res.status).toBe(422)
    expect(await res.json()).toEqual({ ok: false, code: 'invalid', field: 'method' })

    for (const amountPaise of [0, -100, 1.5, NaN, 999999]) {
      res = await POST(request({ orderId: 'order_ORD1', amountPaise, method: 'cash' }))
      expect(res.status).toBe(422)
      expect(await res.json()).toEqual({ ok: false, code: 'invalid', field: 'amountPaise' })
    }
    expect(state.saved).toHaveLength(0)
    expect(state.credited).toHaveLength(0)
    expect(state.audits).toHaveLength(0)
  })
})
