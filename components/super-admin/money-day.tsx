'use client'

/*
 * The day's money, full width: a glowing verdict band with the four key
 * figures (in / out / expected / difference), topic tabs carrying their
 * own totals and counts (Money in | Money out | Still owed | Refunds to
 * hand over | Failed), and one wide thirteen-column table — player,
 * booking, status, total, paid, due, method, refund method, order,
 * note, time, extra charge, total due — with numbered pages.
 * Failed means money that never landed
 * (failed attempts plus checkouts started but never paid).
 * Every row is an identity card: avatar tile, player, phone, slot, status
 * pill, method, order chip, note where they exist. Total and Paid are the
 * booking's own figures; Due is what is still collectible on it —
 * balance plus open extras, with the sum written out under it — and
 * zero once closed. Extra charge is the booking's open extras and
 * Total due repeats Due as the bottom line. Method names the hand money
 * arrived by (the booking's first hand where the row has none of its
 * own); Refund method is the hand it left by. A charge with no settled
 * payment rides on its booking's order chip. Nothing here moves money;
 * it only proves the day adds up.
 */

import Link from 'next/link'
import { useState } from 'react'
import { groupInItems, headerMeta, synthHeader } from '@/lib/money-groups.js'

export interface MoneyTally {
  inOnline: number
  inCash: number
  inGpay: number
  inTotal: number
  inOpen: number
  inSettled: number
  outTotal: number
  outCash: number
  outGpay: number
  outCount: number
  expected: number
  expectedBooking: number
  expectedSettled: number
  owed: number
  owedShut: number
  owedShutCount: number
  refundsOwed: number
  refundsOwedCount: number
  failedCount: number
  failedTotal: number
  gap: number
  bookings: number
}

export interface MoneyLine {
  section: 'in' | 'out' | 'owed' | 'refundsOwed' | 'failed' | 'extras'
  method: 'online' | 'cash' | 'gpay' | null
  player: string
  phone: string
  bookingId: string
  avatar: string | null
  status: string | null
  slot: string
  orderId: string | null
  amount: number
  total: number
  paid: number
  balance: number
  openExtras: number
  totalDue: number
  firstHand: 'online' | 'cash' | 'gpay' | null
  note: string
  tag: string
  chargeLabel: string
  orderWide?: boolean
  extrasList: Array<{ label: string; amount: number }>
  recordedBy: string
  createdAt: string
  refundAmount: number
  refundMethod: 'online' | 'cash' | 'gpay' | null
  refundNote: string
  refundRecordedBy: string
}

export interface GapRow {
  bookingId: string
  player: string
  slot: string
  avatar: string | null
  amount: number
  payments?: number
}

export interface MoneyDayCopy {
  inTitle: string
  onlineLabel: string
  cashLabel: string
  gpayLabel: string
  openTabLabel: string
  settledLabel: string
  outTitle: string
  refundsLabel: string
  expectedTitle: string
  expectedPaidLabel: string
  expectedSettledLabel: string
  owedTitle: string
  refundsOwedTitle: string
  failedTitle: string
  gapTitle: string
  matchedLabel: string
  gapLabel: string
  emptyLabel: string
  futureLabel: string
  countLabel: string
  tableDetailsLabel: string
  tablePlayerLabel: string
  tableBookingLabel: string
  tableStatusLabel: string
  tableMethodLabel: string
  tableRefundMethodLabel: string
  tableNoteLabel: string
  tableOrderLabel: string
  tableRoomLabel: string
  manageBookingLabel: string
  orderExpandLabel: string
  orderCollapseLabel: string
  orderSlotsLabel: string
  orderWideLabel: string
  tableTimeLabel: string
  tableExtraChargeLabel: string
  tableTotalDueLabel: string
  failedAttemptLabel: string
  allLabel: string
  extrasTitle: string
  owedShutLabel: string
  gapOverLabel: string
  gapUnderLabel: string
  noRowsLabel: string
  totalLabel: string
  paidLabel: string
  dueLabel: string
  recordedByLabel: string
  settlesLabel: string
  statusPaidLabel: string
  statusPendingLabel: string
  statusCancelledLabel: string
  statusRefundDoneLabel: string
}

const PAGE = 5
const SECTIONS = ['in', 'out', 'owed', 'refundsOwed', 'failed', 'extras'] as const
type Section = (typeof SECTIONS)[number]

function methodMeta(method: 'online' | 'cash' | 'gpay' | null, copy: MoneyDayCopy) {
  if (method === 'cash') return { text: copy.cashLabel, dot: 'bg-amber-300', glow: 'shadow-[0_0_8px_rgba(252,211,77,0.8)]' }
  if (method === 'gpay') return { text: copy.gpayLabel, dot: 'bg-violet-300', glow: 'shadow-[0_0_8px_rgba(196,181,253,0.8)]' }
  if (method === 'online') return { text: copy.onlineLabel, dot: 'bg-emerald-400', glow: 'shadow-[0_0_8px_rgba(52,211,153,0.8)]' }
  return { text: '', dot: '', glow: '' }
}

