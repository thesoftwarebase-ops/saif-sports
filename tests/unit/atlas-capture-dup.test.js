import { beforeEach, describe, expect, it, vi } from 'vitest'

process.env.DATA_PROVIDER = 'atlas'

const state = vi.hoisted(() => ({
  db: null,
}))

vi.mock('@/lib/quote.js', () => ({
  quoteBooking: async () => ({ lines: [], totalPaise: 0, advancePaise: 0 }),
}))
vi.mock('@/data/site', () => ({
  getSettings: async () => ({ unpaidExpiryMinutes: 30 }),
}))
vi.mock('@/lib/db', () => ({
  getDb: async () => state.db,
  toPlain: (d) => d,
}))

import { applyCapture } from '@/lib/payments.js'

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
      if ('$ne' in cond) {
        if (doc[key] === cond.$ne) return false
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

function makeDb({ intent, onInsertOne } = {}) {
  const store = {
    bookings: [],
    payments: [],
    slotHolds: [{ _id: 'hold-1', orderId: intent._id }, { _id: 'hold-2', orderId: 'order_OTHER' }],
    bookingIntents: intent ? [{ ...intent }] : [],
    extraCharges: [],
  }
  const ops = []
  function collection(name) {
    return {
      find(query = {}) {
        const rows = store[name].filter((d) => matches(d, query))
        const chain = {
          project(projection) {
            return {
              toArray: async () =>
                rows.map((d) => {
                  if (!projection) return d
                  const out = {}
                  for (const k of Object.keys(projection)) out[k] = d[k]
                  return out
                }),
            }
          },
          toArray: async () => rows,
        }
        return chain
      },
      async findOne(query = {}) {
        return store[name].find((d) => matches(d, query)) ?? null
      },
      async insertOne(doc) {
        ops.push({ op: 'insertOne', name, doc })
        if (onInsertOne) {
          const result = onInsertOne({ name, doc, store })
          if (result instanceof Error) throw result
        }
        store[name].push(doc)
        return { acknowledged: true }
      },
      async deleteMany(query = {}) {
        ops.push({ op: 'deleteMany', name, query })
        const before = store[name].length
        store[name] = store[name].filter((d) => !matches(d, query))
        return { deletedCount: before - store[name].length }
      },
      async updateOne(query = {}, update = {}) {
        ops.push({ op: 'updateOne', name, query, update })
        const doc = store[name].find((d) => matches(d, query))
        if (!doc) return { matchedCount: 0, modifiedCount: 0 }
        Object.assign(doc, update.$set ?? {})
        return { matchedCount: 1, modifiedCount: 1 }
      },
      async updateMany(query = {}, update = {}) {
        ops.push({ op: 'updateMany', name, query, update })
        let count = 0
        for (const doc of store[name]) {
          if (!matches(doc, query)) continue
          Object.assign(doc, update.$set ?? {})
          count += 1
        }
        return { matchedCount: count, modifiedCount: count }
      },
    }
  }
  return { store, ops, collection }
}

const INTENT = {
  _id: 'order_DUP1',
  userPhone: '+919000000001',
  customerName: 'Dup Test',
  sportSlug: 'cricket-football',
  date: '2099-01-01',
  mode: 'advance',
  lines: [
    {
      courtId: 'ctf-1',
      slotStart: '07:00',
      slotEnd: '07:30',
      pricePaise: 100000,
      advancePaise: 30000,
    },
    {
      courtId: 'ctf-1',
      slotStart: '07:30',
      slotEnd: '08:00',
      pricePaise: 50000,
      advancePaise: 15000,
    },
  ],
  unpaidExpiresAt: '2099-01-01T00:30:00.000Z',
  createdAt: '2099-01-01T00:00:00.000Z',
}

function dupError() {
  return Object.assign(new Error('E11000 duplicate key error'), { code: 11000 })
}

beforeEach(() => {
  state.db = null
})

describe('Atlas capture duplicate-key handling', () => {
  it('treats a dup as a raced no-op when a live booking for this order exists, cleaning only its own rows', async () => {
    let bookingsInserted = 0
    state.db = makeDb({
      intent: INTENT,
      onInsertOne({ name, doc, store }) {
        if (name !== 'bookings') return null
        bookingsInserted += 1
        if (bookingsInserted === 2) {
          // A racing delivery of the same order won after our pre-check.
          store.bookings.push({
            _id: 'bk-race',
            orderId: 'order_DUP1',
            status: 'paid',
            courtId: 'ctf-1',
            date: '2099-01-01',
            slotStart: '07:00',
          })
          return dupError()
        }
        return null
      },
    })

    const result = await applyCapture({
      orderId: 'order_DUP1',
      outcome: 'captured',
      paymentId: 'pay_DUP1',
      amountPaise: 45000,
      currency: 'INR',
    })
    expect(result).toEqual({
      applied: 0,
      status: 'captured',
      bookings: ['bk-race'],
      raced: true,
    })
    // Our partial booking + payment rows were removed; the winner remains.
    expect(state.db.store.bookings.map((b) => b._id)).toEqual(['bk-race'])
    expect(state.db.store.payments).toHaveLength(0)
    // Holds + intent for this order were released; another order's hold stays.
    expect(state.db.store.slotHolds.map((h) => h.orderId)).toEqual(['order_OTHER'])
    expect(state.db.store.bookingIntents).toHaveLength(0)

    const bookingDeletes = state.db.ops.filter(
      (o) => o.op === 'deleteMany' && o.name === 'bookings',
    )
    expect(bookingDeletes).toHaveLength(1)
    expect(bookingDeletes[0].query._id.$in).toHaveLength(1)
    const paymentDeletes = state.db.ops.filter(
      (o) => o.op === 'deleteMany' && o.name === 'payments',
    )
    expect(paymentDeletes).toHaveLength(1)
    expect(paymentDeletes[0].query._id.$in).toHaveLength(1)
    const intentDeletes = state.db.ops.filter(
      (o) => o.op === 'deleteMany' && o.name === 'bookingIntents',
    )
    expect(intentDeletes).toHaveLength(1)
    expect(intentDeletes[0].query).toEqual({ _id: 'order_DUP1' })
  })

  it('surfaces coded taken (409) when the slot was won by another order and no live row exists for this order', async () => {
    let bookingsInserted = 0
    state.db = makeDb({
      intent: INTENT,
      onInsertOne({ name, doc, store }) {
        if (name !== 'bookings') return null
        bookingsInserted += 1
        if (bookingsInserted === 2) {
          store.bookings.push({
            _id: 'bk-other-winner',
            orderId: 'order_OTHER',
            status: 'paid',
            courtId: 'ctf-1',
            date: '2099-01-01',
            slotStart: '07:30',
          })
          return dupError()
        }
        return null
      },
    })

    await expect(
      applyCapture({
        orderId: 'order_DUP1',
        outcome: 'captured',
        paymentId: 'pay_DUP1',
        amountPaise: 45000,
        currency: 'INR',
      }),
    ).rejects.toMatchObject({ code: 'taken', status: 409 })

    // Only the other order's booking survives; our partial rows are gone.
    expect(state.db.store.bookings.map((b) => b._id)).toEqual(['bk-other-winner'])
    expect(state.db.store.payments).toHaveLength(0)
    expect(state.db.store.slotHolds.map((h) => h.orderId)).toEqual(['order_OTHER'])
    expect(state.db.store.bookingIntents).toHaveLength(0)
    const holdsDeletes = state.db.ops.filter(
      (o) => o.op === 'deleteMany' && o.name === 'slotHolds',
    )
    expect(holdsDeletes).toHaveLength(1)
    expect(holdsDeletes[0].query).toEqual({ orderId: 'order_DUP1' })
  })
})
