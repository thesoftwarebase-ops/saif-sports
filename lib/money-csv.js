/*
 * Money CSV: raw data only, no advice. One pure builder so the API route
 * and the unit test share the same file. The whole period is here with
 * no exceptions: scope totals, one row per day, gap rows, then every
 * order row with every column. CSV has no styling — the grid is kept
 * steady instead: every row carries exactly WIDTH columns so nothing
 * shifts between sections. Amounts are plain numbers in rupees with two
 * decimals (SUM works). Text is CSV-escaped. The first line is sep=, so
 * Excel uses commas even on locales whose list separator is a semicolon.
 * BOM plus CRLF so Excel on Windows opens it correctly.
 */

function cell(value) {
  if (value === null || value === undefined) return ''
  const s = String(value)
  if (s.includes('"') || s.includes(',') || s.includes('\n') || s.includes('\r')) {
    return `"${s.replace(/"/g, '""')}"`
  }
  return s
}

// Every row below carries exactly WIDTH cells. Banner rows fill column A
// (and B for a value) and leave the rest empty, so column C in DAY TOTALS
// is still column C in ALL ORDER ROWS.
const WIDTH = 28

function row(cells) {
  const padded = [...cells]
  while (padded.length < WIDTH) padded.push('')
  return padded.slice(0, WIDTH).map(cell).join(',')
}

const blank = () => ''

// Paise (integer) to rupees with two decimals, as a plain number Excel
// can add. 120000 -> "1200.00". Anything odd becomes "0.00", never blank,
// so a column always SUMs.
export function inrCsv(paise) {
  const n = typeof paise === 'number' && Number.isFinite(paise) ? paise : 0
  return (n / 100).toFixed(2)
}

function sectionName(section) {
  if (section === 'in') return 'Money in'
  if (section === 'out') return 'Refund out'
  if (section === 'owed') return 'Still owed'
  if (section === 'refundsOwed') return 'Refund to hand over'
  if (section === 'failed') return 'Failed payment'
  if (section === 'extras') return 'Extra charge'
  return String(section ?? '')
}

function verdictOf(tally) {
  const empty = tally.bookings === 0 && tally.inTotal === 0 && tally.outTotal === 0
  if (empty) return 'empty'
  if (tally.gap !== 0) return 'does not tally'
  if (tally.refundsOwedCount > 0) return 'refunds to hand over'
  return 'tallied'
}

// Slot shape is "Sport · Court · 07:00–08:00". Each part gets its own
// column so the file filters by sport or court. When the shape is odd
// the full slot still carries the truth and the parts stay empty.
function slotParts(slot) {
  if (typeof slot !== 'string' || slot.length === 0) return { sport: '', court: '', time: '' }
  const parts = slot.split('·').map((s) => s.trim())
  if (parts.length >= 3) return { sport: parts[0] ?? '', court: parts[1] ?? '', time: parts.slice(2).join(' · ') }
  return { sport: '', court: '', time: '' }
}

export function courtOfSlot(slot) {
  return slotParts(slot).court
}

export function sportOfSlot(slot) {
  return slotParts(slot).sport
}

export function timeOfSlot(slot) {
  return slotParts(slot).time
}

function noteOf(line) {
  const bits = []
  if (line.tag) bits.push(`Extra charge: ${line.orderWide ? '(whole order) ' : ''}${line.tag}`)
  if (line.section === 'owed' && Array.isArray(line.extrasList) && line.extrasList.length > 0) {
    bits.push(line.extrasList.map((c) => `${c.label} ${inrCsv(c.amount)}`).join('; '))
  }
  if (line.chargeLabel) bits.push(`Settles ${line.chargeLabel}`)
  if (line.note) bits.push(line.note)
  if (line.section === 'in' && line.refundNote) bits.push(`Refund note: ${line.refundNote}`)
  return bits.join(' | ')
}

function recordedByOf(line) {
  if (line.section === 'out' && line.recordedBy) return line.recordedBy
  if (line.section === 'in' && line.refundRecordedBy) return line.refundRecordedBy
  if (line.section === 'extras' && line.recordedBy) return line.recordedBy
  return ''
}

