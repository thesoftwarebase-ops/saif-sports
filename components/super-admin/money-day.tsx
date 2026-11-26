'use client'

/*
 * The day's money, full width: a glowing verdict band with the four key
 * figures (in / out / expected / difference), topic tabs carrying their
 * own totals and counts (Money in | Money out | Still owed | Refunds to
 * hand over | Failed), and one wide five-column table — details, order,
 * time, amount — with numbered pages. Every row is an identity card:
 * avatar tile, player, status pill, method, slot, phone, timestamp, note
 * and recorder where they exist, and a clickable order chip into the
 * staff receipt. Nothing here moves money; it only proves the day adds
 * up.
 */

import Link from 'next/link'
import { useState } from 'react'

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
  orig: 'online' | 'cash' | 'gpay' | null
  player: string
  phone: string
  status: string | null
  slot: string
  orderId: string | null
  amount: number
  note: string
  tag: string
  recordedBy: string
  createdAt: string
  refundAmount: number
  refundMethod: 'online' | 'cash' | 'gpay' | null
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
  tableOrderLabel: string
  tableTimeLabel: string
  tableAmountLabel: string
  allLabel: string
  extrasTitle: string
  owedShutLabel: string
  gapOverLabel: string
  gapUnderLabel: string
  noRowsLabel: string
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

// Refunds name both sides of the money: where it was paid from first,
// then the hand it left by. Same method both ends stays a single word.
function methodText(r: MoneyLine, copy: MoneyDayCopy) {
  const m = methodMeta(r.method, copy)
  if (r.section === 'out' && r.orig && r.orig !== r.method) {
    return `${methodMeta(r.orig, copy).text} → ${m.text}`
  }
  return m.text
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
      <p className="truncate text-[10px] font-extrabold uppercase tracking-[0.18em] text-white/40">{label}</p>
      <p className={`mt-0.5 truncate text-xl font-black tracking-tight tabular-nums sm:text-2xl ${numeral}`}>{value}</p>
      {sub && <p className="mt-0.5 truncate text-[11px] font-semibold text-white/40 tabular-nums">{sub}</p>}
    </div>
  )
}

