import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  booking: null,
  payments: [],
  closures: [],
  saved: [],
  credited: [],
  voided: [],
  creditResult: null,
  creditError: null,
  saveError: null,
  audits: [],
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
  getBooking: async () => state.booking,
  getPaymentsByBooking: async () => state.payments,
  getSports: async () => [],
  getCourts: async () => [],
  getClosures: async () => state.closures,
  savePaymentRow: async (row) => {
    if (state.saveError) throw state.saveError
    state.saved.push(row)
    return row
  },
  creditBookingPaid: async (bookingId, amountPaise) => {
    state.credited.push({ bookingId, amountPaise })
    if (state.creditError) throw state.creditError
    return state.creditResult ?? { ok: true, paidPaise: amountPaise, status: 'pending' }
  },
  voidPaymentRow: async (paymentId) => {
    state.voided.push(paymentId)
    return true
  },
}))

import { POST } from '@/app/api/super-admin/bookings/record-payment/route'

let ipSeq = 0

function request(body, { headers = {} } = {}) {
  return new Request('http://test/api/super-admin/bookings/record-payment', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-forwarded-for': `10.1.0.${++ipSeq}`,
      ...headers,
    },
    body: JSON.stringify(body),
  })
}

function makeBooking(overrides = {}) {
  return {
    id: 'bk-1',
    userPhone: '+919000000001',
    customerName: 'Counter Pay',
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

beforeEach(() => {
  state.booking = makeBooking()
  state.payments = [{ orderId: 'order_PRIOR' }]
  state.closures = []
  state.saved = []
  state.credited = []
  state.voided = []
  state.creditResult = null
  state.creditError = null
  state.saveError = null
  state.audits = []
  state.session = {
    user: { email: 'counter@saif', username: 'counter', id: 'u1' },
    role: 'admin',
  }
  state.csrfValid = true
})

describe('POST /api/super-admin/bookings/record-payment', () => {
  it('records a captured payment row and credits the booking', async () => {
    const res = await POST(request({ bookingId: 'bk-1', amountPaise: 30000, method: 'cash' }))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, paidPaise: 30000, status: 'pending' })
    expect(state.saved).toHaveLength(1)
    const row = state.saved[0]
    expect(row).toMatchObject({
      bookingId: 'bk-1',
      orderId: 'order_PRIOR',
      amountPaise: 30000,
      currency: 'INR',
      status: 'captured',
      method: 'cash',
    })
    expect(row.id).toMatch(/^pay-manual-/)
    expect(row.razorpayPaymentId).toMatch(/^pay_MANUAL[0-9A-F]{16}$/)
    expect(typeof row.createdAt).toBe('string')
    expect(state.credited).toEqual([{ bookingId: 'bk-1', amountPaise: 30000 }])
    expect(state.voided).toEqual([])
    expect(state.audits).toHaveLength(1)
    expect(state.audits[0]).toMatchObject({
      actor: 'counter@saif',
      action: 'bookings.recordPayment',
      target: 'bk-1',
      meta: { amount: 30000, method: 'cash' },
    })
  })

  it('reports the credited balance and status returned by the CAS helper', async () => {
    state.creditResult = { ok: true, paidPaise: 100000, status: 'paid' }
    const res = await POST(request({ bookingId: 'bk-1', amountPaise: 100000, method: 'gpay' }))
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, paidPaise: 100000, status: 'paid' })
  })

  it('falls back to a manual order id when no prior payment carries one', async () => {
    state.payments = [{ bookingId: 'bk-1' }, { bookingId: 'bk-1', orderId: '' }]
    const res = await POST(request({ bookingId: 'bk-1', amountPaise: 15000, method: 'gpay' }))
    expect(res.status).toBe(200)
    expect(state.saved).toHaveLength(1)
    expect(state.saved[0].orderId).toMatch(/^manual-/)
    expect(state.saved[0].method).toBe('gpay')
    expect(state.credited).toEqual([{ bookingId: 'bk-1', amountPaise: 15000 }])
  })

  it('validates the amount against the booking balance before writing', async () => {
    state.booking = makeBooking({ amountPaise: 100000, paidPaise: 50000 })
    for (const amountPaise of [0, -100, 1.5, NaN, 50001]) {
      const res = await POST(request({ bookingId: 'bk-1', amountPaise, method: 'cash' }))
      expect(res.status).toBe(422)
      expect(await res.json()).toEqual({ ok: false, code: 'invalid', field: 'amountPaise' })
    }
    expect(state.saved).toHaveLength(0)
    expect(state.credited).toHaveLength(0)
    expect(state.voided).toHaveLength(0)
    expect(state.audits).toHaveLength(0)
  })

  it('maps overpay and invalid credit results to amountPaise and voids the saved row', async () => {
    for (const code of ['overpay', 'invalid']) {
      state.saved = []
      state.voided = []
      state.audits = []
      state.creditResult = { ok: false, code }
      const res = await POST(request({ bookingId: 'bk-1', amountPaise: 20000, method: 'cash' }))
      expect(res.status).toBe(422)
      expect(await res.json()).toEqual({ ok: false, code: 'invalid', field: 'amountPaise' })
      expect(state.saved).toHaveLength(1)
      expect(state.voided).toEqual([state.saved[0].id])
      expect(state.audits).toHaveLength(0)
    }
  })

  it('maps a not-live booking to bookingId and voids the saved row', async () => {
    state.creditResult = { ok: false, code: 'not-live' }
    const res = await POST(request({ bookingId: 'bk-1', amountPaise: 20000, method: 'cash' }))
    expect(res.status).toBe(422)
    expect(await res.json()).toEqual({ ok: false, code: 'invalid', field: 'bookingId' })
    expect(state.saved).toHaveLength(1)
    expect(state.voided).toEqual([state.saved[0].id])
    expect(state.audits).toHaveLength(0)
  })

  it('maps a no-booking credit failure to 404 and voids the saved row', async () => {
    state.creditResult = { ok: false, code: 'no-booking' }
    const res = await POST(request({ bookingId: 'bk-1', amountPaise: 20000, method: 'cash' }))
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ ok: false, code: 'no-booking' })
    expect(state.saved).toHaveLength(1)
    expect(state.voided).toEqual([state.saved[0].id])
    expect(state.audits).toHaveLength(0)
  })

  it('maps busy and unknown credit failures to 503 and voids the saved row', async () => {
    for (const code of ['busy', 'something-else', undefined]) {
      state.saved = []
      state.voided = []
      state.audits = []
      state.creditResult = { ok: false, code }
      const res = await POST(request({ bookingId: 'bk-1', amountPaise: 20000, method: 'cash' }))
      expect(res.status).toBe(503)
      expect(await res.json()).toEqual({ ok: false, code: 'store-failed' })
      expect(state.saved).toHaveLength(1)
      expect(state.voided).toEqual([state.saved[0].id])
      expect(state.audits).toHaveLength(0)
    }
  })

  it('voids the saved row when the credit throws and returns 503', async () => {
    state.creditError = new Error('db down')
    const res = await POST(request({ bookingId: 'bk-1', amountPaise: 20000, method: 'cash' }))
    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({ ok: false, code: 'store-failed' })
    expect(state.saved).toHaveLength(1)
    expect(state.voided).toEqual([state.saved[0].id])
    expect(state.audits).toHaveLength(0)
  })

  it('refuses missing booking ids, missing bookings and closed bookings', async () => {
    let res = await POST(request({ amountPaise: 1000, method: 'cash' }))
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ ok: false, code: 'no-booking' })

    state.booking = null
    res = await POST(request({ bookingId: 'bk-missing', amountPaise: 1000, method: 'cash' }))
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual({ ok: false, code: 'no-booking' })

    for (const status of ['cancelled', 'refund-done']) {
      state.booking = makeBooking({ status })
      res = await POST(request({ bookingId: 'bk-1', amountPaise: 1000, method: 'cash' }))
      expect(res.status).toBe(422)
      expect(await res.json()).toEqual({ ok: false, code: 'invalid', field: 'bookingId' })
    }
    expect(state.saved).toHaveLength(0)
    expect(state.credited).toHaveLength(0)
    expect(state.audits).toHaveLength(0)
  })

  it('refuses a shut-covered booking with code shut', async () => {
    state.closures = [
      { date: '2099-01-01', sport: null, court: null, start: null, end: null },
    ]
    let res = await POST(request({ bookingId: 'bk-1', amountPaise: 10000, method: 'cash' }))
    expect(res.status).toBe(422)
    expect(await res.json()).toEqual({ ok: false, code: 'shut' })
    expect(state.saved).toHaveLength(0)

    state.closures = [
      { date: '2099-01-02', sport: null, court: null, start: null, end: null },
    ]
    res = await POST(request({ bookingId: 'bk-1', amountPaise: 10000, method: 'cash' }))
    expect(res.status).toBe(200)
    expect(state.saved).toHaveLength(1)
  })

  it('refuses an invalid payment method', async () => {
    const res = await POST(request({ bookingId: 'bk-1', amountPaise: 10000, method: 'card' }))
    expect(res.status).toBe(422)
    expect(await res.json()).toEqual({ ok: false, code: 'invalid', field: 'method' })
    expect(state.saved).toHaveLength(0)
    expect(state.credited).toHaveLength(0)
  })
})