export function sumTallies(tallies) {
  const t = {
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
  }
  for (const x of tallies) {
    if (!x) continue
    for (const k of Object.keys(t)) t[k] += Number(x[k] ?? 0) || 0
  }
  return t
}

const DAY_HEADER = [
  'Date',
  'Bookings',
  'In total INR',
  'In online INR',
  'In cash INR',
  'In GPay INR',
  'In open INR',
  'In settled INR',
  'Out total INR',
  'Out cash INR',
  'Out GPay INR',
  'Out count',
  'Expected INR',
  'Expected bookings INR',
  'Expected settled extras INR',
  'Owed INR',
  'Owed on shut blocks INR',
  'Owed on shut count',
  'Refunds owed INR',
  'Refunds owed count',
  'Failed count',
  'Failed total INR',
  'Gap INR',
  'Verdict',
]

function dayRow(date, tally) {
  return [
    date,
    tally.bookings,
    inrCsv(tally.inTotal),
    inrCsv(tally.inOnline),
    inrCsv(tally.inCash),
    inrCsv(tally.inGpay),
    inrCsv(tally.inOpen),
    inrCsv(tally.inSettled),
    inrCsv(tally.outTotal),
    inrCsv(tally.outCash),
    inrCsv(tally.outGpay),
    tally.outCount,
    inrCsv(tally.expected),
    inrCsv(tally.expectedBooking),
    inrCsv(tally.expectedSettled),
    inrCsv(tally.owed),
    inrCsv(tally.owedShut),
    tally.owedShutCount,
    inrCsv(tally.refundsOwed),
    tally.refundsOwedCount,
    tally.failedCount,
    inrCsv(tally.failedTotal),
    inrCsv(tally.gap),
    verdictOf(tally),
  ]
}

const DETAIL_HEADER = [
  'Date',
  'Section',
  'Player',
  'Phone',
  'Booking ID',
  'Status',
  'Sport',
  'Court',
  'Time',
  'Slot (full)',
  'Method',
  'Amount INR',
  'Total INR',
  'Paid INR',
  'Balance INR',
  'Open extras INR',
  'Total due INR',
  'Extra charge',
  'Settles charge',
  'Order ID',
  'Booking room',
  'Note',
  'Recorded by',
  'Refund amount INR',
  'Refund method',
  'Refund note',
  'Refund recorded by',
  'Time (ISO)',
]

const SECTION_ORDER = { in: 0, out: 1, owed: 2, refundsOwed: 3, failed: 4, extras: 5 }

