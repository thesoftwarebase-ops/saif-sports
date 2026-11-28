import { describe, expect, it } from 'vitest'
import { buildMoneyCsv, courtOfSlot, inrCsv, sportOfSlot, sumTallies, timeOfSlot } from '@/lib/money-csv.js'

const tally = (over = {}) => ({
  inOnline: 24000,
  inCash: 0,
  inGpay: 0,
  inTotal: 24000,
  inOpen: 0,
  inSettled: 24000,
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
  failedCount: 0,
  failedTotal: 0,
  gap: 0,
  bookings: 1,
  ...over,
})

const line = (over = {}) => ({
  section: 'in',
  method: 'online',
  player: 'Row, "Prove"',
  phone: '+919000000001',
  bookingId: 'b1',
  avatar: null,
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
  note: 'Note, with comma',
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

function csv(s, scope = 'day', period = '2026-11-26') {
  return buildMoneyCsv({
    scope,
    period,
    generatedAt: '2026-11-27T00:00:00.000Z',
    generatedBy: 'owner@saif',
    days: s,
  })
}

describe('money csv', () => {
  it('starts with a BOM, forces comma parsing, and uses CRLF', () => {
    const out = csv([{ date: '2026-11-26', tally: tally(), lines: [line()], gaps: { under: [], over: [] } }])
    expect(out.charCodeAt(0)).toBe(0xfeff)
    expect(out).toContain('sep=,')
    expect(out).toContain('\r\n')
    expect(out).not.toMatch(/[^\r]\n/)
    expect(out.endsWith('\r\n')).toBe(true)
  })

  it('keeps every row on one steady grid', () => {
    const out = csv([
      { date: '2026-11-26', tally: tally(), lines: [line()], gaps: { under: [], over: [] } },
      { date: '2026-11-27', tally: tally(), lines: [line({ bookingId: 'b2' })], gaps: { under: [], over: [] } },
    ])
    const rows = out.split('\r\n').filter((l) => l.length > 0)
    for (const r of rows) {
      const bare = r.replace(/\uFEFF/, '')
      if (bare === 'sep=,') continue
      const stripped = r.replace(/"([^"]|"")*"/g, 'Q')
      expect(stripped.split(',').length).toBe(28)
    }
  })

  it('holds raw data with no advice text', () => {
    const out = csv([{ date: '2026-11-26', tally: tally(), lines: [line()], gaps: { under: [], over: [] } }])
    expect(out).not.toContain('HOW TO READ')
    expect(out).not.toContain('CHEAT SHEET')
    expect(out).not.toContain('Verify')
    expect(out).not.toContain('Check 1')
    expect(out).toContain('SCOPE TOTALS')
    expect(out).toContain('DAY TOTALS')
    expect(out).toContain('GAP ROWS')
    expect(out).toContain('ALL ORDER ROWS')
    expect(out).toContain('END OF FILE')
  })

  it('escapes commas and quotes so Excel keeps one cell', () => {
    const out = csv([{ date: '2026-11-26', tally: tally(), lines: [line()], gaps: { under: [], over: [] } }])
    expect(out).toContain('"Row, ""Prove"""')
    expect(out).toContain('"Note, with comma"')
  })

  it('keeps amounts numeric with two decimals for SUM', () => {
    expect(inrCsv(120000)).toBe('1200.00')
    expect(inrCsv(0)).toBe('0.00')
    const out = csv([{ date: '2026-11-26', tally: tally(), lines: [line()], gaps: { under: [], over: [] } }])
    expect(out).toContain('240.00')
  })

  it('splits the slot into sport, court, and time', () => {
    expect(courtOfSlot('Cricket / Football · Court 1 · 07:00–08:00')).toBe('Court 1')
    expect(sportOfSlot('Cricket / Football · Court 1 · 07:00–08:00')).toBe('Cricket / Football')
    expect(timeOfSlot('Cricket / Football · Court 1 · 07:00–08:00')).toBe('07:00–08:00')
    expect(courtOfSlot('odd')).toBe('')
    const out = csv([{ date: '2026-11-26', tally: tally(), lines: [line()], gaps: { under: [], over: [] } }])
    expect(out).toContain('Sport,Court,Time')
  })

  it('adds scope totals and names gap rows biggest first', () => {
    const days = [
      { date: '2026-11-26', tally: tally({ gap: 5000, inTotal: 29000 }), lines: [line()], gaps: { under: [{ bookingId: 'b-small', player: 'Small', slot: 'S', amount: 100 }], over: [] } },
      { date: '2026-11-27', tally: tally({ gap: -2000, inTotal: 22000 }), lines: [line({ bookingId: 'b2' })], gaps: { under: [{ bookingId: 'b-big', player: 'Big', slot: 'S', amount: 9000 }, { bookingId: 'b-tiny', player: 'Tiny', slot: 'S', amount: 50 }], over: [] } },
    ]
    const out = csv(days, 'month', '2026-11')
    const bigAt = out.indexOf('b-big')
    const tinyAt = out.indexOf('b-tiny')
    expect(bigAt).toBeLessThan(tinyAt)
    const summed = sumTallies(days.map((d) => d.tally))
    expect(summed.inTotal).toBe(51000)
    expect(summed.gap).toBe(3000)
  })

  it('covers every filter as its own column and section', () => {
    const out = csv([
      {
        date: '2026-11-26',
        tally: tally(),
        lines: [line(), line({ section: 'out', method: 'cash' }), line({ section: 'failed', method: 'online' }), line({ section: 'extras', tag: 'Bat' })],
        gaps: { under: [], over: [] },
      },
    ])
    expect(out).toContain('Section,Player,Phone,Booking ID,Status')
    expect(out).toContain('Money in')
    expect(out).toContain('Refund out')
    expect(out).toContain('Failed payment')
    expect(out).toContain('Extra charge')
    expect(out).toContain('Booking room')
  })

  it('marks one payment split across slots, and the amounts still add up', () => {
    const at = '2026-11-27T10:00:00.000Z'
    const split = [0, 1, 2, 3].map((i) =>
      line({ bookingId: `b${i}`, orderId: 'order-sp', amount: 25000, method: 'cash', createdAt: at, note: '' }),
    )
    const out = csv([{ date: '2026-11-26', tally: tally(), lines: split, gaps: { under: [], over: [] } }])
    const rows = out.split('\r\n').filter((r) => r.includes('one payment, split across 4 slots'))
    expect(rows).toHaveLength(4)
    // The four rows are ONE ₹1,000 payment: their amounts sum to exactly that.
    const sum = split.reduce((n, l) => n + l.amount, 0)
    expect(sum).toBe(100000)
    expect(rows.every((r) => r.includes('250.00'))).toBe(true)
  })

  it('stays readable with an empty period', () => {    const out = csv([{ date: '2026-11-26', tally: tally({ bookings: 0, inTotal: 0, outTotal: 0, expected: 0, owed: 0, gap: 0 }), lines: [], gaps: { under: [], over: [] } }])
    expect(out).toContain('No gap rows')
    expect(out).toContain('No rows in this period')
  })

  it('ranges cover the full month and year', { timeout: 30000 }, async () => {
    const { getMoneyRange } = await import('@/lib/reconcile.js')
    const one = await getMoneyRange({ date: '2026-11-26' })
    expect(one.scope).toBe('day')
    expect(one.days).toHaveLength(1)
    const month = await getMoneyRange({ month: '2026-02' })
    expect(month.scope).toBe('month')
    expect(month.days.length).toBeGreaterThanOrEqual(28)
    const year = await getMoneyRange({ year: '2026' })
    expect(year.scope).toBe('year')
    expect(year.days).toHaveLength(365)
    const out = csv(month.days.slice(0, 2), 'month', '2026-02')
    expect(out).toContain('2026-02')
  })
})
