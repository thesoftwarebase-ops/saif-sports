import { beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => ({ db: null }))

vi.mock('@/lib/db', () => ({
  getDb: async () => state.db,
  toPlain: (d) => {
    if (!d || typeof d !== 'object') return d
    const { _id, ...rest } = d
    return { id: String(_id), ...rest }
  },
}))

import {
  bumpBookingPaid,
  creditBookingPaid,
  reverseBookingPaid,
  voidPaymentRow,
} from '@/data/site'
import { bookings } from '@/data/mock/booking/bookings.js'
import { payments } from '@/data/mock/booking/payments.js'

function matches(doc, query = {}) {
  for (const [key, cond] of Object.entries(query)) {
    if (key === '$or') {
      if (!cond.some((sub) => matches(doc, sub))) return false
      continue
    }
    if (cond && typeof cond === 'object' && !(cond instanceof Date)) {
      if ('$in' in cond) {
        if (!cond.$in.includes(doc[key])) return false
        continue
      }
      if ('$exists' in cond) {
        const has = Object.prototype.hasOwnProperty.call(doc, key) && doc[key] !== undefined
        if (has !== cond.$exists) return false
        continue
      }
    }
    if (cond === null) {
      if (doc[key] !== null && doc[key] !== undefined) return false
      continue
    }
    if (doc[key] !== cond) return false
  }
  return true
}

function makeAtlasDb(initial = {}, hooks = {}) {
  const store = { bookings: [], payments: [], ...initial }
  const calls = { findOne: [], updateOne: [] }
  function applyUpdate(name, query, update) {
    const doc = store[name].find((d) => matches(d, query))
    if (!doc) return { matchedCount: 0, modifiedCount: 0 }
    Object.assign(doc, update.$set ?? {})
    return { matchedCount: 1, modifiedCount: 1 }
  }
  const db = {
    store,
    calls,
    collection(name) {
      return {
        async findOne(query = {}) {
          calls.findOne.push({ name, query })
          return store[name].find((d) => matches(d, query)) ?? null
        },
        async updateOne(query = {}, update = {}) {
          calls.updateOne.push({ name, query, update })
          if (hooks.updateOne) {
            const out = await hooks.updateOne({
              name,
              query,
              update,
              store,
              calls,
              apply: () => applyUpdate(name, query, update),
            })
            if (out !== undefined) return out
          }
          return applyUpdate(name, query, update)
        },
      }
    },
  }
  return db
}