export function MoneyDay({
  date,
  tally,
  lines,
  isFuture,
  copy,
}: {
  date: string
  tally: MoneyTally
  lines: MoneyLine[]
  isFuture: boolean
  copy: MoneyDayCopy
}) {
  const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`
  const matched = tally.gap === 0
  const empty = tally.bookings === 0 && tally.inTotal === 0 && tally.outTotal === 0
  const rowsFor = (s: Section) => lines.filter((l) => l.section === s)
  const extrasTotal = rowsFor('extras').reduce((n, l) => n + l.amount, 0)
  const counts = Object.fromEntries(SECTIONS.map((s) => [s, rowsFor(s).length])) as Record<Section, number>
  const firstOpen = (SECTIONS.find((s) => counts[s] > 0) ?? 'in') as Section
  const [section, setSection] = useState<Section>(firstOpen)
  const [pages, setPages] = useState<Record<Section, number>>({ in: 1, out: 1, owed: 1, refundsOwed: 1, failed: 1, extras: 1 })
  // If the day changed under an open tab with no rows, fall back to the
  // first tab that does.
  const active: Section = counts[section] > 0 ? section : firstOpen
  const [modeFilter, setModeFilter] = useState<'all' | 'online' | 'cash' | 'gpay'>('all')
  const filterable = active === 'in' || active === 'out' || active === 'failed' || active === 'extras'
  const allRows = rowsFor(active)
  const modeCounts = filterable
    ? {
        all: allRows.length,
        online: allRows.filter((r) => r.method === 'online').length,
        cash: allRows.filter((r) => r.method === 'cash').length,
        gpay: allRows.filter((r) => r.method === 'gpay').length,
      }
    : null
  const rows = filterable && modeFilter !== 'all' ? allRows.filter((r) => r.method === modeFilter) : allRows
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE))
  const page = Math.min(pages[active] ?? 1, pageCount)
  const shown = rows.slice((page - 1) * PAGE, page * PAGE)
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
            <p className="text-[11px] font-extrabold uppercase tracking-[0.2em] text-white/45 tabular-nums">{date}</p>
            <p className={`mt-1 max-w-xl text-base font-extrabold leading-snug sm:text-lg ${matched ? 'text-emerald-100' : 'text-red-100'}`}>
              {matched ? copy.matchedLabel : copy.gapLabel}
            </p>
            {!matched && (
              <p className="mt-1 max-w-xl text-[12px] font-semibold leading-snug text-white/55">
                {tally.gap > 0 ? copy.gapOverLabel : copy.gapUnderLabel}
              </p>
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
          <Stat label={copy.outTitle} value={inr(tally.outTotal)} sub={`${copy.refundsLabel} · ${tally.outCount}`} tone="out" />
          <Stat label={copy.expectedTitle} value={inr(tally.expected)} sub={`${tally.bookings} ${copy.countLabel}`} tone="plain" />
          <Stat label={copy.owedTitle} value={inr(tally.owed)} sub={`${copy.refundsOwedTitle} ${inr(tally.refundsOwed)}`} tone={matched ? 'gap-ok' : 'gap-bad'} />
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
                      on ? 'bg-white text-[#0a1428] shadow-[0_4px_16px_rgba(255,255,255,0.15)]' : 'text-white/55 ring-1 ring-white/10 hover:bg-white/[0.05] hover:text-white'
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
                    {m.label} <span className={`tabular-nums ${on ? 'text-[#0a1428]/60' : 'text-white/35'}`}>· {modeCounts[m.id]}</span>
                  </button>
                )
              })}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse text-left">
              <thead className="sticky top-0 z-10">
                <tr className="bg-[#0a1428]/95 text-[10px] font-extrabold uppercase tracking-[0.18em] text-white/40 backdrop-blur-xl">
                  <th scope="col" className="px-5 py-3 font-extrabold">
                    {copy.tableDetailsLabel}
                  </th>
                  <th scope="col" className="px-3 py-3 font-extrabold">
                    {copy.tableOrderLabel}
                  </th>
                  <th scope="col" className="hidden px-3 py-3 font-extrabold lg:table-cell">
                    {copy.tableTimeLabel}
                  </th>
                  <th scope="col" className="px-5 py-3 text-right font-extrabold">
                    {copy.tableAmountLabel}
                  </th>
                </tr>
              </thead>
              <tbody key={date + '-' + active + '-' + modeFilter + '-' + page} className="divide-y divide-white/[0.06]">
                {shown.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-5 py-8 text-center text-[13px] font-bold text-white/40">
                      {copy.noRowsLabel}
                    </td>
                  </tr>
                )}
                {shown.map((r, i) => {
                  const pill = statusPill(r.status, copy)
                  const meta = methodMeta(r.method, copy)
                  const stamp = fmtStamp(r.createdAt)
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
                      <td className="min-w-0 px-5 py-3.5 align-top">
                        <div className="flex items-start gap-3">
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
                          <div className="min-w-0 flex-1">
                            <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <span className="text-[15px] font-extrabold tracking-tight text-white">{r.player}</span>
                              {pill && (
                                <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider ring-1 ${pill.cls}`}>
                                  {pill.text}
                                </span>
                              )}
                              {r.tag.length > 0 && (
                                <span className="rounded-full bg-violet-400/10 px-2 py-0.5 text-[11px] font-extrabold text-violet-200 ring-1 ring-violet-400/40">
                                  + {r.tag}
                                </span>
                              )}
                            </p>
                            <p className="mt-1 flex flex-wrap items-center gap-x-2 text-[12px] font-semibold text-white/50 tabular-nums">
                              {meta.text.length > 0 && (
                                <span className="inline-flex items-center gap-1.5 font-extrabold text-white/75">
                                  <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${meta.dot} ${meta.glow}`} />
                                  {methodText(r, copy)}
                                </span>
                              )}
                              <span className="truncate">{r.slot}</span>
                            </p>
                            <p className="mt-0.5 font-mono text-[11px] font-semibold tracking-wide text-white/30 tabular-nums">
                              {r.phone}
                            </p>
                            {r.section === 'in' && r.refundAmount > 0 && (
                              <p className="mt-1.5 inline-flex flex-wrap items-center gap-x-1.5 rounded-lg bg-teal-400/[0.08] px-2 py-1 text-[11px] font-extrabold text-teal-100 ring-1 ring-teal-300/30 tabular-nums">
                                <span>{copy.statusRefundDoneLabel}</span>
                                <span>{inr(r.refundAmount)}</span>
                                {r.refundMethod && <span>· {methodMeta(r.refundMethod, copy).text}</span>}
                              </p>
                            )}
                            {r.note.length > 0 && (
                              <p className="mt-1.5 break-words border-l-2 border-teal-300/50 pl-2.5 text-[12px] font-semibold italic leading-snug text-teal-100/85">
                                “{r.note}”
                              </p>
                            )}
                            {r.recordedBy.length > 0 && (
                              <p className="mt-1 truncate text-[10px] font-bold uppercase tracking-[0.14em] text-white/35">
                                {r.recordedBy}
                              </p>
                            )}
                          </div>
                        </div>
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
                      <td className="whitespace-nowrap px-5 py-3.5 text-right align-top">
                        <p
                          className={`text-[16px] font-black tabular-nums ${
                            active === 'failed' ? 'text-red-200' : active === 'out' || active === 'refundsOwed' ? 'text-teal-100' : 'text-white'
                          }`}
                        >
                          {inr(r.amount)}
                        </p>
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
            <p className="flex items-center justify-between bg-[#0a1428] px-5 py-3.5 text-[13px] font-bold tabular-nums text-white/70">
              <span>
                {copy.expectedTitle} <span className="text-white/35">· {tally.bookings} {copy.countLabel}</span>
              </span>
              <span className="text-[15px] font-black text-white">{inr(tally.expected)}</span>
            </p>
            <p className="flex items-center justify-between bg-[#0a1428] px-5 py-3.5 text-[13px] font-bold tabular-nums text-white/70">
              <span>
                {copy.inTitle} <span className="text-white/35">· {copy.openTabLabel} {inr(tally.inOpen)} · {copy.settledLabel} {inr(tally.inSettled)}</span>
              </span>
              <span className="text-[15px] font-black text-white">{inr(tally.inTotal)}</span>
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
