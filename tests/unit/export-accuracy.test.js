import { describe, expect, it } from 'vitest'
import { buildMoneyCsv } from '@/lib/money-csv.js'
import { moneyPdfBuffer } from '@/lib/money-pdf.js'

/*
 * Accuracy proof for the exports: the CSV and the PDF must carry the
 * EXACT figures the tallies hold — nothing rounded, renamed, dropped, or
 * double-counted. The days below are hand-built with known numbers.
 */

const tally = (over = {}) => ({
  inOnline: 0,
  inCash: 0,
  inGpay: 0,
  inTotal: 0,
  inOpen: 0,
  inSettled: 0,
  outTotal: 0,
  outCash: 0,
  outGpay: 0,
  outCount: 0,
  expected: 0,
  expectedBooking: 0,
  expectedSettled: 0,
  owed: 0,
  owedShut: 0,
  owedShutCount: 0,
  refundsOwed: 0,
  refundsOwedCount: 0,
  failedCount: 0,
  failedTotal: 0,
  gap: 0,
  bookings: 0,
  ...over,
})

const day1 = {
  date: '2099-12-01',
  tally: tally({
    inOnline: 90000,
    inCash: 30000,
    inTotal: 120000,
    inSettled: 120000,
    outTotal: 10000,
    outCash: 10000,
    outCount: 1,
    expected: 120000,
    expectedBooking: 120000,
    owed: 25000,
    owedShut: 5000,
    owedShutCount: 1,
    refundsOwed: 15000,
    refundsOwedCount: 1,
    failedCount: 2,
    failedTotal: 7000,
    gap: 0,
    bookings: 3,
  }),
  lines: [],
  gaps: { under: [], over: [] },
}
const day2 = {
  date: '2099-12-02',
  tally: tally({
    inGpay: 50000,
    inTotal: 50000,
    inSettled: 50000,
    expected: 45000,
    expectedBooking: 45000,
    owed: 12000,
    gap: 5000,
    bookings: 2,
  }),
  lines: [],
  gaps: { under: [{ bookingId: 'b2', player: 'Short Pay', slot: 'C · Court 1 · 07:00–08:00', amount: 5000 }], over: [] },
}
const total = {
  inOnline: 90000,
  inCash: 30000,
  inGpay: 50000,
  inTotal: 170000,
  inOpen: 0,
  inSettled: 170000,
  outTotal: 10000,
  outCash: 10000,
  outGpay: 0,
  outCount: 1,
  expected: 165000,
  expectedBooking: 165000,
  expectedSettled: 0,
  owed: 37000,
  owedShut: 5000,
  owedShutCount: 1,
  refundsOwed: 15000,
  refundsOwedCount: 1,
  failedCount: 2,
  failedTotal: 7000,
  gap: 5000,
  bookings: 5,
}

function csv() {
  return buildMoneyCsv({
    scope: 'month',
    period: '2099-12',
    generatedAt: '2099-12-03T00:00:00.000Z',
    generatedBy: 'owner@saif',
    days: [day1, day2],
  })
}

function inr(n) {
  return (n / 100).toFixed(2)
}

describe('export accuracy', () => {
  it('CSV scope totals equal the sum of the day tallies, column by column', () => {
    const rows = csv().split('\r\n').map((r) => r.replace(/^\uFEFF/, ''))
    const scopeHeaderAt = rows.findIndex((r) => r.startsWith('SCOPE TOTALS'))
    const header = rows[scopeHeaderAt + 1].split(',')
    const scope = rows[scopeHeaderAt + 2].split(',')
    const t = total
    const expected = {
      'In total INR': inr(t.inTotal),
      'In online INR': inr(t.inOnline),
      'In cash INR': inr(t.inCash),
      'In GPay INR': inr(t.inGpay),
      'Out total INR': inr(t.outTotal),
      'Out cash INR': inr(t.outCash),
      'Out GPay INR': inr(t.outGpay),
      'Expected INR': inr(t.expected),
      'Expected bookings INR': inr(t.expectedBooking),
      'Owed INR': inr(t.owed),
      'Owed on shut blocks INR': inr(t.owedShut),
      'Refunds owed INR': inr(t.refundsOwed),
      'Failed total INR': inr(t.failedTotal),
      'Gap INR': inr(t.gap),
    }
    for (const [name, value] of Object.entries(expected)) {
      const at = header.indexOf(name)
      expect(at).toBeGreaterThanOrEqual(0)
      expect(scope[at]).toBe(value)
    }
    // Counts are exact integers.
    expect(scope[header.indexOf('Bookings')]).toBe(String(t.bookings))
    expect(scope[header.indexOf('Out count')]).toBe(String(t.outCount))
    expect(scope[header.indexOf('Owed on shut count')]).toBe(String(t.owedShutCount))
    expect(scope[header.indexOf('Refunds owed count')]).toBe(String(t.refundsOwedCount))
    expect(scope[header.indexOf('Failed count')]).toBe(String(t.failedCount))
  })

  it('CSV day rows match each day tally exactly', () => {
    const rows = csv().split('\r\n')
    const at = rows.findIndex((r) => r.startsWith('DAY TOTALS'))
    const header = rows[at + 1].split(',')
    const d1 = rows[at + 2].split(',')
    const d2 = rows[at + 3].split(',')
    expect(d1[header.indexOf('Date')]).toBe('2099-12-01')
    expect(d2[header.indexOf('Date')]).toBe('2099-12-02')
    expect(d1[header.indexOf('In total INR')]).toBe(inr(120000))
    expect(d2[header.indexOf('In total INR')]).toBe(inr(50000))
    expect(d1[header.indexOf('Gap INR')]).toBe(inr(0))
    expect(d2[header.indexOf('Gap INR')]).toBe(inr(5000))
    expect(d1[header.indexOf('Verdict')]).toBe('refunds to hand over')
    expect(d2[header.indexOf('Verdict')]).toBe('does not tally')
  })

  it('CSV gap rows name the exact booking and amount', () => {
    const rows = csv().split('\r\n')
    const at = rows.findIndex((r) => r.startsWith('GAP ROWS'))
    const header = rows[at + 1].split(',')
    const gap = rows[at + 2].split(',')
    expect(gap[header.indexOf('Date')]).toBe('2099-12-02')
    expect(gap[header.indexOf('Booking ID')]).toBe('b2')
    expect(gap[header.indexOf('Difference INR')]).toBe(inr(5000))
  })

  it('the PDF carries the same headline figures', async () => {
    const buf = await moneyPdfBuffer({
      scope: 'month',
      period: '2099-12',
      generatedAt: '2099-12-03T00:00:00.000Z',
      generatedBy: 'owner@saif',
      days: [day1, day2],
    })
    const raw = buf.toString('latin1')
    // Same numbers, formatted for the page (Rs. with Indian grouping).
    expect(raw).toContain('Rs. 1,700.00') // in total
    expect(raw).toContain('Rs. 1,650.00') // expected
    expect(raw).toContain('Rs. 370.00') // owed
    expect(raw).toContain('Rs. 50.00') // gap
    expect(raw).toContain('2099-12-01')
    expect(raw).toContain('2099-12-02')
    expect(raw).toContain('What each column means')
  })
})
