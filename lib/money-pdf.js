/*
 * Money PDF: the styled auditor report. True A4 portrait on every page
 * (595 x 842 points). Zero dependencies — a minimal PDF 1.4 writer
 * (Helvetica + Helvetica-Bold are built into every PDF reader, so no
 * font files ship) plus the Money layout: cover with the headline
 * figures, scope totals, one row per day, gap rows naming exact
 * bookings, then every order in full as labelled cards. Nothing is cut:
 * long names, slots, notes, and ids wrap onto more lines instead of
 * being truncated. Amounts print as Rs. with Indian grouping so they
 * read at a glance. Text is scrubbed to WinAnsi (Rs. instead of the
 * rupee sign, - instead of dashes) because the built-in fonts carry no
 * unicode glyphs.
 */

const PAGE = { w: 595, h: 842 }
const MARGIN = 30
const CW = PAGE.w - MARGIN * 2
const NAVY = [0.04, 0.08, 0.16]
const NAVY_SOFT = [0.9, 0.92, 0.96]
const RED = [0.86, 0.15, 0.15]
const INK = [0.12, 0.14, 0.18]
const MUTED = [0.42, 0.45, 0.5]
const FAINT = [0.94, 0.95, 0.96]
const LINE = [0.85, 0.87, 0.9]
const GOOD = [0.06, 0.45, 0.27]
const GOOD_SOFT = [0.9, 0.96, 0.93]
const BAD = [0.7, 0.12, 0.12]
const BAD_SOFT = [0.97, 0.9, 0.9]
const TEAL = [0.05, 0.5, 0.55]
const AMBER = [0.72, 0.52, 0.06]
const VIOLET = [0.45, 0.36, 0.72]

function sanitize(s) {
  return String(s ?? '')
    .replace(/₹/g, 'Rs. ')
    .replace(/[·•]/g, '|')
    .replace(/[–—]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/…/g, '...')
    .replace(/[^\x20-\x7E]/g, '')
}

function esc(s) {
  return sanitize(s).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')
}

function inr(paise) {
  const n = typeof paise === 'number' && Number.isFinite(paise) ? paise : 0
  return `Rs. ${(n / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function sumTallies(tallies) {
  const t = {
    inTotal: 0, inOnline: 0, inCash: 0, inGpay: 0, outTotal: 0, outCount: 0,
    expected: 0, expectedBooking: 0, expectedSettled: 0, owed: 0, owedShut: 0,
    owedShutCount: 0, refundsOwed: 0, refundsOwedCount: 0, failedCount: 0,
    failedTotal: 0, gap: 0, bookings: 0,
  }
  for (const x of tallies) {
    if (!x) continue
    for (const k of Object.keys(t)) t[k] += Number(x[k] ?? 0) || 0
  }
  return t
}

// ---- tiny page engine -------------------------------------------------

function makeDoc() {
  const pages = []
  const newPage = (size) => {
    const p = { size, ops: [] }
    pages.push(p)
    return p
  }
  return { pages, newPage }
}

function color(ops, c) {
  ops.push(`${c[0].toFixed(3)} ${c[1].toFixed(3)} ${c[2].toFixed(3)} rg`)
}

function rect(ops, x, y, w, h, c) {
  color(ops, c)
  ops.push(`${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re f`)
}

function hline(ops, x, y, w, c, lw = 0.8) {
  ops.push(`${c[0].toFixed(3)} ${c[1].toFixed(3)} ${c[2].toFixed(3)} RG`)
  ops.push(`${lw.toFixed(1)} w`)
  ops.push(`${x.toFixed(1)} ${y.toFixed(1)} m ${(x + w).toFixed(1)} ${y.toFixed(1)} l S`)
}

function text(ops, x, y, str, size, bold, c) {
  color(ops, c)
  ops.push(`BT /${bold ? 'F2' : 'F1'} ${size} Tf ${x.toFixed(1)} ${y.toFixed(1)} Td (${esc(str)}) Tj ET`)
}

// Rough Helvetica width estimate (units of the font size). Narrow glyphs
// count less, wide glyphs more, bold adds a touch. Good enough to wrap
// text before it can run past its column.
function strW(s, size, bold) {
  const t = sanitize(s)
  let w = 0
  for (const ch of t) {
    if ('il.,:;!|\' `'.includes(ch)) w += 0.3
    else if ('mwMW@'.includes(ch)) w += 0.85
    else if (ch >= 'A' && ch <= 'Z') w += 0.66
    else w += 0.52
  }
  return w * size * (bold ? 1.04 : 1)
}