// Method names the hand money arrived by (the first hand, for money
// later refunded). The refund hand gets its own column.
function refundMethodText(r: MoneyLine, copy: MoneyDayCopy) {
  if (r.section === 'out' && r.method) return methodMeta(r.method, copy).text
  if (r.section === 'in' && r.refundMethod) return methodMeta(r.refundMethod, copy).text
  return ''
}

function sectionDot(section: Section) {
  if (section === 'in') return 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]'
  if (section === 'out') return 'bg-teal-300 shadow-[0_0_8px_rgba(94,234,212,0.8)]'
  if (section === 'owed') return 'bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.8)]'
  if (section === 'refundsOwed') return 'bg-violet-300 shadow-[0_0_8px_rgba(196,181,253,0.8)]'
  if (section === 'extras') return 'bg-sky-300 shadow-[0_0_8px_rgba(125,211,252,0.8)]'
  return 'bg-red shadow-[0_0_8px_rgba(220,38,38,0.9)]'
}

function sectionTitle(section: Section, copy: MoneyDayCopy) {
  if (section === 'in') return copy.inTitle
  if (section === 'out') return copy.outTitle
  if (section === 'owed') return copy.owedTitle
  if (section === 'refundsOwed') return copy.refundsOwedTitle
  if (section === 'extras') return copy.extrasTitle
  return copy.failedTitle
}

function sectionTotal(section: Section, tally: MoneyTally, extrasTotal: number) {
  if (section === 'in') return tally.inTotal
  if (section === 'out') return tally.outTotal
  if (section === 'owed') return tally.owed
  if (section === 'refundsOwed') return tally.refundsOwed
  if (section === 'extras') return extrasTotal
  return tally.failedTotal
}

// One cart confirm mints one order but writes one payment row per slot,
// so a four-slot counter sale reads as four Money-in entries. The
// grouping core lives in lib/money-groups.js (pure, unit-tested); the
// table below only renders it. Charge settlements stay solo (one names
// its own charge), as do rows with no order id. Single-member groups
// render exactly like a solo row. Every other tab renders untouched.
type InItem = { kind: 'row'; line: MoneyLine } | { kind: 'group'; orderId: string; members: MoneyLine[] }

function statusPill(status: string | null, copy: MoneyDayCopy) {
  if (status === 'paid')
    return { text: copy.statusPaidLabel, cls: 'bg-emerald-400/10 text-emerald-200 ring-emerald-400/30' }
  if (status === 'pending') return { text: copy.statusPendingLabel, cls: 'bg-red/10 text-red-200 ring-red/30' }
  if (status === 'refund-done') return { text: copy.statusRefundDoneLabel, cls: 'bg-teal-400/10 text-teal-100 ring-teal-300/40' }
  if (status === 'cancelled') return { text: copy.statusCancelledLabel, cls: 'bg-white/[0.05] text-white/45 ring-white/10' }
  return null
}

function fmtStamp(iso: string) {
  if (!iso) return { day: '', time: '' }
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return { day: '', time: '' }
  return {
    day: dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
    time: dt.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true }).toUpperCase(),
  }
}

function Stat({
  label,
  value,
  sub,
  tone,
}: {
  label: string
  value: string
  sub?: string
  tone: 'in' | 'out' | 'plain' | 'gap-ok' | 'gap-bad'
}) {
  const ring =
    tone === 'in'
      ? 'ring-emerald-400/25'
      : tone === 'out'
        ? 'ring-teal-300/25'
        : tone === 'gap-ok'
          ? 'ring-emerald-400/40'
          : tone === 'gap-bad'
            ? 'ring-red/50'
            : 'ring-white/10'
  const numeral =
    tone === 'in'
      ? 'text-emerald-100'
      : tone === 'out'
        ? 'text-teal-100'
        : tone === 'gap-bad'
          ? 'text-red-100'
          : 'text-white'
  return (
    <div className={`relative min-w-0 flex-1 overflow-hidden rounded-2xl bg-gradient-to-b from-white/[0.05] to-transparent px-4 py-3 ring-1 ${ring}`}>
      <span aria-hidden className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent" />
      <p className="break-words text-[10px] font-extrabold uppercase leading-relaxed tracking-[0.18em] text-white/40">{label}</p>
      <p className={`mt-0.5 truncate text-xl font-black tracking-tight tabular-nums sm:text-2xl ${numeral}`}>{value}</p>
      {sub && <p className="mt-1 break-words text-[12px] font-semibold leading-relaxed text-white/40 tabular-nums">{sub}</p>}
    </div>
  )
}

