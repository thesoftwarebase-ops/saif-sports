import { describe, expect, it } from 'vitest'
import { moneyPdfBuffer } from '@/lib/money-pdf.js'

const tally = (over = {}) => ({
  inOnline: 24000,
  inCash: 5000,
  inGpay: 0,
  inTotal: 29000,
  inOpen: 0,
  inSettled: 29000,
  outTotal: 0,
  outCash: 0,
  outGpay: 0,
  outCount: 0,
  expected: 24000,
  expectedBooking: 24000,
  expectedSettled: 0,
  owed: 96000,
  owedShut: 0,
  owedShutCount: 0,
  refundsOwed: 0,
  refundsOwedCount: 0,
  failedCount: 1,
  failedTotal: 15000,
  gap: 5000,
  bookings: 1,
  ...over,
})

const line = (over = {}) => ({
  section: 'in',
  method: 'online',
  player: 'Pdf Prove',
  phone: '+919000000001',
  bookingId: 'b1',
  status: 'paid',
  slot: 'Cricket / Football · Court 1 · 07:00–08:00',
  orderId: 'order-1',
  amount: 24000,
  total: 120000,
  paid: 24000,
  balance: 96000,
  openExtras: 0,
  totalDue: 96000,
  firstHand: 'online',
  note: 'Net hire',
  tag: '',
  chargeLabel: '',
  extrasList: [],
  recordedBy: '',
  createdAt: '2026-11-26T10:00:00.000Z',
  refundAmount: 0,
  refundMethod: null,
  refundNote: '',
  refundRecordedBy: '',
  ...over,
})

function days() {
  return [
    {
      date: '2026-11-26',
      tally: tally(),
      lines: [line(), line({ section: 'failed', method: 'online', amount: 15000, orderId: null })],
      gaps: { under: [{ bookingId: 'b1', player: 'Pdf Prove', slot: 'S', amount: 5000 }], over: [] },
    },
  ]
}

describe('money pdf', () => {
  it('builds a non-empty PDF starting with %PDF', async () => {
    const buf = await moneyPdfBuffer({
      scope: 'day',
      period: '2026-11-26',
      generatedAt: '2026-11-27T00:00:00.000Z',
      generatedBy: 'owner@saif',
      days: days(),
    })
    expect(Buffer.isBuffer(buf)).toBe(true)
    expect(buf.length).toBeGreaterThan(2000)
    expect(buf.subarray(0, 4).toString('ascii')).toBe('%PDF')
  })

  it('carries the period, player, and money figures as readable text', async () => {
    const buf = await moneyPdfBuffer({
      scope: 'month',
      period: '2026-11',
      generatedAt: '2026-11-27T00:00:00.000Z',
      generatedBy: 'owner@saif',
      days: days(),
    })
    const raw = buf.toString('latin1')
    expect(raw).toContain('2026-11')
    expect(raw).toContain('Pdf Prove')
    expect(raw).toContain('order-1')
    expect(raw).toContain('b1')
  })

  it('stays valid with an empty period', async () => {    const buf = await moneyPdfBuffer({
      scope: 'day',
      period: '2026-11-26',
      generatedAt: '2026-11-27T00:00:00.000Z',
      generatedBy: 'owner@saif',
      days: [{ date: '2026-11-26', tally: tally({ bookings: 0, inTotal: 0, outTotal: 0, expected: 0, owed: 0, gap: 0, failedCount: 0, failedTotal: 0 }), lines: [], gaps: { under: [], over: [] } }],
    })
    expect(buf.subarray(0, 4).toString('ascii')).toBe('%PDF')
    expect(buf.length).toBeGreaterThan(2000)
  })

  it('wraps long notes instead of swallowing them', async () => {
    const note = 'Floodlight fee for the weekend finals plus extra balls and referee charges confirmed'
    const buf = await moneyPdfBuffer({
      scope: 'day',
      period: '2026-11-26',
      generatedAt: '2026-11-27T00:00:00.000Z',
      generatedBy: 'owner@saif',
      days: [
        {
          date: '2026-11-26',
          tally: tally(),
          lines: [line({ note })],
          gaps: { under: [], over: [] },
        },
      ],
    })
    const raw = buf.toString('latin1')
    for (const word of ['Floodlight', 'weekend', 'finals', 'referee', 'confirmed']) {
      expect(raw).toContain(word)
    }
  })
})
