import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({
  db: null,
  session: null,
  csrfValid: true,
  audits: [],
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

vi.mock('@/lib/db', () => ({
  getDb: async () => state.db,
}))

import { PATCH } from '@/app/api/super-admin/extra-charges/route'
import { extraCharges } from '@/data/mock/booking/extra-charges.js'
import { payments as mockPayments } from '@/data/mock/booking/payments.js'
import { bookings as mockBookings } from '@/data/mock/booking/bookings.js'

function matches(doc, query = {}) {
  for (const [key, cond] of Object.entries(query)) {
    const value = doc[key]
    if (cond && typeof cond === 'object' && !Array.isArray(cond) && !(cond instanceof Date)) {
      if ('$in' in cond) {
        if (!cond.$in.includes(value)) return false
        continue
      }
      if ('$nin' in cond) {
        if (cond.$nin.includes(value)) return false
        continue
      }
    }
    if (value !== cond) return false
  }
  return true
}

function makeAtlasDb(initial = {}) {
  const store = {
    extraCharges: initial.extraCharges ?? [],
    payments: initial.payments ?? [],
    bookings: initial.bookings ?? [],
  }
  return {
    store,
    collection(name) {
      if (!store[name]) store[name] = []
      const rows = store[name]
      return {
        findOne: async (query = {}) => rows.find((d) => matches(d, query)) ?? null,
        find: (query = {}) => ({
          toArray: async () => rows.filter((d) => matches(d, query)),
        }),
        insertOne: async (doc) => {
          rows.push({ ...doc })
          return { acknowledged: true, insertedId: doc._id }
        },
        updateOne: async (query = {}, update = {}) => {
          const doc = rows.find((d) => matches(d, query))
          if (!doc) return { matchedCount: 0, modifiedCount: 0 }
          Object.assign(doc, update.$set ?? {})
          return { matchedCount: 1, modifiedCount: 1 }
        },
        updateMany: async (query = {}, update = {}) => {
          let count = 0
          for (const doc of rows) {
            if (!matches(doc, query)) continue
            Object.assign(doc, update.$set ?? {})
            count += 1
          }
          return { matchedCount: count, modifiedCount: count }
        },
      }
    },
  }
}

const adapters = {
  mock: {
    seed({ charges = [], payments = [], bookings = [] }) {
      process.env.DATA_PROVIDER = 'mock'
      extraCharges.length = 0
      mockPayments.length = 0
      mockBookings.length = 0
      for (const row of charges) extraCharges.push({ ...row, id: row.id ?? row._id })
      for (const row of payments) mockPayments.push({ ...row, id: row.id ?? row._id })
      for (const row of bookings) mockBookings.push({ ...row, id: row.id ?? row._id })
    },
    charge(id) {
      return extraCharges.find((c) => c.id === id) ?? null
    },
    paymentsFor(chargeId) {
      return mockPayments.filter((p) => p.chargeId === chargeId)
    },
    booking(id) {
      return mockBookings.find((b) => b.id === id) ?? null
    },
  },
  atlas: {
    seed({ charges = [], payments = [], bookings = [] }) {
      process.env.DATA_PROVIDER = 'atlas'
      state.db = makeAtlasDb({
        extraCharges: charges.map((row) => ({ ...row, _id: row._id ?? row.id })),
        payments: payments.map((row) => ({ ...row, _id: row._id ?? row.id })),
        bookings: bookings.map((row) => ({ ...row, _id: row._id ?? row.id })),
      })
    },
    charge(id) {
      return state.db.store.extraCharges.find((c) => c._id === id) ?? null
    },
    paymentsFor(chargeId) {
      return state.db.store.payments.filter((p) => p.chargeId === chargeId)
    },
    booking(id) {
      return state.db.store.bookings.find((b) => b._id === id) ?? null
    },
  },
}

let ipSeq = 0

function patch(body) {
  return PATCH(
    new Request('http://test/api/super-admin/extra-charges', {
      method: 'PATCH',
      headers: {
        'content-type': 'application/json',
        'x-forwarded-for': `10.2.0.${++ipSeq}`,
      },
      body: JSON.stringify(body),
    }),
  )
}

function gatewayCharge(overrides = {}) {
  return {
    id: 'xc-gw',
    bookingId: 'bk-1',
    orderId: 'order-1',
    label: 'Bat rental',
    amountPaise: 20000,
    recordedBy: 'owner@saif',
    paymentMode: 'pending',
    status: 'paid',
    createdAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  }
}

function gatewayPayment(overrides = {}) {
  return {
    id: 'pay-gw',
    bookingId: 'bk-1',
    chargeId: 'xc-gw',
    razorpayPaymentId: 'pay_RZP123',
    amountPaise: 20000,
    currency: 'INR',
    status: 'captured',
    method: 'upi',
    createdAt: '2026-12-01T10:05:00.000Z',
    ...overrides,
  }
}

function manualCharge(overrides = {}) {
  return {
    id: 'xc-cash',
    bookingId: 'bk-1',
    label: 'Balls',
    amountPaise: 5000,
    recordedBy: 'owner@saif',
    paymentMode: 'cash',
    status: 'paid',
    createdAt: '2026-12-01T11:00:00.000Z',
    ...overrides,
  }
}

function manualPayment(overrides = {}) {
  return {
    id: 'pay-cash',
    bookingId: 'bk-1',
    chargeId: 'xc-cash',
    razorpayPaymentId: 'cash_MOCK1234',
    amountPaise: 5000,
    currency: 'INR',
    status: 'captured',
    method: 'cash',
    createdAt: '2026-12-01T11:05:00.000Z',
    ...overrides,
  }
}

function pendingCharge(overrides = {}) {
  return {
    id: 'xc-pending',
    bookingId: 'bk-1',
    label: 'Pending bat',
    amountPaise: 8000,
    recordedBy: 'owner@saif',
    paymentMode: 'pending',
    status: 'pending',
    createdAt: '2026-12-01T12:00:00.000Z',
    ...overrides,
  }
}

function bookingRow(overrides = {}) {
  return {
    id: 'bk-1',
    userPhone: '+919000000001',
    customerName: 'Charge Test',
    sportSlug: 'cricket-football',
    date: '2099-01-01',
    courtId: 'ctf-1',
    slotStart: '07:00',
    slotEnd: '07:30',
    status: 'paid',
    amountPaise: 100000,
    advancePaise: 30000,
    paidPaise: 100000,
    paymentMode: 'full',
    hasPendingCharges: false,
    createdAt: '2099-01-01T00:00:00.000Z',
    ...overrides,
  }
}

for (const provider of ['mock', 'atlas']) {
  const adapter = adapters[provider]

  describe(`${provider}: PATCH /api/super-admin/extra-charges`, () => {
    beforeEach(() => {
      state.db = null
      state.session = {
        user: { email: 'owner@saif', username: 'owner', id: 'u1' },
        role: 'super-admin',
      }
      state.csrfValid = true
      state.audits = []
    })

    it('allows a label edit on a gateway-paid charge without resetting its settlement', async () => {
      adapter.seed({
        charges: [gatewayCharge()],
        payments: [gatewayPayment()],
        bookings: [bookingRow({ hasPendingCharges: true })],
      })
      const res = await patch({
        id: 'xc-gw',
        label: 'Renamed bat',
        amountPaise: 20000,
        paymentMode: 'pending',
      })
      expect(res.status).toBe(200)
      expect(await res.json()).toEqual({ ok: true, id: 'xc-gw' })
      expect(adapter.charge('xc-gw')).toMatchObject({
        label: 'Renamed bat',
        amountPaise: 20000,
        paymentMode: 'pending',
        status: 'paid',
      })
      const pays = adapter.paymentsFor('xc-gw')
      expect(pays).toHaveLength(1)
      expect(pays[0]).toMatchObject({
        status: 'captured',
        method: 'upi',
        amountPaise: 20000,
      })
      expect(adapter.booking('bk-1').hasPendingCharges).toBe(false)
      expect(state.audits).toHaveLength(1)
      expect(state.audits[0]).toMatchObject({
        actor: 'owner@saif',
        action: 'charge.edit',
        target: 'xc-gw',
        meta: { label: 'Renamed bat', amountPaise: 20000, paymentMode: 'pending' },
      })
    })

    it('refuses amount or payment-mode edits on a gateway-paid charge without changing anything', async () => {
      adapter.seed({
        charges: [gatewayCharge()],
        payments: [gatewayPayment()],
        bookings: [bookingRow({ hasPendingCharges: false })],
      })

      let res = await patch({
        id: 'xc-gw',
        label: 'Should not stick',
        amountPaise: 25000,
        paymentMode: 'pending',
      })
      expect(res.status).toBe(422)
      expect(await res.json()).toEqual({ ok: false, code: 'invalid', field: 'amountPaise' })
      expect(adapter.charge('xc-gw')).toMatchObject({
        label: 'Bat rental',
        amountPaise: 20000,
        paymentMode: 'pending',
        status: 'paid',
      })

      res = await patch({ id: 'xc-gw', amountPaise: 20000, paymentMode: 'cash' })
      expect(res.status).toBe(422)
      expect(await res.json()).toEqual({ ok: false, code: 'invalid', field: 'paymentMode' })
      expect(adapter.charge('xc-gw')).toMatchObject({
        label: 'Bat rental',
        amountPaise: 20000,
        paymentMode: 'pending',
        status: 'paid',
      })

      const pays = adapter.paymentsFor('xc-gw')
      expect(pays).toHaveLength(1)
      expect(pays[0]).toMatchObject({ status: 'captured', method: 'upi', amountPaise: 20000 })
      expect(adapter.booking('bk-1').hasPendingCharges).toBe(false)
      expect(state.audits).toHaveLength(0)
    })

    it('syncs the captured manual payment when amount or mode is edited', async () => {
      adapter.seed({
        charges: [manualCharge()],
        payments: [manualPayment()],
        bookings: [bookingRow()],
      })

      let res = await patch({ id: 'xc-cash', amountPaise: 6000, paymentMode: 'cash' })
      expect(res.status).toBe(200)
      expect(adapter.charge('xc-cash')).toMatchObject({
        amountPaise: 6000,
        paymentMode: 'cash',
        status: 'paid',
      })
      let pays = adapter.paymentsFor('xc-cash')
      expect(pays).toHaveLength(1)
      expect(pays[0]).toMatchObject({ amountPaise: 6000, method: 'cash', status: 'captured' })

      res = await patch({ id: 'xc-cash', amountPaise: 7000, paymentMode: 'online' })
      expect(res.status).toBe(200)
      expect(adapter.charge('xc-cash')).toMatchObject({
        amountPaise: 7000,
        paymentMode: 'online',
        status: 'paid',
      })
      pays = adapter.paymentsFor('xc-cash')
      expect(pays).toHaveLength(1)
      expect(pays[0]).toMatchObject({ amountPaise: 7000, method: 'online', status: 'captured' })
      expect(adapter.booking('bk-1').hasPendingCharges).toBe(false)
      expect(state.audits).toHaveLength(2)
    })

    it('creates the missing captured payment for a settled manual charge', async () => {
      adapter.seed({
        charges: [manualCharge({ paymentMode: 'online', amountPaise: 5500 })],
        payments: [],
        bookings: [bookingRow()],
      })
      const res = await patch({ id: 'xc-cash', label: 'Balls' })
      expect(res.status).toBe(200)
      expect(adapter.charge('xc-cash')).toMatchObject({
        label: 'Balls',
        amountPaise: 5500,
        paymentMode: 'online',
        status: 'paid',
      })
      const pays = adapter.paymentsFor('xc-cash')
      expect(pays).toHaveLength(1)
      expect(pays[0]).toMatchObject({
        bookingId: 'bk-1',
        chargeId: 'xc-cash',
        amountPaise: 5500,
        currency: 'INR',
        status: 'captured',
        method: 'online',
      })
      expect(pays[0].razorpayPaymentId).toMatch(/^manual_MOCK/)
      expect(typeof pays[0].createdAt).toBe('string')
      expect(state.audits).toHaveLength(1)
    })

    it('creates a captured payment when a pending charge is settled as cash', async () => {
      adapter.seed({
        charges: [pendingCharge()],
        payments: [],
        bookings: [bookingRow({ hasPendingCharges: true })],
      })
      const res = await patch({ id: 'xc-pending', paymentMode: 'cash' })
      expect(res.status).toBe(200)
      expect(adapter.charge('xc-pending')).toMatchObject({
        paymentMode: 'cash',
        status: 'paid',
        amountPaise: 8000,
      })
      const pays = adapter.paymentsFor('xc-pending')
      expect(pays).toHaveLength(1)
      expect(pays[0]).toMatchObject({
        bookingId: 'bk-1',
        chargeId: 'xc-pending',
        amountPaise: 8000,
        currency: 'INR',
        status: 'captured',
        method: 'cash',
      })
      expect(pays[0].razorpayPaymentId).toMatch(/^cash_MOCK/)
      expect(adapter.booking('bk-1').hasPendingCharges).toBe(false)
      expect(state.audits).toHaveLength(1)
    })

    it('voids the manual payment row when a settled charge is reopened to pending', async () => {
      adapter.seed({
        charges: [manualCharge()],
        payments: [manualPayment()],
        bookings: [bookingRow({ hasPendingCharges: false })],
      })
      const res = await patch({ id: 'xc-cash', paymentMode: 'pending' })
      expect(res.status).toBe(200)
      expect(adapter.charge('xc-cash')).toMatchObject({
        paymentMode: 'pending',
        status: 'pending',
      })
      const pays = adapter.paymentsFor('xc-cash')
      expect(pays).toHaveLength(1)
      expect(pays[0]).toMatchObject({ status: 'failed' })
      expect(adapter.booking('bk-1').hasPendingCharges).toBe(true)
      expect(state.audits).toHaveLength(1)
    })

    it('recomputes hasPendingCharges from the remaining open charges', async () => {
      adapter.seed({
        charges: [
          pendingCharge({ id: 'xc-1', label: 'First', amountPaise: 5000 }),
          pendingCharge({ id: 'xc-2', label: 'Second', amountPaise: 6000 }),
        ],
        payments: [],
        bookings: [bookingRow({ hasPendingCharges: true })],
      })

      let res = await patch({ id: 'xc-1', paymentMode: 'online' })
      expect(res.status).toBe(200)
      expect(adapter.booking('bk-1').hasPendingCharges).toBe(true)
      expect(adapter.paymentsFor('xc-1')).toHaveLength(1)

      res = await patch({ id: 'xc-2', paymentMode: 'cash' })
      expect(res.status).toBe(200)
      expect(adapter.booking('bk-1').hasPendingCharges).toBe(false)
      expect(adapter.paymentsFor('xc-2')).toHaveLength(1)
      expect(state.audits).toHaveLength(2)
    })

    it('returns no-charge for an unknown id', async () => {
      adapter.seed({
        charges: [],
        payments: [],
        bookings: [bookingRow()],
      })
      const res = await patch({ id: 'xc-missing', label: 'Nope' })
      expect(res.status).toBe(404)
      expect(await res.json()).toEqual({ ok: false, code: 'no-charge' })
      expect(state.audits).toHaveLength(0)
    })

    it('validates the patch payload before touching charges', async () => {
      adapter.seed({
        charges: [manualCharge()],
        payments: [manualPayment()],
        bookings: [bookingRow()],
      })

      let res = await patch({ label: 'Missing id' })
      expect(res.status).toBe(422)
      expect(await res.json()).toEqual({ ok: false, code: 'invalid' })

      res = await patch({ id: 'xc-cash', label: '   ' })
      expect(res.status).toBe(422)
      expect(await res.json()).toEqual({ ok: false, code: 'invalid', field: 'label' })

      res = await patch({ id: 'xc-cash', amountPaise: 0 })
      expect(res.status).toBe(422)
      expect(await res.json()).toEqual({ ok: false, code: 'invalid', field: 'amountPaise' })

      res = await patch({ id: 'xc-cash', paymentMode: 'card' })
      expect(res.status).toBe(422)
      expect(await res.json()).toEqual({ ok: false, code: 'invalid', field: 'paymentMode' })

      res = await patch({ id: 'xc-cash' })
      expect(res.status).toBe(422)
      expect(await res.json()).toEqual({ ok: false, code: 'invalid' })
      expect(state.audits).toHaveLength(0)
    })
  })
}