export function MoneyDay({
  date,
  tally,
  lines,
  gaps,
  isFuture,
  copy,
}: {
  date: string
  tally: MoneyTally
  lines: MoneyLine[]
  gaps: { under: GapRow[]; over: GapRow[] }
  isFuture: boolean
  copy: MoneyDayCopy
}) {
  const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`
  const matched = tally.gap === 0
  const empty = tally.bookings === 0 && tally.inTotal === 0 && tally.outTotal === 0
  const rowsFor = (s: Section) => lines.filter((l) => l.section === s)
  const extrasTotal = rowsFor('extras').reduce((n, l) => n + l.amount, 0)
  const inLinesAll = rowsFor('in')
  const inEntriesAll = groupInItems(inLinesAll) as InItem[]
  const counts = {
    ...(Object.fromEntries(SECTIONS.map((s) => [s, rowsFor(s).length])) as Record<Section, number>),
    in: inEntriesAll.length,
  }
  const firstOpen = (SECTIONS.find((s) => counts[s] > 0) ?? 'in') as Section
  const [section, setSection] = useState<Section>(firstOpen)
  const [pages, setPages] = useState<Record<Section, number>>({ in: 1, out: 1, owed: 1, refundsOwed: 1, failed: 1, extras: 1 })
  // If the day changed under an open tab with no rows, fall back to the
  // first tab that does.
  const active: Section = counts[section] > 0 ? section : firstOpen
  const [modeFilter, setModeFilter] = useState<'all' | 'online' | 'cash' | 'gpay'>('all')
  const filterable = active === 'in' || active === 'out' || active === 'failed' || active === 'extras'
  const allRows = rowsFor(active)
  // Entries, not rows: one order reads as one entry. A group matches a
  // hand filter when any of its payments moved by that hand.
  const itemMatches = (item: InItem, m: 'online' | 'cash' | 'gpay') =>
    item.kind === 'row' ? item.line.method === m : item.members.some((l) => l.method === m)
  const modeCounts = filterable
    ? active === 'in'
      ? {
          all: inEntriesAll.length,
          online: inEntriesAll.filter((it) => itemMatches(it, 'online')).length,
          cash: inEntriesAll.filter((it) => itemMatches(it, 'cash')).length,
          gpay: inEntriesAll.filter((it) => itemMatches(it, 'gpay')).length,
        }
      : {
          all: allRows.length,
          online: allRows.filter((r) => r.method === 'online').length,
          cash: allRows.filter((r) => r.method === 'cash').length,
          gpay: allRows.filter((r) => r.method === 'gpay').length,
        }
    : null
  const rows = filterable && modeFilter !== 'all' ? allRows.filter((r) => r.method === modeFilter) : allRows
  const inItems: InItem[] | null = active === 'in' ? (groupInItems(rows) as InItem[]) : null
  // One entry per order: a header row per multi-payment order, plain rows
  // otherwise. An open header spills its payments right below it.
  // Pagination counts ENTRIES (one per order), never expanded rows — so
  // an open order is never cut in half across a page boundary.
  const pageEntries = active === 'in' && inItems ? inItems : rows.map((line) => ({ kind: 'row', line }) as InItem)
  const entryCount = pageEntries.length
  const pageCount = Math.max(1, Math.ceil(entryCount / PAGE))
  const page = Math.min(pages[active] ?? 1, pageCount)
  // ONE row per order. The slots of that order live in the order page —
  // the ledger never splays one sale across four rows.
  const shown: MoneyLine[] = pageEntries.slice((page - 1) * PAGE, page * PAGE).flatMap((it) => {
    if (it.kind === 'row') return [it.line]
    if (it.members.length < 2) return [it.members[0] as MoneyLine]
    return [synthHeader(it.orderId, it.members) as MoneyLine]
  })
  const pick = (s: Section) => {
    setSection(s)
    setPages((p) => ({ ...p, [s]: 1 }))
    setModeFilter('all')
  }
  return (
    <div>
      <div
        className={`relative overflow-hidden rounded-3xl ring-1 ${
          matched
            ? 'bg-gradient-to-b from-emerald-500/[0.12] to-emerald-500/[0.03] ring-emerald-400/40 shadow-[0_18px_60px_rgba(52,211,153,0.12)]'
            : 'bg-gradient-to-b from-red/[0.12] to-red/[0.03] ring-red/40 shadow-[0_18px_60px_rgba(220,38,38,0.18)]'
        }`}
      >
        <span
          aria-hidden
          className={`halo-breathe pointer-events-none absolute -top-24 left-1/2 h-64 w-[36rem] -translate-x-1/2 rounded-full blur-3xl ${
            matched ? 'bg-emerald-400/15' : 'bg-red/20'
          }`}
        />
        <span aria-hidden className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent" />
        <div className="relative flex flex-wrap items-center justify-between gap-3 px-5 pb-1 pt-4">
          <div className="min-w-0">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-white/45 tabular-nums">
              {date} · {tally.bookings} {copy.countLabel}
            </p>
            <p className={`mt-1 max-w-xl text-base font-extrabold leading-snug sm:text-lg ${matched ? 'text-emerald-100' : 'text-red-100'}`}>
              {matched ? copy.matchedLabel : copy.gapLabel}
            </p>
            {!matched && (
              <>
              <p className="mt-1 max-w-xl text-[12px] font-semibold leading-snug text-white/55">
                {tally.gap > 0 ? copy.gapOverLabel : copy.gapUnderLabel}
              </p>
              {(tally.gap > 0 ? gaps.over : gaps.under).slice(0, 5).map((g) => (
                <Link
                  key={g.bookingId + g.amount}
                  href={`/super-admin/bookings/${g.bookingId}`}
                  className="mt-1.5 flex items-center justify-between gap-3 rounded-xl bg-black/30 px-3 py-2 text-left ring-1 ring-white/10 transition-all hover:bg-white/[0.05]"
                >
                  <span className="flex min-w-0 items-center gap-2 text-[12px] font-bold text-white/85">
                    {g.avatar ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={g.avatar} alt="" aria-hidden className="h-6 w-6 shrink-0 rounded-full object-cover ring-1 ring-white/20" />
                    ) : null}
                    <span className="min-w-0 break-words">
                      {g.player} <span className="font-semibold text-white/45 tabular-nums">{g.slot}</span>
                    </span>
                  </span>
                  <span className="shrink-0 text-[12px] font-black text-white tabular-nums">{inr(g.amount)}</span>
                </Link>
              ))}
              </>
            )}
          </div>
          <div className="shrink-0 text-right">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-white/40">{copy.gapTitle}</p>
            <p
              className={`bg-gradient-to-b bg-clip-text text-3xl font-black tracking-tight text-transparent tabular-nums sm:text-5xl ${
                matched ? 'from-emerald-100 via-emerald-200 to-emerald-400' : 'from-white via-white to-red-200'
              }`}
            >
              {inr(tally.gap)}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 px-5 pb-5 pt-3 lg:grid-cols-4">
          <Stat label={copy.inTitle} value={inr(tally.inTotal)} sub={`${copy.onlineLabel} ${inr(tally.inOnline)} · ${copy.cashLabel} ${inr(tally.inCash)} · ${copy.gpayLabel} ${inr(tally.inGpay)}`} tone="in" />
          <Stat label={copy.outTitle} value={inr(tally.outTotal)} sub={`${copy.cashLabel} ${inr(tally.outCash)} · ${copy.gpayLabel} ${inr(tally.outGpay)} · ${copy.refundsLabel} · ${tally.outCount}`} tone="out" />
          <Stat label={copy.expectedTitle} value={inr(tally.expected)} sub={`${copy.expectedPaidLabel} ${inr(tally.expectedBooking)} · ${copy.expectedSettledLabel} ${inr(tally.expectedSettled)}`} tone="plain" />
          <Stat label={copy.owedTitle} value={inr(tally.owed)} sub={`${copy.refundsOwedTitle} ${inr(tally.refundsOwed)} · ${copy.owedShutLabel} ${inr(tally.owedShut)}`} tone={matched ? 'gap-ok' : 'gap-bad'} />
        </div>
      </div>

      {empty ? (
        <p className="mt-4 rounded-3xl bg-white/[0.02] px-4 py-10 text-center text-[14px] font-bold text-white/50 ring-1 ring-white/10">
          {isFuture ? copy.futureLabel : copy.emptyLabel}
        </p>
      ) : (
        <div className="mt-4 overflow-hidden rounded-3xl bg-white/[0.015] ring-1 ring-white/10 shadow-[0_24px_70px_rgba(0,0,0,0.45)]">
          <div className="flex gap-2 overflow-x-auto border-b border-white/10 bg-white/[0.015] p-3" role="tablist" aria-label={date}>
            {SECTIONS.map((s) => {
              const on = s === active
              return (
                <button
                  suppressHydrationWarning
                  key={s}
                  type="button"
                  role="tab"
                  aria-selected={on}
                  onClick={() => pick(s)}
                  className={`flex min-h-[64px] min-w-[150px] flex-1 flex-col items-start justify-center rounded-2xl px-4 transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red ${
                    on
                      ? 'bg-gradient-to-b from-red/25 to-red/10 ring-1 ring-red/60 shadow-[0_8px_28px_rgba(220,38,38,0.25)]'
                      : 'bg-white/[0.02] ring-1 ring-white/10 hover:bg-white/[0.06]'
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.14em]">
                    <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${sectionDot(s)}`} />
                    <span className={on ? 'text-white' : 'text-white/50'}>{sectionTitle(s, copy)}</span>
                  </span>
                  <span className="mt-0.5 text-[15px] font-black text-white tabular-nums">
                    {inr(sectionTotal(s, tally, extrasTotal))} <span className="text-[11px] font-bold text-white/40">· {counts[s]}</span>
                  </span>
                </button>
              )
            })}
          </div>

          {filterable && modeCounts && (
            <div className="flex flex-wrap gap-1.5 border-b border-white/10 bg-white/[0.015] px-4 py-2.5" role="group" aria-label={copy.tableDetailsLabel}>
              {(
                [
                  { id: 'all', label: copy.allLabel },
                  { id: 'online', label: copy.onlineLabel },
                  { id: 'cash', label: copy.cashLabel },
                  { id: 'gpay', label: copy.gpayLabel },
                ] as const
              ).map((m) => {
                const on = modeFilter === m.id
                return (
                  <button
                    suppressHydrationWarning
                    key={m.id}
                    type="button"
                    aria-pressed={on}
                    onClick={() => {
                      setModeFilter(m.id)
                      setPages((p) => ({ ...p, [active]: 1 }))
                    }}
                    className={`flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 text-[12px] font-extrabold transition-all active:scale-[0.97] ${
                      on ? 'pill-selected-deep shadow-[0_4px_16px_rgba(255,255,255,0.15)]' : 'text-white/55 ring-1 ring-white/10 hover:bg-white/[0.05] hover:text-white'
                    }`}
                  >
                    {m.id !== 'all' && (
                      <span
                        aria-hidden
                        className={`h-1.5 w-1.5 rounded-full ${
                          m.id === 'online' ? 'bg-emerald-400' : m.id === 'cash' ? 'bg-amber-300' : 'bg-violet-300'
                        } ${on ? '' : 'opacity-70'}`}
                      />
                    )}
                    {m.label} <span className={`tabular-nums ${on ? 'pill-selected-deep-muted' : 'text-white/35'}`}>· {modeCounts[m.id]}</span>
                  </button>
                )
              })}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full min-w-[2100px] border-collapse text-left">
              <thead className="sticky top-0 z-10">
                <tr className="bg-card-deep/95 text-[10px] font-extrabold uppercase tracking-[0.18em] text-white/40 backdrop-blur-xl">
                  <th scope="col" className="px-5 py-3 font-extrabold">
                    {copy.tablePlayerLabel}
                  </th>
                  <th scope="col" className="px-3 py-3 font-extrabold">
                    {copy.tableBookingLabel}
                  </th>
                  <th scope="col" className="px-3 py-3 font-extrabold">
                    {copy.tableStatusLabel}
                  </th>
                  <th scope="col" className="px-3 py-3 text-right font-extrabold tabular-nums">
                    {copy.totalLabel}
                  </th>
                  <th scope="col" className="px-3 py-3 text-right font-extrabold tabular-nums">
                    {copy.paidLabel}
                  </th>
                  <th scope="col" className="px-3 py-3 text-right font-extrabold tabular-nums">
                    {copy.dueLabel}
                  </th>
                  <th scope="col" className="px-3 py-3 font-extrabold">
                    {copy.tableMethodLabel}
                  </th>
                  <th scope="col" className="px-3 py-3 font-extrabold">
                    {copy.tableRefundMethodLabel}
                  </th>
                  <th scope="col" className="px-3 py-3 font-extrabold">
                    {copy.tableOrderLabel}
                  </th>
                  <th scope="col" className="px-3 py-3 font-extrabold">
                    {copy.tableRoomLabel}
                  </th>
                  <th scope="col" className="px-3 py-3 font-extrabold">
                    {copy.tableNoteLabel}
                  </th>
                  <th scope="col" className="hidden px-3 py-3 font-extrabold lg:table-cell">
                    {copy.tableTimeLabel}
                  </th>
                  <th scope="col" className="px-3 py-3 text-right font-extrabold tabular-nums">
                    {copy.tableExtraChargeLabel}
                  </th>
                  <th scope="col" className="px-5 py-3 text-right font-extrabold">
                    {copy.tableTotalDueLabel}
                  </th>
                </tr>
              </thead>
              <tbody key={date + '-' + active + '-' + modeFilter + '-' + page} className="divide-y divide-white/[0.06]">
                {shown.length === 0 && (
                  <tr>
                    <td colSpan={14} className="px-5 py-8 text-center text-[13px] font-bold text-white/40">
                      {copy.noRowsLabel}
                    </td>
                  </tr>
                )}
                {shown.map((r, i) => {
                  const pill = statusPill(r.status, copy)
                  const stamp = fmtStamp(r.createdAt)
                  // Method is the hand money arrived by: the row's own hand
                  // where it moved money, else the booking's first hand.
                  // Refund rows name the collection hand; the return hand
                  // gets its own column.
                  const hand = r.section === 'out' ? (r.firstHand ?? r.method) : (r.method ?? r.firstHand)
                  const meta = methodMeta(hand, copy)
                  const refundMethod = refundMethodText(r, copy)
                  const initials = r.player
                    .split(/\s+/)
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((w) => w.charAt(0).toUpperCase())
                    .join('')
                  return (
                    <tr
                      key={`${r.section}-${(page - 1) * PAGE + i}-${r.orderId ?? ''}-${r.amount}`}
                      className="row-rise transition-colors hover:bg-white/[0.035]"
                      style={{ animationDelay: `${Math.min(i, 8) * 45}ms` }}
                    >
                      <td className="min-w-[180px] px-5 py-3.5 align-top">
                        <div className="flex items-center gap-3">
                          {r.avatar ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={r.avatar}
                              alt=""
                              aria-hidden
                              className={`h-10 w-10 shrink-0 rounded-2xl object-cover ring-1 ${
                                r.method === 'cash'
                                  ? 'ring-amber-400/40'
                                  : r.method === 'gpay'
                                    ? 'ring-violet-400/40'
                                    : r.method === 'online'
                                      ? 'ring-emerald-400/40'
                                      : 'ring-white/10'
                              }`}
                            />
                          ) : (
                            <span
                              aria-hidden
                              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-[13px] font-black ${
                                r.method === 'cash'
                                  ? 'bg-amber-400/10 text-amber-200 ring-1 ring-amber-400/40'
                                  : r.method === 'gpay'
                                    ? 'bg-violet-400/10 text-violet-200 ring-1 ring-violet-400/40'
                                    : r.method === 'online'
                                      ? 'bg-emerald-400/10 text-emerald-200 ring-1 ring-emerald-400/40'
                                      : 'bg-white/[0.05] text-white/60 ring-1 ring-white/10'
                              }`}
                            >
                              {initials || '·'}
                            </span>
                          )}
                          <div className="min-w-0">
                            <p className="truncate text-[15px] font-extrabold tracking-tight text-white">{r.player}</p>
                            <p className="mt-0.5 font-mono text-[11px] font-semibold tracking-wide text-white/30 tabular-nums">
                              {r.phone}
                            </p>
                            {headerMeta.has(r) && (
                              <Link
                                href={`/super-admin/orders/${headerMeta.get(r)?.orderId ?? ''}`}
                                className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-extrabold text-white/50 transition-all hover:text-white"
                              >
                                {headerMeta.get(r)?.count} {copy.orderSlotsLabel} <span aria-hidden>›</span>
                              </Link>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="min-w-[220px] max-w-[300px] px-3 py-3.5 align-top">
                        {(() => {
                          // A grouped order carries every slot in one cell.
                          // Show the sport once, then one clean line per
                          // slot ("Court 1 · 09:00–10:00"), never a long
                          // pipe-joined sentence.
                          const parts = r.slot.split(' | ').map((s) => s.trim()).filter(Boolean)
                          const split = (part: string) => {
                            const bits = part.split('·').map((x) => x.trim())
                            return bits.length >= 3
                              ? { court: bits[1] ?? '', time: bits.slice(2).join(' · '), sport: bits[0] ?? '' }
                              : { court: '', time: part, sport: '' }
                          }
                          if (parts.length <= 1) {
                            return <p className="text-[12px] font-semibold text-white/50 tabular-nums">{r.slot}</p>
                          }
                          const rows = parts.map(split)
                          const sport = rows[0]?.sport ?? ''
                          return (
                            <div>
                              <p className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/35">
                                {sport}
                                <span className="rounded-full bg-white/[0.06] px-1.5 py-px text-[9px] font-black text-white/55 tabular-nums ring-1 ring-white/10">
                                  {parts.length}
                                </span>
                              </p>
                              <ul className="mt-1 space-y-0.5">
                                {rows.map((s, si) => (
                                  <li key={`${s.court}-${s.time}-${si}`} className="flex items-baseline gap-1.5 text-[12px] leading-snug">
                                    <span className="truncate font-semibold text-white/60">{s.court}</span>
                                    <span className="shrink-0 font-bold text-white/45 tabular-nums">{s.time}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          )
                        })()}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 align-top">
                        {pill ? (
                          <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ring-1 ${pill.cls}`}>
                            {pill.text}
                          </span>
                        ) : (
                          <span className="text-white/25">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-right align-top tabular-nums">
                        <p className="text-[12px] font-bold text-white/60">{inr(r.total)}</p>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-right align-top tabular-nums">
                        <p className="text-[12px] font-bold text-white/60">{inr(r.paid)}</p>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-right align-top tabular-nums">
                        <p className="text-[12px] font-black text-white">{inr(r.totalDue)}</p>
                        {r.openExtras > 0 ? (
                          <p className="mt-0.5 text-[11px] font-bold text-white/40">
                            {inr(r.balance)} + {inr(r.openExtras)}
                          </p>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 align-top">
                        {meta.text.length > 0 ? (
                          <span className="inline-flex items-center gap-1.5 text-[12px] font-extrabold text-white/75">
                            <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${meta.dot} ${meta.glow}`} />
                            {meta.text}
                          </span>
                        ) : (
                          <span className="text-white/25">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 align-top">
                        {refundMethod.length > 0 ? (
                          <span className="inline-flex items-center gap-1.5 text-[12px] font-extrabold text-white/75">
                            <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-teal-300 shadow-[0_0_8px_rgba(94,211,153,0.8)]" />
                            {refundMethod}
                          </span>
                        ) : (
                          <span className="text-white/25">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 align-top font-mono text-[12px] font-bold">
                        {r.orderId ? (
                          <Link
                            href={`/super-admin/orders/${r.orderId}`}
                            className="inline-block rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-1.5 text-red-300 shadow-[0_2px_12px_rgba(0,0,0,0.3)] transition-all hover:border-red-400/40 hover:bg-white/[0.07] hover:text-red-200"
                          >
                            {r.orderId.length > 24 ? `${r.orderId.slice(0, 24)}…` : r.orderId}
                          </Link>
                        ) : (
                          <span className="text-white/25">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 align-top">
                        {headerMeta.has(r) ? (
                          <Link
                            href={`/super-admin/orders/${headerMeta.get(r)?.orderId ?? ''}`}
                            aria-label={`Manage order ${headerMeta.get(r)?.orderId ?? ''}`}
                            className="inline-flex min-h-[44px] items-center gap-1 rounded-lg px-2 text-[13px] font-extrabold text-white/80 ring-1 ring-white/10 transition-all hover:bg-white/[0.05] hover:text-white active:scale-[0.98]"
                          >
                            {copy.manageBookingLabel} <span aria-hidden>›</span>
                          </Link>
                        ) : (
                          <Link
                            href={`/super-admin/bookings/${r.bookingId}`}
                            aria-label={`Manage booking for ${r.player}`}
                            className="inline-flex min-h-[44px] items-center gap-1 rounded-lg px-2 text-[13px] font-extrabold text-white/80 ring-1 ring-white/10 transition-all hover:bg-white/[0.05] hover:text-white active:scale-[0.98]"
                          >
                            {copy.manageBookingLabel} <span aria-hidden>›</span>
                          </Link>
                        )}
                      </td>
                      <td className="min-w-[200px] max-w-[300px] px-3 py-3.5 align-top">
                        {r.tag.length > 0 ? (
                          <p className="break-words border-l-2 border-violet-400/50 pl-2.5 text-[12px] font-semibold italic leading-snug text-violet-100/85 tabular-nums">
                            {r.orderWide && (
                              <span className="mr-1.5 rounded bg-sky-400/15 px-1.5 py-0.5 text-[9px] font-extrabold not-italic uppercase tracking-wide text-sky-200 ring-1 ring-sky-400/40">
                                {copy.orderWideLabel}
                              </span>
                            )}
                            “{r.tag}” {inr(r.amount)}
                          </p>
                        ) : null}
                        {r.section === 'owed' && r.extrasList.length > 0
                          ? r.extrasList.map((c) => (
                              <p
                                key={c.label}
                                className="break-words border-l-2 border-violet-400/50 pl-2.5 text-[12px] font-semibold italic leading-snug text-violet-100/85 tabular-nums"
                              >
                                “{c.label}” {inr(c.amount)}
                              </p>
                            ))
                          : null}
                        {r.tag.length === 0 && r.chargeLabel.length > 0 ? (
                          <p className="break-words border-l-2 border-violet-400/50 pl-2.5 text-[12px] font-semibold italic leading-snug text-violet-100/85 tabular-nums">
                            {copy.settlesLabel} “{r.chargeLabel}” {inr(r.amount)}
                          </p>
                        ) : null}
                        {r.section === 'in' && r.refundNote.length > 0 ? (
                          <p className="break-words border-l-2 border-teal-300/50 pl-2.5 text-[12px] font-semibold italic leading-snug text-teal-100/85">
                            “{r.refundNote}”
                          </p>
                        ) : null}
                        {r.section === 'in' && r.refundRecordedBy.length > 0 ? (
                          <p className="mt-1 truncate text-[10px] font-bold uppercase tracking-[0.14em] text-white/35">
                            {copy.recordedByLabel} {r.refundRecordedBy}
                          </p>
                        ) : null}
                        {r.note.length > 0 ? (
                          <p className="break-words border-l-2 border-teal-300/50 pl-2.5 text-[12px] font-semibold italic leading-snug text-teal-100/85">
                            “{r.note}”
                          </p>
                        ) : null}
                        {r.section === 'out' && r.recordedBy.length > 0 ? (
                          <p className="mt-1 truncate text-[10px] font-bold uppercase tracking-[0.14em] text-white/35">
                            {copy.recordedByLabel} {r.recordedBy}
                          </p>
                        ) : null}
                        {r.tag.length === 0 && r.extrasList.length === 0 && r.note.length === 0 && r.chargeLabel.length === 0 && r.refundNote.length === 0 && r.refundRecordedBy.length === 0 && (r.section !== 'out' || r.recordedBy.length === 0) ? (
                          <span className="text-white/25">—</span>
                        ) : null}
                      </td>
                      <td className="hidden whitespace-nowrap px-3 py-3.5 align-top tabular-nums lg:table-cell">
                        {stamp.day.length > 0 ? (
                          <>
                            <p className="text-[12px] font-extrabold text-white/70">{stamp.day}</p>
                            <p className="text-[11px] font-bold text-white/35">{stamp.time}</p>
                          </>
                        ) : (
                          <span className="text-white/25">—</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3.5 text-right align-top tabular-nums">
                        <p className="text-[12px] font-bold text-white/60">{inr(r.openExtras)}</p>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3.5 text-right align-top tabular-nums">
                        <p className="text-[16px] font-black text-white">{inr(r.totalDue)}</p>
                        {r.section === 'in' && r.refundAmount > 0 && (
                          <p className="mt-1.5 inline-flex flex-wrap items-center justify-end gap-x-1.5 rounded-lg bg-teal-400/[0.08] px-2 py-1 text-[11px] font-extrabold text-teal-100 ring-1 ring-teal-300/30 tabular-nums">
                            <span>{copy.statusRefundDoneLabel}</span>
                            <span>{inr(r.refundAmount)}</span>
                            {r.refundMethod && <span>· {methodMeta(r.refundMethod, copy).text}</span>}
                          </p>
                        )}
                        {r.section === 'out' && (
                          <p className="mt-1.5 inline-flex flex-wrap items-center justify-end gap-x-1.5 rounded-lg bg-teal-400/[0.08] px-2 py-1 text-[11px] font-extrabold text-teal-100 ring-1 ring-teal-300/30 tabular-nums">
                            <span>{copy.statusRefundDoneLabel}</span>
                            <span>{inr(r.amount)}</span>
                            {r.method && <span>· {methodMeta(r.method, copy).text}</span>}
                          </p>
                        )}
                        {r.section === 'failed' && (
                          <p className="mt-1.5 inline-flex flex-wrap items-center justify-end gap-x-1.5 rounded-lg bg-red/10 px-2 py-1 text-[11px] font-extrabold text-red-200 ring-1 ring-red/40 tabular-nums">
                            <span>{copy.failedAttemptLabel}</span>
                            <span>{inr(r.amount)}</span>
                          </p>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          {pageCount > 1 && (
            <nav className="flex items-center justify-center gap-1.5 border-t border-white/[0.07] px-4 py-2.5" aria-label={sectionTitle(active, copy)}>
              {Array.from({ length: pageCount }, (_, i) => i + 1).map((n) => (
                <button
                  suppressHydrationWarning
                  key={n}
                  type="button"
                  onClick={() => setPages((p) => ({ ...p, [active]: n }))}
                  aria-current={n === page ? 'page' : undefined}
                  className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[12px] font-extrabold tabular-nums transition-all active:scale-[0.97] ${
                    n === page ? 'bg-red text-white shadow-[0_6px_20px_rgba(220,38,38,0.4)]' : 'text-white/55 ring-1 ring-white/[0.08] hover:bg-white/[0.04] hover:text-white'
                  }`}
                >
                  {n}
                </button>
              ))}
            </nav>
          )}
          {active === "owed" && tally.owedShut > 0 && (
            <p className="border-t border-dashed border-amber-400/30 bg-amber-400/[0.06] px-5 py-2.5 text-[12px] font-bold text-amber-200/90 tabular-nums">
              {copy.owedShutLabel} · {inr(tally.owedShut)}
            </p>
          )}

          <div className="grid gap-px border-t border-white/10 bg-white/[0.06] sm:grid-cols-2">
            <p className="flex items-center justify-between gap-3 bg-card-deep px-5 py-3.5 text-[13px] font-bold tabular-nums text-white/70">
              <span className="min-w-0">
                {copy.expectedTitle}{' '}
                <span className="text-white/35">
                  · {copy.expectedPaidLabel} {inr(tally.expectedBooking)} · {copy.expectedSettledLabel} {inr(tally.expectedSettled)}
                </span>
              </span>
              <span className="shrink-0 text-[15px] font-black text-white">{inr(tally.expected)}</span>
            </p>
            <p className="flex items-center justify-between gap-3 bg-card-deep px-5 py-3.5 text-[13px] font-bold tabular-nums text-white/70">
              <span className="min-w-0">
                {copy.inTitle} <span className="text-white/35">· {copy.openTabLabel} {inr(tally.inOpen)} · {copy.settledLabel} {inr(tally.inSettled)}</span>
              </span>
              <span className="shrink-0 text-[15px] font-black text-white">{inr(tally.inTotal)}</span>
            </p>
            <p className="flex items-center justify-between gap-3 bg-card-deep px-5 py-3.5 text-[13px] font-bold tabular-nums text-white/70">
              <span className="min-w-0">
                {copy.outTitle}{' '}
                <span className="text-white/35">
                  · {copy.cashLabel} {inr(tally.outCash)} · {copy.gpayLabel} {inr(tally.outGpay)} · {tally.outCount}
                </span>
              </span>
              <span className="shrink-0 text-[15px] font-black text-white">{inr(tally.outTotal)}</span>
            </p>
            <p className="flex items-center justify-between gap-3 bg-card-deep px-5 py-3.5 text-[13px] font-bold tabular-nums text-white/70">
              <span className="min-w-0">
                {copy.owedTitle} <span className="text-white/35">· {copy.owedShutLabel} {inr(tally.owedShut)}</span>
              </span>
              <span className="shrink-0 text-[15px] font-black text-white">{inr(tally.owed)}</span>
            </p>
            <p className={`flex items-center justify-between gap-3 bg-card-deep px-5 py-3.5 text-[13px] font-bold tabular-nums text-white/70 ${tally.failedTotal > 0 ? '' : 'sm:col-span-2'}`}>
              <span className="min-w-0">
                {copy.refundsOwedTitle} <span className="text-white/35">· {tally.refundsOwedCount}</span>
              </span>
              <span className="shrink-0 text-[15px] font-black text-white">{inr(tally.refundsOwed)}</span>
            </p>
            {tally.failedTotal > 0 && (
              <p className="flex items-center justify-between gap-3 bg-card-deep px-5 py-3.5 text-[13px] font-bold tabular-nums text-white/70">
                <span className="min-w-0">
                  {copy.failedTitle} <span className="text-white/35">· {tally.failedCount}</span>
                </span>
                <span className="shrink-0 text-[15px] font-black text-red-200">{inr(tally.failedTotal)}</span>
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
