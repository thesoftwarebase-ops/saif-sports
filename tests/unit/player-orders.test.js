import { describe, expect, it } from 'vitest'
import { playerOrderView, playerTotals } from '@/lib/player-orders.js'

const slot = (over = {}) => ({
  id: 'b1',
  status: 'paid',
  shut: false,
  amountPaise: 120000,
  paidPaise: 120000,
  ...over,
})
const charge = (over = {}) => ({
  id: 'x1',
  bookingId: 'b1',
  status: 'pending',
  amountPaise: 40000,
  onOrder: false,
  ...over,
})

describe('player order money', () => {
  it('does not count a paid extra as owed, but records it as collected', () => {
    const t = playerTotals({
      slotDetails: [slot(), slot({ id: 'b2' }), slot({ id: 'b3', status: 'cancelled' })],
      chargeLines: [charge({ status: 'paid', amountPaise: 60000 })],
      dueAll: 0,
    })
    expect(t.payableDue).toBe(0)
    expect(t.shutDue).toBe(0)
    expect(t.paidExtras).toBe(60000)
  })

  it('includes an open charge on a pending live slot', () => {
    const t = playerTotals({
      slotDetails: [slot({ status: 'pending', paidPaise: 24000 })],
      chargeLines: [charge()],
      dueAll: 136000,
    })
    expect(t.payableDue).toBe(136000)
    expect(t.shutDue).toBe(0)
  })

  it('moves a shut balance out of payable into refund-to-follow', () => {
    const t = playerTotals({
      slotDetails: [slot({ status: 'pending', paidPaise: 18000, shut: true })],
      chargeLines: [],
      dueAll: 102000,
    })
    expect(t.payableDue).toBe(0)
    expect(t.shutDue).toBe(102000)
  })

  it('keeps shut money separate while still collecting the live part', () => {
    const t = playerTotals({
      slotDetails: [
        slot({ id: 'live', status: 'pending', paidPaise: 24000 }),
        slot({ id: 'shut', status: 'pending', paidPaise: 18000, shut: true }),
      ],
      chargeLines: [
        charge({ id: 'order-charge', onOrder: true, amountPaise: 10000 }),
        charge({ id: 'shut-charge', bookingId: 'shut', amountPaise: 5000 }),
      ],
      dueAll: 183000,
    })
    expect(t.payableDue).toBe(106000)
    expect(t.shutDue).toBe(77000)
  })
})

describe('player order buckets', () => {
  it('counts orders, not slots, and keeps paid/club-shut out of owed', () => {
    const view = playerOrderView(
      [
        { id: 'owed-1', date: '2099-06-03', payableDue: 136000, shutDue: 0, liveSlots: 2 },
        { id: 'shut-1', date: '2099-06-02', payableDue: 0, shutDue: 102000, liveSlots: 1 },
        { id: 'shut-paid', date: '2099-06-05', payableDue: 0, shutDue: 0, hasShutLive: true, liveSlots: 1 },
        { id: 'paid-1', date: '2099-06-04', payableDue: 0, shutDue: 0, liveSlots: 3 },
        { id: 'history-1', date: '2099-05-30', payableDue: 0, shutDue: 0, liveSlots: 0 },
        { id: 'history-2', date: '2099-06-01', payableDue: 0, shutDue: 0, liveSlots: 1 },
      ],
      '2099-06-03',
    )
    expect(view.owed.map((o) => o.id)).toEqual(['owed-1'])
    expect(view.shut.map((o) => o.id)).toEqual(['shut-1', 'shut-paid'])
    expect(view.paidUpcoming.map((o) => o.id)).toEqual(['paid-1'])
    expect(view.history.map((o) => o.id)).toEqual(['history-2', 'history-1'])
    expect(view.owedCount).toBe(1)
    expect(view.owedTotal).toBe(136000)
  })
})