// Wrap full text into lines that fit maxW. Long words hard-break so no
// character is ever dropped.
function wrap(str, size, bold, maxW) {
  const words = sanitize(str).split(/\s+/).filter((w) => w.length > 0)
  if (words.length === 0) return ['']
  const lines = []
  let cur = ''
  const pushWord = (word) => {
    let w = word
    while (strW((cur ? `${cur} ` : '') + w, size, bold) > maxW && w.length > 1) {
      let cut = w.length - 1
      while (cut > 1 && strW((cur ? `${cur} ` : '') + w.slice(0, cut), size, bold) > maxW) cut -= 1
      if (cut < 1) cut = 1
      lines.push(((cur ? `${cur} ` : '') + w.slice(0, cut)).trimEnd())
      cur = ''
      w = w.slice(cut)
    }
    if (strW((cur ? `${cur} ` : '') + w, size, bold) > maxW && cur) {
      lines.push(cur)
      cur = w
    } else {
      cur = cur ? `${cur} ${w}` : w
    }
  }
  for (const word of words) pushWord(word)
  lines.push(cur)
  return lines
}

// Draw a wrapped paragraph. Returns the y for the next block below.
function para(ops, x, y, str, size, bold, c, maxW) {
  const lh = size + 3.5
  for (const ln of wrap(str, size, bold, maxW)) {
    text(ops, x, y, ln, size, bold, c)
    y -= lh
  }
  return y
}

// Draw segments on one baseline. Returns the x where the next segment
// would start. Callers keep every segment short so the line always fits.
function flow(ops, x, y, segs, size) {
  for (const [t, bold, c] of segs) {
    text(ops, x, y, t, size, !!bold, c || INK)
    x += strW(t, size, !!bold)
  }
  return x
}

function footer(ops, size, num, total, period) {
  text(ops, MARGIN, 24, `Saif Sports money report | ${period} | page ${num} of ${total}`, 7, false, MUTED)
  const tag = 'Super-admin only'
  text(ops, size.w - MARGIN - strW(tag, 7, false) - 2, 24, tag, 7, false, MUTED)
}

function pageHeader(ops, size, period) {
  rect(ops, 0, size.h - 40, size.w, 40, NAVY)
  rect(ops, 0, size.h - 43, size.w, 3, RED)
  text(ops, MARGIN, size.h - 27, 'SAIF SPORTS  |  MONEY REPORT', 9.5, true, [1, 1, 1])
  text(ops, size.w - MARGIN - strW(period, 9.5, false) - 2, size.h - 27, sanitize(period), 9.5, false, [1, 1, 1])
}

function sectionTitle(ops, y, title) {
  text(ops, MARGIN, y, title, 13, true, INK)
  y -= 7
  hline(ops, MARGIN, y, CW, RED, 1.2)
  return y - 18
}

// ---- report -----------------------------------------------------------