// How many payment rows make up ONE payment. A counter payment for a
// whole order is written as one row per slot (each slot must know what
// it holds), so the export says "one payment, split across N slots" and
// the auditor never reads it as N separate payments.
function splitCounts(lines) {
  const counts = new Map()
  for (const l of lines) {
    if (l.section !== 'in' || l.chargeLabel || !l.orderId) continue
    const key = `${l.orderId}|${l.createdAt}|${l.method}`
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return counts
}

function detailRow(date, line, splitOf) {
  const parts = slotParts(line.slot)
  const split = splitOf.get(`${line.orderId}|${line.createdAt}|${line.method}`) ?? 1
  const splitNote = line.section === 'in' && !line.chargeLabel && split > 1 ? `one payment, split across ${split} slots` : ''
  const baseNote = noteOf(line)
  return [
    date,
    sectionName(line.section),
    line.player ?? '',
    line.phone ?? '',
    line.bookingId ?? '',
    line.status ?? '',
    parts.sport,
    parts.court,
    parts.time,
    line.slot ?? '',
    line.method ?? line.firstHand ?? '',
    inrCsv(line.amount),
    inrCsv(line.total),
    inrCsv(line.paid),
    inrCsv(line.balance),
    inrCsv(line.openExtras),
    inrCsv(line.totalDue),
    line.tag ? (line.orderWide ? `Whole order — ${line.tag}` : line.tag) : '',
    line.chargeLabel ?? '',
    line.orderId ?? '',
    line.bookingId ? `/super-admin/bookings/${line.bookingId}` : '',
    [baseNote, splitNote].filter(Boolean).join(' | '),
    recordedByOf(line),
    inrCsv(line.refundAmount),
    line.refundMethod ?? (line.section === 'out' ? (line.method ?? '') : ''),
    line.refundNote ?? '',
    line.refundRecordedBy ?? '',
    line.createdAt ?? '',
  ]
}

// Raw data, top to bottom: title + meta, scope totals, one row per day,
// gap rows, then every order row. No advice, no checks, no examples.
export function buildMoneyCsv({ scope, period, generatedAt, generatedBy, days }) {
  const safeDays = Array.isArray(days) ? days : []
  const tallies = safeDays.map((d) => d.tally)
  const total = sumTallies(tallies)
  const scopeWord = scope === 'year' ? 'Year' : scope === 'month' ? 'Month' : 'Day'
  const out = []

  // Tells Excel the delimiter is a comma, even on machines whose list
  // separator is a semicolon (otherwise everything lands in column A).
  out.push('sep=,')
  out.push(row(['SAIF SPORTS MONEY REPORT']))
  out.push(row(['Scope', scopeWord]))
  out.push(row(['Period', period]))
  out.push(row(['Generated at', generatedAt]))
  out.push(row(['Generated by', generatedBy]))
  out.push(row(['Currency', 'INR. Amounts are rupees with 2 decimals.']))
  out.push(blank())

  out.push(row(['SCOPE TOTALS']))
  out.push(row(DAY_HEADER))
  out.push(row(dayRow(period, total)))
  out.push(blank())

  out.push(row(['DAY TOTALS']))
  out.push(row(DAY_HEADER))
  if (safeDays.length === 0) {
    out.push(row(['No days in this period']))
  } else {
    for (const d of safeDays) out.push(row(dayRow(d.date, d.tally)))
  }
  out.push(blank())

  out.push(row(['GAP ROWS']))
  out.push(row(['Date', 'Kind', 'Player', 'Slot (full)', 'Booking ID', 'Difference INR', 'Payment rows']))
  let gapRows = 0
  for (const d of safeDays) {
    const under = [...(d.gaps?.under ?? [])].sort((a, b) => b.amount - a.amount)
    const over = [...(d.gaps?.over ?? [])].sort((a, b) => b.amount - a.amount)
    for (const g of under) {
      gapRows += 1
      out.push(row([d.date, 'Under-recorded', g.player ?? '', g.slot ?? '', g.bookingId ?? '', inrCsv(g.amount), g.payments ?? '']))
    }
    for (const g of over) {
      gapRows += 1
      out.push(row([d.date, 'Over-recorded', g.player ?? '', g.slot ?? '', g.bookingId ?? '', inrCsv(g.amount), g.payments ?? '']))
    }
  }
  if (gapRows === 0) {
    out.push(row(['No gap rows']))
  }
  out.push(blank())

  out.push(row(['ALL ORDER ROWS']))
  out.push(row(DETAIL_HEADER))
  let detailCount = 0
  const sortedDays = [...safeDays].sort((a, b) => (a.date < b.date ? -1 : 1))
  // One payment split across slots is marked per DAY (its rows share a
  // day, an order, a timestamp, and a hand).
  const splitByDate = new Map(sortedDays.map((d) => [d.date, splitCounts(d.lines ?? [])]))
  for (const d of sortedDays) {
    const lines = [...(d.lines ?? [])].sort((a, b) => {
      const sa = SECTION_ORDER[a.section] ?? 9
      const sb = SECTION_ORDER[b.section] ?? 9
      if (sa !== sb) return sa - sb
      if ((a.slot ?? '') !== (b.slot ?? '')) return (a.slot ?? '') < (b.slot ?? '') ? -1 : 1
      return (a.amount ?? 0) - (b.amount ?? 0)
    })
    const splits = splitByDate.get(d.date) ?? new Map()
    for (const line of lines) {
      detailCount += 1
      out.push(row(detailRow(d.date, line, splits)))
    }
  }
  if (detailCount === 0) {
    out.push(row(['No rows in this period']))
  }
  out.push(blank())

  out.push(row(['END OF FILE']))
  out.push(row(['Detail rows', String(detailCount)]))
  out.push(row(['Days', String(safeDays.length)]))
  out.push(row(['Gap rows', String(gapRows)]))

  return `\uFEFF${out.join('\r\n')}\r\n`
}