function seedBooking(overrides = {}) {
  const row = {
    id: 'bk-cas-1',
    userPhone: '+919000000001',
    customerName: 'CAS Test',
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
  bookings.push(row)
  return row
}

beforeEach(() => {
  process.env.DATA_PROVIDER = 'mock'
  bookings.length = 0
  payments.length = 0
  state.db = null
})

describe('creditBookingPaid (mock provider)', () => {
  it('adds a partial credit and keeps the booking pending', async () => {
    const row = seedBooking({ paidPaise: 40000 })
    expect(await creditBookingPaid('bk-cas-1', 30000)).toEqual({
      ok: true,
      paidPaise: 70000,
      status: 'pending',
    })
    expect(row.paidPaise).toBe(70000)
    expect(row.status).toBe('pending')
  })

  it('marks the booking paid when the credit covers the full amount', async () => {
    const row = seedBooking({ paidPaise: 80000 })
    expect(await creditBookingPaid('bk-cas-1', 20000)).toEqual({
      ok: true,
      paidPaise: 100000,
      status: 'paid',
    })
    expect(row.status).toBe('paid')
  })

  it('treats missing paidPaise as zero', async () => {
    const row = seedBooking({ paidPaise: undefined, amountPaise: 50000 })
    expect(await creditBookingPaid('bk-cas-1', 50000)).toEqual({
      ok: true,
      paidPaise: 50000,
      status: 'paid',
    })
    expect(row.paidPaise).toBe(50000)
  })

  it('refuses overpay without changing the row', async () => {
    const row = seedBooking({ paidPaise: 90000 })
    expect(await creditBookingPaid('bk-cas-1', 20000)).toEqual({ ok: false, code: 'overpay' })
    expect(row.paidPaise).toBe(90000)
    expect(row.status).toBe('pending')
  })

  it('refuses closed, missing, invalid or malformed bookings', async () => {
    seedBooking({ id: 'bk-cancelled', status: 'cancelled' })
    seedBooking({ id: 'bk-refunded', status: 'refund-done' })
    seedBooking({ id: 'bk-bad-amount', amountPaise: 0 })
    seedBooking({ id: 'bk-bad-paid', paidPaise: -1 })

    expect(await creditBookingPaid('bk-missing', 1000)).toEqual({ ok: false, code: 'no-booking' })
    expect(await creditBookingPaid('bk-cancelled', 1000)).toEqual({ ok: false, code: 'not-live' })
    expect(await creditBookingPaid('bk-refunded', 1000)).toEqual({ ok: false, code: 'not-live' })
    expect(await creditBookingPaid('bk-bad-amount', 1000)).toEqual({ ok: false, code: 'invalid' })
    expect(await creditBookingPaid('bk-bad-paid', 1000)).toEqual({ ok: false, code: 'invalid' })
    for (const bad of [0, -1, 1.5, NaN]) {
      expect(await creditBookingPaid('bk-cas-1', bad)).toEqual({ ok: false, code: 'invalid' })
    }
    expect(await creditBookingPaid('', 1000)).toEqual({ ok: false, code: 'invalid' })
  })

  it('bumpBookingPaid wraps credit and returns null on failure', async () => {
    seedBooking({ paidPaise: 0, amountPaise: 50000 })
    expect(await bumpBookingPaid('bk-cas-1', 20000)).toEqual({ paidPaise: 20000, status: 'pending' })
    expect(await bumpBookingPaid('bk-cas-1', 40000)).toBeNull()
    expect(await bumpBookingPaid('bk-missing', 1000)).toBeNull()
  })
})

describe('reverseBookingPaid and voidPaymentRow (mock provider)', () => {
  it('reverses a credit and unlocks the paid status', async () => {
    const row = seedBooking({ paidPaise: 100000, status: 'paid' })
    expect(await reverseBookingPaid('bk-cas-1', 30000)).toEqual({
      ok: true,
      paidPaise: 70000,
      status: 'pending',
    })
    expect(row.paidPaise).toBe(70000)
    expect(row.status).toBe('pending')
  })

  it('clamps at zero instead of going negative', async () => {
    const row = seedBooking({ paidPaise: 5000 })
    expect(await reverseBookingPaid('bk-cas-1', 10000)).toEqual({
      ok: true,
      paidPaise: 0,
      status: 'pending',
    })
    expect(row.paidPaise).toBe(0)
  })

  it('preserves closed booking status while reversing money', async () => {
    const row = seedBooking({ paidPaise: 20000, status: 'cancelled' })
    expect(await reverseBookingPaid('bk-cas-1', 5000)).toEqual({
      ok: true,
      paidPaise: 15000,
      status: 'cancelled',
    })
    expect(row.status).toBe('cancelled')
  })

  it('refuses missing or malformed rows and arguments', async () => {
    seedBooking({ id: 'bk-bad', paidPaise: 0, amountPaise: 0 })
    expect(await reverseBookingPaid('bk-missing', 1000)).toEqual({ ok: false, code: 'no-booking' })
    expect(await reverseBookingPaid('bk-bad', 1000)).toEqual({ ok: false, code: 'invalid' })
    for (const bad of [0, -1, 1.5, NaN]) {
      expect(await reverseBookingPaid('bk-cas-1', bad)).toEqual({ ok: false, code: 'invalid' })
    }
    expect(await reverseBookingPaid('', 1000)).toEqual({ ok: false, code: 'invalid' })
  })

  it('voids captured and created payment rows only', async () => {
    payments.push(
      { id: 'pay-cap', status: 'captured' },
      { id: 'pay-cre', status: 'created' },
      { id: 'pay-fail', status: 'failed' },
    )
    expect(await voidPaymentRow('pay-cap')).toBe(true)
    expect(payments.find((p) => p.id === 'pay-cap').status).toBe('failed')
    expect(await voidPaymentRow('pay-cre')).toBe(true)
    expect(payments.find((p) => p.id === 'pay-cre').status).toBe('failed')
    expect(await voidPaymentRow('pay-fail')).toBe(false)
    expect(await voidPaymentRow('pay-missing')).toBe(false)
    expect(await voidPaymentRow('')).toBe(false)
  })
})

describe('CAS helpers (Atlas provider)', () => {
  beforeEach(() => {
    process.env.DATA_PROVIDER = 'atlas'
  })

  it('credits a booking whose paidPaise field is missing/null via the CAS filter', async () => {
    state.db = makeAtlasDb({
      bookings: [{ _id: 'bk-a1', status: 'pending', amountPaise: 50000 }],
    })
    expect(await creditBookingPaid('bk-a1', 20000)).toEqual({
      ok: true,
      paidPaise: 20000,
      status: 'pending',
    })
    const q = state.db.calls.updateOne[0]
    expect(q.query).toEqual({
      _id: 'bk-a1',
      status: 'pending',
      $or: [{ paidPaise: { $exists: false } }, { paidPaise: null }],
    })
    expect(state.db.store.bookings[0].paidPaise).toBe(20000)

    // The second credit CASes on the now-materialized paidPaise value.
    expect(await creditBookingPaid('bk-a1', 30000)).toEqual({
      ok: true,
      paidPaise: 50000,
      status: 'paid',
    })
    expect(state.db.calls.updateOne[1].query).toEqual({
      _id: 'bk-a1',
      status: 'pending',
      paidPaise: 20000,
    })
  })

  it('re-reads and retries after a lost CAS instead of overwriting a concurrent credit', async () => {
    state.db = makeAtlasDb(
      { bookings: [{ _id: 'bk-a1', status: 'pending', amountPaise: 100000, paidPaise: 40000 }] },
      {
        updateOne({ name, store, calls, apply }) {
          if (name === 'bookings' && calls.updateOne.length === 1) {
            // Another request credited 30000 between our read and write.
            store.bookings[0].paidPaise = 70000
            return { matchedCount: 0, modifiedCount: 0 }
          }
          return apply()
        },
      },
    )
    expect(await creditBookingPaid('bk-a1', 30000)).toEqual({
      ok: true,
      paidPaise: 100000,
      status: 'paid',
    })
    expect(state.db.calls.findOne).toHaveLength(2)
    expect(state.db.calls.updateOne).toHaveLength(2)
    expect(state.db.calls.updateOne[1].query.paidPaise).toBe(70000)
    expect(state.db.store.bookings[0].paidPaise).toBe(100000)
  })

  it('reports busy after five lost CAS attempts', async () => {
    state.db = makeAtlasDb(
      { bookings: [{ _id: 'bk-a1', status: 'pending', amountPaise: 100000, paidPaise: 40000 }] },
      { updateOne: () => ({ matchedCount: 0, modifiedCount: 0 }) },
    )
    expect(await creditBookingPaid('bk-a1', 10000)).toEqual({ ok: false, code: 'busy' })
    expect(state.db.calls.updateOne).toHaveLength(5)
    expect(state.db.calls.findOne).toHaveLength(5)
    expect(state.db.store.bookings[0].paidPaise).toBe(40000)
  })

  it('applies Atlas credit failures without writing', async () => {
    state.db = makeAtlasDb({
      bookings: [
        { _id: 'bk-over', status: 'pending', amountPaise: 100000, paidPaise: 95000 },
        { _id: 'bk-cancelled', status: 'cancelled', amountPaise: 100000, paidPaise: 0 },
        { _id: 'bk-bad', status: 'pending', amountPaise: 0, paidPaise: 0 },
        { _id: 'bk-bad-paid', status: 'pending', amountPaise: 100000, paidPaise: -5 },
      ],
    })
    expect(await creditBookingPaid('bk-over', 10000)).toEqual({ ok: false, code: 'overpay' })
    expect(await creditBookingPaid('bk-cancelled', 10000)).toEqual({ ok: false, code: 'not-live' })
    expect(await creditBookingPaid('bk-missing', 10000)).toEqual({ ok: false, code: 'no-booking' })
    expect(await creditBookingPaid('bk-bad', 10000)).toEqual({ ok: false, code: 'invalid' })
    expect(await creditBookingPaid('bk-bad-paid', 10000)).toEqual({ ok: false, code: 'invalid' })
    expect(state.db.calls.updateOne).toHaveLength(0)
  })

  it('reverses with CAS retry, clamps at zero and preserves closed statuses', async () => {
    state.db = makeAtlasDb(
      {
        bookings: [
          { _id: 'bk-live', status: 'paid', amountPaise: 100000, paidPaise: 100000 },
          { _id: 'bk-closed', status: 'cancelled', amountPaise: 100000, paidPaise: 20000 },
        ],
      },
      {
        updateOne({ name, store, calls, apply }) {
          if (name === 'bookings' && calls.updateOne.length === 1) {
            store.bookings[0].paidPaise = 80000
            return { matchedCount: 0, modifiedCount: 0 }
          }
          return apply()
        },
      },
    )
    expect(await reverseBookingPaid('bk-live', 30000)).toEqual({
      ok: true,
      paidPaise: 50000,
      status: 'pending',
    })
    expect(state.db.calls.findOne).toHaveLength(2)

    expect(await reverseBookingPaid('bk-live', 99000)).toEqual({
      ok: true,
      paidPaise: 0,
      status: 'pending',
    })
    expect(await reverseBookingPaid('bk-closed', 5000)).toEqual({
      ok: true,
      paidPaise: 15000,
      status: 'cancelled',
    })
    expect(await reverseBookingPaid('bk-missing', 5000)).toEqual({ ok: false, code: 'no-booking' })
    expect(await reverseBookingPaid('bk-live', 0)).toEqual({ ok: false, code: 'invalid' })
  })

  it('reports busy after five lost reverse CAS attempts', async () => {
    state.db = makeAtlasDb(
      { bookings: [{ _id: 'bk-live', status: 'pending', amountPaise: 100000, paidPaise: 50000 }] },
      { updateOne: () => ({ matchedCount: 0, modifiedCount: 0 }) },
    )
    expect(await reverseBookingPaid('bk-live', 10000)).toEqual({ ok: false, code: 'busy' })
    expect(state.db.calls.updateOne).toHaveLength(5)
  })

  it('voids payments matching captured/created and tolerates matchedCount-or-modifiedCount shapes', async () => {
    state.db = makeAtlasDb({
      payments: [
        { _id: 'pay-cap', status: 'captured' },
        { _id: 'pay-cre', status: 'created' },
        { _id: 'pay-fail', status: 'failed' },
      ],
    })
    expect(await voidPaymentRow('pay-cap')).toBe(true)
    expect(state.db.store.payments[0].status).toBe('failed')
    expect(state.db.calls.updateOne[0].query).toEqual({
      _id: 'pay-cap',
      status: { $in: ['captured', 'created'] },
    })
    expect(await voidPaymentRow('pay-cre')).toBe(true)
    expect(await voidPaymentRow('pay-fail')).toBe(false)
    expect(await voidPaymentRow('pay-missing')).toBe(false)
    expect(await voidPaymentRow('')).toBe(false)

    state.db.store.payments.push({ _id: 'pay-mod', status: 'captured' })
    state.db.collection('payments').updateOne = async () => ({ modifiedCount: 1 })
    expect(await voidPaymentRow('pay-mod')).toBe(true)
    expect(state.db.store.payments.find((p) => p._id === 'pay-mod').status).toBe('failed')
  })
})