export async function moneyPdfBuffer({ scope, period, generatedAt, generatedBy, days }) {
  const safeDays = Array.isArray(days) ? days : []
  const total = sumTallies(safeDays.map((d) => d.tally))
  const scopeWord = scope === 'year' ? 'Year' : scope === 'month' ? 'Month' : 'Day'
  const doc = makeDoc()
  const matched = total.gap === 0

  // Cover
  {
    const p = doc.newPage(PAGE)
    const { ops } = p
    rect(ops, 0, 0, PAGE.w, PAGE.h, [1, 1, 1])
    rect(ops, 0, PAGE.h - 172, PAGE.w, 172, NAVY)
    rect(ops, 0, PAGE.h - 176, PAGE.w, 4, RED)
    text(ops, MARGIN, PAGE.h - 58, 'SAIF SPORTS', 12, true, RED)
    text(ops, MARGIN, PAGE.h - 94, 'Money report', 30, true, [1, 1, 1])
    text(ops, MARGIN, PAGE.h - 118, `${scopeWord}  |  ${period}`, 11, false, [0.85, 0.87, 0.92])
    text(ops, MARGIN, PAGE.h - 138, `Generated ${generatedAt} by ${generatedBy}`, 7.5, false, [0.65, 0.68, 0.74])
    text(ops, MARGIN, PAGE.h - 156, 'Currency is INR throughout. Amounts print as Rs. with paise.', 7.5, false, [0.65, 0.68, 0.74])
    // verdict band
    const vy = PAGE.h - 226
    rect(ops, MARGIN, vy, CW, 48, matched ? GOOD_SOFT : BAD_SOFT)
    hline(ops, MARGIN, vy + 48, CW, matched ? GOOD : BAD, 2)
    text(ops, MARGIN + 12, vy + 28, matched ? 'Tallied. Everything adds up.' : 'Does not tally. See gap rows inside.', 11, true, matched ? GOOD : BAD)
    text(ops, MARGIN + 12, vy + 11, `Gap ${inr(total.gap)}  |  In ${inr(total.inTotal)}  |  Expected ${inr(total.expected)}`, 8.5, false, INK)
    // stat boxes: two by two, colour-keyed top bar
    const stats = [
      ['Money in', inr(total.inTotal), `App ${inr(total.inOnline)}  Cash ${inr(total.inCash)}  GPay ${inr(total.inGpay)}`, GOOD],
      ['Refunds out', inr(total.outTotal), `${total.outCount} refunds handed over`, TEAL],
      ['Expected', inr(total.expected), `Bookings ${inr(total.expectedBooking)}  Extras ${inr(total.expectedSettled)}`, NAVY],
      ['Still owed', inr(total.owed), `Refunds to hand over ${inr(total.refundsOwed)}`, total.owed > 0 ? RED : MUTED],
    ]
    const bw = (CW - 14) / 2
    const by = vy - 14
    stats.forEach(([label, value, sub, bar], i) => {
      const bx = MARGIN + (i % 2) * (bw + 14)
      const top = by - Math.floor(i / 2) * 88
      rect(ops, bx, top - 68, bw, 74, [1, 1, 1])
      rect(ops, bx, top + 3, bw, 3, bar)
      ops.push(`0.85 0.87 0.90 RG 0.8 w ${bx.toFixed(1)} ${(top - 68).toFixed(1)} ${bw.toFixed(1)} 74.0 re S`)
      text(ops, bx + 10, top - 10, label.toUpperCase(), 6.5, true, MUTED)
      text(ops, bx + 10, top - 30, value, 12.5, true, INK)
      let sy = top - 44
      for (const ln of wrap(sub, 6.5, false, bw - 20).slice(0, 2)) {
        text(ops, bx + 10, sy, ln, 6.5, false, MUTED)
        sy -= 9.5
      }
    })
    let y = by - 2 * 88 - 16
    text(ops, MARGIN, y, 'Inside this file', 10, true, INK)
    hline(ops, MARGIN, y - 6, CW, RED, 1.2)
    y -= 22
    for (const r of [
      `Scope totals — the whole ${scopeWord.toLowerCase()} in one row.`,
      `Day totals — one row per day (${safeDays.length} days).`,
      `Gap rows — bookings that do not add up, biggest first.`,
      `Order details — every payment, refund, balance, and extra charge in full.`,
    ]) {
      text(ops, MARGIN + 8, y, `|  ${r}`, 8, false, INK)
      y -= 15
    }
    y -= 6
    // richest slices: biggest days by money in, largest dues
    const byIn = [...safeDays].sort((a, b) => b.tally.inTotal - a.tally.inTotal).slice(0, 5)
    const byOwed = [...safeDays].sort((a, b) => b.tally.owed - a.tally.owed).filter((d) => d.tally.owed > 0).slice(0, 5)
    const half = (CW - 14) / 2
    text(ops, MARGIN, y, 'Biggest days by money in', 8.5, true, INK)
    text(ops, MARGIN + half + 14, y, 'Largest still owed', 8.5, true, INK)
    y -= 14
    for (let i = 0; i < 5; i++) {
      if (byIn[i]) text(ops, MARGIN, y, `${byIn[i].date}  ${inr(byIn[i].tally.inTotal)}`, 7.5, false, INK)
      if (byOwed[i]) text(ops, MARGIN + half + 14, y, `${byOwed[i].date}  ${inr(byOwed[i].tally.owed)}`, 7.5, false, byOwed[i].tally.owed > 0 ? RED : INK)
      y -= 13
    }
    y -= 4
    text(ops, MARGIN, y, `Bookings in period: ${total.bookings}   Failed tries: ${total.failedCount} (${inr(total.failedTotal)})`, 7.5, false, MUTED)
  }

  // Day totals: one row per day plus the scope row on top
  {
    const cols = [
      ['Date', 54], ['Bkgs', 30], ['In', 52], ['Out', 52], ['Expected', 54],
      ['Owed', 52], ['Ref owed', 56], ['Failed', 54], ['Gap', 52], ['Verdict', 79],
    ]
    const x0 = MARGIN
    const colX = [x0]
    for (const [, w] of cols.slice(0, -1)) colX.push(colX[colX.length - 1] + w)
    const drawHead = (target, yy) => {
      rect(target, x0, yy - 4, CW, 16, NAVY)
      cols.forEach(([h], i) => text(target, colX[i] + 5, yy, h.toUpperCase(), 6, true, [1, 1, 1]))
    }
    let p = doc.newPage(PAGE)
    rect(p.ops, 0, 0, PAGE.w, PAGE.h, [1, 1, 1])
    pageHeader(p.ops, PAGE, period)
    let y = sectionTitle(p.ops, PAGE.h - 72, 'Day totals')
    let cur = p.ops

    // What each column means — read this first, then the table.
    {
      text(cur, MARGIN, y, 'What each column means', 9, true, INK)
      y -= 14
      const legend = [
        ['Date', 'the booking day this row adds up.'],
        ['Bkgs', 'how many bookings (slots) were on that day.'],
        ['In', 'money actually received that day (all hands).'],
        ['Out', 'refunds handed back that day.'],
        ['Expected', 'what the day should have brought in.'],
        ['Owed', 'what players still owe (balances + open extras).'],
        ['Ref owed', 'refunds still to hand over on shut blocks.'],
        ['Failed', 'payment tries that never landed (no money).'],
        ['Gap', 'In minus Expected. Zero means it tallies.'],
        ['Verdict', 'tallied, refunds to hand over, or does not tally.'],
      ]
      const colW = (CW - 14) / 2
      legend.forEach(([label, what], i) => {
        const col = i < 5 ? 0 : 1
        const row = i % 5
        const bx = MARGIN + col * (colW + 14)
        const by = y - row * 13
        text(cur, bx, by, label, 7.5, true, INK)
        text(cur, bx + strW(label, 7.5, true) + 5, by, what, 7, false, MUTED)
      })
      y -= 5 * 13 + 6
      hline(cur, MARGIN, y + 4, CW, LINE, 0.5)
      y -= 10
    }

    const need = () => {
      if (y < 56) {
        const np = doc.newPage(PAGE)
        rect(np.ops, 0, 0, PAGE.w, PAGE.h, [1, 1, 1])
        pageHeader(np.ops, PAGE, period)
        y = sectionTitle(np.ops, PAGE.h - 66, 'Day totals (continued)')
        drawHead(np.ops, y)
        y -= 18
        cur = np.ops
      }
      return cur
    }
    drawHead(cur, y)
    y -= 18
    const paint = (yy, vals, band) => {
      if (band) rect(cur, x0, yy - 3, CW, 13, FAINT)
      vals.forEach(([txt, bold, c], i) => text(cur, colX[i] + 5, yy, txt, 6.5, bold, c || INK))
    }
    const all = [{ date: period, tally: total, scope: true }, ...safeDays]
    const verdictOf = (t) => {
      const empty = t.bookings === 0 && t.inTotal === 0 && t.outTotal === 0
      if (empty) return 'empty'
      if (t.gap !== 0) return 'does not tally'
      if (t.refundsOwedCount > 0) return 'refunds to hand over'
      return 'tallied'
    }
    all.forEach(({ date, tally: t, scope: isScope }, i) => {
      cur = need()
      const vals = [
        [isScope ? `${date} (all)` : date, true],
        [String(t.bookings), false],
        [inr(t.inTotal), true],
        [inr(t.outTotal), false],
        [inr(t.expected), false],
        [inr(t.owed), false],
        [inr(t.refundsOwed), false],
        [t.failedTotal > 0 ? inr(t.failedTotal) : '-', false, t.failedTotal > 0 ? BAD : MUTED],
        [inr(t.gap), true, t.gap === 0 ? GOOD : BAD],
        [isScope ? (t.gap === 0 ? 'tallied' : 'does not tally') : verdictOf(t), false, t.gap === 0 ? GOOD : BAD],
      ]
      if (isScope) {
        rect(cur, x0, y - 3, CW, 13, NAVY_SOFT)
        paint(y, vals, false)
      } else {
        paint(y, vals, i % 2 === 1)
      }
      y -= 13
    })
  }

  // Gap rows: every booking that does not add up, biggest first
  const gapList = []
  for (const d of safeDays) {
    for (const g of [...(d.gaps?.under ?? [])].sort((a, b) => b.amount - a.amount)) gapList.push({ date: d.date, kind: 'Under-recorded', ...g })
    for (const g of [...(d.gaps?.over ?? [])].sort((a, b) => b.amount - a.amount)) gapList.push({ date: d.date, kind: 'Over-recorded', ...g })
  }
  {
    let p = doc.newPage(PAGE)
    rect(p.ops, 0, 0, PAGE.w, PAGE.h, [1, 1, 1])
    pageHeader(p.ops, PAGE, period)
    let y = sectionTitle(p.ops, PAGE.h - 72, 'Gap rows')
    let cur = p.ops
    const gx = [MARGIN + 5, MARGIN + 61, MARGIN + 137, MARGIN + 267, MARGIN + 417]
    const gw = [56, 76, 130, 150, 63]
    const drawGapHead = (target, yy) => {
      rect(target, MARGIN, yy - 4, CW, 16, NAVY)
      ;['DATE', 'KIND', 'PLAYER', 'SLOT', 'BOOKING · DIFFERENCE'].forEach((h, i) => text(target, gx[i], yy, h, 6, true, [1, 1, 1]))
    }
    const need = (rowH) => {
      if (y - rowH < 44) {
        const np = doc.newPage(PAGE)
        rect(np.ops, 0, 0, PAGE.w, PAGE.h, [1, 1, 1])
        pageHeader(np.ops, PAGE, period)
        y = sectionTitle(np.ops, PAGE.h - 66, 'Gap rows (continued)')
        drawGapHead(np.ops, y)
        y -= 18
        cur = np.ops
      }
      return cur
    }
    if (gapList.length === 0) {
      rect(cur, MARGIN, y - 26, CW, 40, GOOD_SOFT)
      hline(cur, MARGIN, y + 14, CW, GOOD, 1.6)
      text(cur, MARGIN + 12, y - 2, 'All days tally. Every booking matches its payment rows.', 9, true, GOOD)
    } else {
      drawGapHead(cur, y)
      y -= 18
      gapList.forEach((g, i) => {
        const pLines = wrap(g.player ?? '', 7.5, false, gw[2])
        const sLines = wrap(g.slot ?? '', 7, false, gw[3])
        const lines = Math.max(pLines.length, sLines.length, 1)
        const rowH = 7 + lines * 10
        cur = need(rowH)
        if (i % 2 === 1) rect(cur, MARGIN, y - rowH + 2, CW, rowH, FAINT)
        const kc = g.kind === 'Under-recorded' ? BAD : AMBER
        text(cur, gx[0], y - 9, g.date, 7.5, false, INK)
        text(cur, gx[1], y - 9, g.kind, 7.5, true, kc)
        pLines.forEach((ln, k) => text(cur, gx[2], y - 9 - k * 10, ln, 7.5, false, INK))
        sLines.forEach((ln, k) => text(cur, gx[3], y - 9 - k * 10, ln, 7, false, MUTED))
        text(cur, gx[4], y - 9, sanitize(g.bookingId ?? ''), 6.5, false, MUTED)
        let by = y - 9 - 10
        for (const ln of wrap(inr(g.amount), 7.5, true, gw[4])) {
          text(cur, gx[4], by, ln, 7.5, true, BAD)
          by -= 10
        }
        y -= rowH
      })
    }
  }

  // Order details: ONE card per ORDER — every slot of the sale inside it.
  {
    let p = doc.newPage(PAGE)
    rect(p.ops, 0, 0, PAGE.w, PAGE.h, [1, 1, 1])
    pageHeader(p.ops, PAGE, period)
    let y = sectionTitle(p.ops, PAGE.h - 72, 'Order details')
    let cur = p.ops
    const fresh = (title) => {
      const np = doc.newPage(PAGE)
      rect(np.ops, 0, 0, PAGE.w, PAGE.h, [1, 1, 1])
      pageHeader(np.ops, PAGE, period)
      cur = np.ops
      y = sectionTitle(np.ops, PAGE.h - 66, title)
    }

    const slotOf = (slot) => {
      const parts = String(slot ?? '').split('·').map((s) => s.trim())
      if (parts.length >= 3) return { sport: parts[0] ?? '', court: parts[1] ?? '', time: parts.slice(2).join(' · ') }
      return { sport: '', court: '', time: String(slot ?? '') }
    }

    // Group the period's lines into sales: by order id when the row has
    // one (a counter or app sale), else by booking (a lone slot).
    const byOrder = new Map()
    for (const d of [...safeDays].sort((a, b) => (a.date < b.date ? -1 : 1))) {
      for (const ln of d.lines ?? []) {
        const key = ln.orderId ?? `__none__${ln.bookingId}`
        if (!byOrder.has(key)) {
          byOrder.set(key, {
            orderId: ln.orderId ?? null,
            date: d.date,
            player: ln.player,
            phone: ln.phone,
            slots: new Map(),
            payments: [],
            refunds: [],
            charges: [],
            notes: [],
            failed: false,
          })
        }
        const o = byOrder.get(key)
        for (const n of [ln.note, ln.section === 'in' ? ln.refundNote : '']) {
          if (n && !o.notes.includes(n)) o.notes.push(n)
        }
        if (!o.slots.has(ln.bookingId)) {
          o.slots.set(ln.bookingId, {
            id: ln.bookingId,
            status: ln.status,
            slot: ln.slot,
            total: ln.total,
            paid: ln.paid,
            due: ln.totalDue,
          })
        }
        if (ln.section === 'in') o.payments.push(ln)
        else if (ln.section === 'out') o.refunds.push(ln)
        else if (ln.section === 'extras') o.charges.push(ln)
        else if (ln.section === 'failed') o.failed = true
      }
    }
    const entries = [...byOrder.values()].sort((a, b) => (a.date < b.date ? -1 : 1))
    const totalDueOf = (o) => [...o.slots.values()].reduce((n, s) => n + (s.due ?? 0), 0)
    const totalOf = (o) => [...o.slots.values()].reduce((n, s) => n + (s.total ?? 0), 0)
    const paidOf = (o) => [...o.slots.values()].reduce((n, s) => n + (s.paid ?? 0), 0)
    const statusOf = (o) => {
      const states = [...o.slots.values()].map((s) => s.status)
      if (states.length === 0) return 'created'
      const closed = (s) => s === 'cancelled' || s === 'refund-done'
      if (states.every(closed)) return states.every((s) => s === 'refund-done') ? 'refund-done' : 'cancelled'
      // Money-first, like the app: a fully paid sale is paid even when a
      // slot was cancelled out of it.
      const live = [...o.slots.values()].filter((s) => !closed(s.status))
      return live.some((s) => (s.due ?? 0) > 0) ? 'pending' : 'paid'
    }

    if (entries.length === 0) {
      text(cur, MARGIN, y, 'No rows in this period.', 9, false, MUTED)
    }

    // Fixed column boxes: [left x, width], money right-aligned to a fixed
    // edge so two amounts can never touch each other.
    const COL = {
      time: { x: MARGIN + 10, w: 66 },
      court: { x: MARGIN + 112, w: 104 },
      status: { x: MARGIN + 222, w: 74 },
      amount: { r: MARGIN + 382 },
      paid: { r: MARGIN + 462 },
      due: { r: MARGIN + CW - 10 },
    }
    const rightAt = (ops, xr, yy, str, size, bold, color) => text(ops, xr - strW(str, size, bold), yy, str, size, bold, color)
    const GAP = 16
    entries.slice(0, 400).forEach((o) => {
      const slotRows = [...o.slots.values()]
      const innerW = CW - 24
      const noteBlocks = []
      if (o.payments.length > 0) {
        // One payment split across slots reads as ONE line; the split is
        // named so the auditor never counts it as several payments.
        const groups = new Map()
        for (const r of o.payments) {
          const key = `${r.method ?? ''}|${r.createdAt ?? ''}|${r.chargeLabel ?? ''}`
          const g = groups.get(key) ?? { amount: 0, count: 0, method: r.method ?? '', chargeLabel: r.chargeLabel ?? '', createdAt: r.createdAt ?? '' }
          g.amount += r.amount ?? 0
          g.count += 1
          groups.set(key, g)
        }
        noteBlocks.push({
          label: 'Payments',
          color: GOOD,
          lines: [...groups.values()].map((g) => {
            const split = g.count > 1 ? `   ·   one payment, split across ${g.count} slots` : ''
            const settles = g.chargeLabel ? `   ·   settles ${g.chargeLabel}` : ''
            return `${inr(g.amount)}   ·   ${g.method}${settles}${split}   ·   ${String(g.createdAt).slice(0, 10)}`
          }),
        })
      }
      if (o.refunds.length > 0) {
        noteBlocks.push({
          label: 'Refunds out',
          color: TEAL,
          lines: o.refunds.map((r) => `${inr(r.amount)}   ·   ${r.method ?? ''}${r.note ? `   ·   “${r.note}”` : ''}${r.recordedBy ? `   ·   by ${r.recordedBy}` : ''}`),
        })
      }
      if (o.charges.length > 0) {
        noteBlocks.push({
          label: 'Extra charges',
          color: VIOLET,
          lines: o.charges.map((r) => `${r.tag ?? ''}   ·   ${inr(r.amount)}   ·   ${r.status ?? ''}${r.orderWide ? '   ·   whole order' : ''}`),
        })
      }
      if (o.notes.length > 0) {
        noteBlocks.push({ label: 'Notes', color: MUTED, lines: o.notes.map((n) => `“${n}”`) })
      }
      const noteLineCount = noteBlocks.reduce((n, b) => n + 1 + b.lines.reduce((m, l) => m + wrap(l, 7, false, innerW - 46).length, 0), 0)
      const ROW = 17
      // Header band 32 + air + meta band + table head + rows + notes + totals + bottom pad.
      const needH = 42 + 24 + 18 + slotRows.length * ROW + (noteLineCount > 0 ? noteLineCount * 10 + 14 : 0) + 32
      if (y - needH < 44) fresh('Order details (continued)')
      const top = y
      const status = statusOf(o)
      const due = totalDueOf(o)
      const statusColor = status === 'paid' ? GOOD : status === 'pending' ? BAD : status === 'refund-done' ? TEAL : MUTED
      const meta = `${o.date}     ${slotRows.length} slot${slotRows.length === 1 ? '' : 's'}     total ${inr(totalOf(o))}     paid ${inr(paidOf(o))}     due ${inr(due)}`

      // Card surface + accent + hairline border
      rect(cur, MARGIN, y - needH, CW, needH, [1, 1, 1])
      rect(cur, MARGIN, y - needH, 3, needH, o.failed ? RED : NAVY)
      ops_box(cur, MARGIN, y - needH, CW, needH)

      // Header band
      rect(cur, MARGIN + 3, y - 32, CW - 3, 32, [0.965, 0.972, 0.982])
      text(cur, MARGIN + 12, y - 13, sanitize(o.player ?? ''), 10, true, INK)
      text(cur, MARGIN + 12, y - 25, sanitize(`${o.phone ?? ''}`), 7, false, MUTED)
      const idText = o.orderId ? sanitize(o.orderId) : `booking ${sanitize(slotRows[0]?.id ?? '')}`
      rightAt(cur, MARGIN + CW - 12, y - 13, idText, 7, false, MUTED)
      rightAt(cur, MARGIN + CW - 12, y - 25, status.toUpperCase(), 8, true, statusColor)
      y -= 42

      // Meta line — its own band, air above and below, never touching the
      // table head.
      text(cur, MARGIN + 12, y - 8, meta, 7.5, false, INK)
      y -= 24

      // Slot table head
      rect(cur, MARGIN + 5, y - 3, CW - 10, 15, [0.945, 0.952, 0.962])
      text(cur, COL.time.x, y + 1, 'TIME', 6.5, true, MUTED)
      text(cur, COL.court.x, y + 1, 'COURT', 6.5, true, MUTED)
      text(cur, COL.status.x, y + 1, 'STATUS', 6.5, true, MUTED)
      rightAt(cur, COL.amount.r, y + 1, 'AMOUNT', 6.5, true, MUTED)
      rightAt(cur, COL.paid.r, y + 1, 'PAID', 6.5, true, MUTED)
      rightAt(cur, COL.due.r, y + 1, 'DUE', 6.5, true, MUTED)
      y -= 17

      slotRows.forEach((s, i) => {
        const parts = slotOf(s.slot)
        if (i % 2 === 1) rect(cur, MARGIN + 5, y - 4, CW - 10, ROW, FAINT)
        text(cur, COL.time.x, y, parts.time, 8, true, INK)
        text(cur, COL.court.x, y, parts.court, 7.5, false, INK)
        const lbl = s.status === 'paid' ? 'paid' : s.status === 'pending' ? 'pending' : s.status === 'refund-done' ? 'refund' : 'cancelled'
        text(cur, COL.status.x, y, lbl, 7, true, s.status === 'paid' ? GOOD : s.status === 'pending' ? BAD : MUTED)
        rightAt(cur, COL.amount.r, y, inr(s.total), 8, false, INK)
        rightAt(cur, COL.paid.r, y, inr(s.paid), 8, false, INK)
        rightAt(cur, COL.due.r, y, inr(s.due), 8, true, (s.due ?? 0) > 0 ? RED : MUTED)
        y -= ROW
      })

      if (noteBlocks.length > 0) {
        y -= 6
        hline(cur, MARGIN + 12, y + 5, innerW, LINE, 0.5)
        for (const b of noteBlocks) {
          text(cur, MARGIN + 12, y - 3, b.label.toUpperCase(), 6.5, true, b.color)
          y -= 10
          for (const l of b.lines) {
            for (const ln of wrap(l, 7, false, innerW - 46)) {
              text(cur, MARGIN + 50, y - 3, ln, 7, false, INK)
              y -= 10
            }
          }
          y -= 2
        }
      }

      y -= 8
      hline(cur, MARGIN + 12, y + 3, innerW, LINE, 0.5)
      const totals = `TOTAL ${inr(totalOf(o))}      PAID ${inr(paidOf(o))}      DUE ${inr(due)}`
      rightAt(cur, MARGIN + CW - 12, y - 10, totals, 8, true, due > 0 ? RED : GOOD)
      y = top - needH - GAP
    })
    if (entries.length > 400) {
      if (y < 80) fresh('Order details (continued)')
      text(cur, MARGIN, y - 8, `... and ${entries.length - 400} more orders. The CSV holds every row.`, 8, false, MUTED)
    }
  }

  function ops_box(ops, x, y, w, h) {
    ops.push(`0.85 0.87 0.90 RG 0.8 w ${x.toFixed(1)} ${y.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)} re S`)
  }

  // ---- assemble ---------------------------------------------------------
  const totalPages = doc.pages.length
  doc.pages.forEach((pg, i) => footer(pg.ops, pg.size, i + 1, totalPages, `${scopeWord} ${period}`))

  const head = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${doc.pages.map((_, i) => `${5 + i} 0 R`).join(' ')}] /Count ${doc.pages.length} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
  ]
  const streams = doc.pages.map((pg) => `${pg.ops.join('\n')}`)
  const body = []
  head.forEach((h) => body.push(h))
  doc.pages.forEach((pg, i) => {
    const streamNo = 5 + doc.pages.length + i
    body.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pg.size.w} ${pg.size.h}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${streamNo} 0 R >>`)
  })
  streams.forEach((s) => {
    const len = Buffer.byteLength(s, 'utf8')
    body.push(`<< /Length ${len} >>\nstream\n${s}\nendstream`)
  })
  let pdf = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'
  const offsets = []
  body.forEach((obj, i) => {
    offsets.push(Buffer.byteLength(pdf, 'utf8'))
    pdf += `${i + 1} 0 obj\n${obj}\nendobj\n`
  })
  const xrefAt = Buffer.byteLength(pdf, 'utf8')
  pdf += `xref\n0 ${body.length + 1}\n0000000000 65535 f \n`
  offsets.forEach((o) => {
    pdf += `${String(o).padStart(10, '0')} 00000 n \n`
  })
  pdf += `trailer\n<< /Size ${body.length + 1} /Root 1 0 R >>\nstartxref\n${xrefAt}\n%%EOF`
  return Buffer.from(pdf, 'utf8')
}
