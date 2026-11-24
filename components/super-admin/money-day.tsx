'use client'

/*
 * One day's money as real tables with numbered pages (5 rows each):
 * every row carries its player + phone, slot, status, timestamp where
 * one exists, and a clickable order id into the staff receipt. Sections:
 * money in, money out, still owed (balances + open extra charges, each
 * charge its own violet-tagged row), refunds to hand over, failed
 * payments — then the difference band.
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
  refundsOwed: number
  refundsOwedCount: number
  failedCount: number
  failedTotal: number
  gap: number
  bookings: number
}

export interface MoneyLine {
  section: 'in' | 'out' | 'owed' | 'refundsOwed' | 'failed'
  method: 'online' | 'cash' | 'gpay' | null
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
  tableAmountLabel: string
  statusPaidLabel: string
  statusPendingLabel: string
  statusCancelledLabel: string
  statusRefundDoneLabel: string
}

const PAGE = 5

function methodLabel(method: 'online' | 'cash' | 'gpay' | null, copy: MoneyDayCopy) {
  if (method === 'cash') return copy.cashLabel
  if (method === 'gpay') return copy.gpayLabel
  return copy.onlineLabel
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
  if (!iso) return ''
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return ''
  return `${dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, ${dt
    .toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true })
    .toUpperCase()}`
}

function Table({
  title,
  total,
  rows,
  copy,
  tone,
}: {
  title: string
  total: string
  rows: MoneyLine[]
  copy: MoneyDayCopy
  tone: 'in' | 'out' | 'owed' | 'failed'
}) {
  const [page, setPage] = useState(1)
  const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`
  if (rows.length === 0) return null
  const pages = Math.max(1, Math.ceil(rows.length / PAGE))
  const safe = Math.min(page, pages)
  const shown = rows.slice((safe - 1) * PAGE, safe * PAGE)
  return (
    <div className="mt-4 overflow-hidden rounded-2xl bg-white/[0.02] ring-1 ring-white/10">
      <div className="flex items-baseline justify-between gap-3 border-b border-white/10 px-4 py-3">
        <p className="text-[12px] font-extrabold uppercase tracking-[0.14em] text-white/55 tabular-nums">
          {title} · {rows.length}
        </p>
        <p className="text-[15px] font-black text-white tabular-nums">{total}</p>
      </div>
      <table className="w-full border-collapse text-left">
        <thead>
          <tr className="border-b border-dashed border-white/10 text-[10px] font-extrabold uppercase tracking-[0.14em] text-white/35">
            <th scope="col" className="px-4 py-2 font-extrabold">
              {copy.tableDetailsLabel}
            </th>
            <th scope="col" className="px-2 py-2 font-extrabold">
              {copy.tableOrderLabel}
            </th>
            <th scope="col" className="px-4 py-2 text-right font-extrabold">
              {copy.tableAmountLabel}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-white/[0.06]">
          {shown.map((r, i) => {
            const pill = statusPill(r.status, copy)
            const stamp = fmtStamp(r.createdAt)
            return (
              <tr key={`${r.section}-${(safe - 1) * PAGE + i}-${r.orderId ?? ''}-${r.amount}`} className="transition-colors hover:bg-white/[0.025]">
                <td className="min-w-0 px-4 py-2.5 align-top">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] font-extrabold text-white">
                    <span>
                      {r.method ? `${methodLabel(r.method, copy)} · ` : ''}
                      {r.player}
                    </span>
                    {pill && (
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ring-1 ${pill.cls}`}>
                        {pill.text}
                      </span>
                    )}
                    {r.tag.length > 0 && (
                      <span className="truncate text-[11px] font-extrabold text-violet-200">+ {r.tag}</span>
                    )}
                  </p>
                  <p className="mt-0.5 truncate text-[11px] font-semibold text-white/45 tabular-nums">{r.slot}</p>
                  <p className="truncate text-[10px] font-semibold text-white/30 tabular-nums">{r.phone}</p>
                  {r.note.length > 0 && (
                    <p className="mt-0.5 break-words text-[11px] font-semibold leading-snug text-teal-100/75">{r.note}</p>
                  )}
                  {r.recordedBy.length > 0 && (
                    <p className="mt-0.5 truncate text-[10px] font-semibold text-white/30">{r.recordedBy}</p>
                  )}
                </td>
                <td className="whitespace-nowrap px-2 py-2.5 align-top font-mono text-[11px] font-bold">
                  {r.orderId ? (
                    <Link
                      href={`/super-admin/orders/${r.orderId}`}
                      className="text-red-300 underline decoration-red-300/40 underline-offset-2 transition-all hover:text-red-200"
                    >
                      {r.orderId.length > 18 ? `${r.orderId.slice(0, 18)}…` : r.orderId}
                    </Link>
                  ) : (
                    <span className="text-white/25">—</span>
                  )}
                </td>
                <td className="whitespace-nowrap px-4 py-2.5 text-right align-top">
                  <p
                    className={`text-[14px] font-black tabular-nums ${
                      tone === 'failed' ? 'text-red-200' : tone === 'out' ? 'text-teal-100' : 'text-white'
                    }`}
                  >
                    {inr(r.amount)}
                  </p>
                  {stamp.length > 0 && (
                    <p className="mt-0.5 text-[10px] font-semibold text-white/30 tabular-nums">{stamp}</p>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {pages > 1 && (
        <nav className="flex items-center justify-center gap-1.5 border-t border-white/[0.07] px-4 py-2.5" aria-label={title}>
          {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
            <button
              suppressHydrationWarning
              key={n}
              type="button"
              onClick={() => setPage(n)}
              aria-current={n === safe ? 'page' : undefined}
              className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[12px] font-extrabold tabular-nums transition-all active:scale-[0.97] ${
                n === safe ? 'bg-red text-white shadow-[0_6px_20px_rgba(220,38,38,0.4)]' : 'text-white/55 ring-1 ring-white/[0.08] hover:bg-white/[0.04] hover:text-white'
              }`}
            >
              {n}
            </button>
          ))}
        </nav>
      )}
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
  const of = (section: MoneyLine['section']) => lines.filter((l) => l.section === section)
  return (
    <div>
      <div
        className={`flex items-center justify-between gap-3 rounded-2xl px-4 py-3.5 ring-1 ${
          matched ? 'bg-emerald-500/10 ring-emerald-400/40' : 'bg-red/[0.08] ring-red/30'
        }`}
      >
        <div className="min-w-0">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-white/45 tabular-nums">{date}</p>
          <p className={`mt-0.5 text-[13px] font-extrabold leading-snug ${matched ? 'text-emerald-100' : 'text-red-100'}`}>
            {matched ? copy.matchedLabel : copy.gapLabel}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-white/40">{copy.gapTitle}</p>
          <p className={`text-2xl font-black tracking-tight tabular-nums ${matched ? 'text-emerald-100' : 'text-white'}`}>
            {inr(tally.gap)}
          </p>
        </div>
      </div>

      {empty ? (
        <p className="mt-3 rounded-2xl bg-white/[0.02] px-4 py-6 text-center text-[13px] font-bold text-white/50 ring-1 ring-white/10">
          {isFuture ? copy.futureLabel : copy.emptyLabel}
        </p>
      ) : (
        <>
          <Table title={copy.inTitle} total={inr(tally.inTotal)} rows={of('in')} copy={copy} tone="in" />
          <Table title={copy.outTitle} total={inr(tally.outTotal)} rows={of('out')} copy={copy} tone="out" />
          <Table title={copy.owedTitle} total={inr(tally.owed)} rows={of('owed')} copy={copy} tone="owed" />
          <Table
            title={copy.refundsOwedTitle}
            total={inr(tally.refundsOwed)}
            rows={of('refundsOwed')}
            copy={copy}
            tone="out"
          />
          <Table title={copy.failedTitle} total={inr(tally.failedTotal)} rows={of('failed')} copy={copy} tone="failed" />
          <div className="mt-3 rounded-2xl bg-white/[0.03] px-4 py-2 text-[13px] font-bold tabular-nums ring-1 ring-white/10">
            <p className="flex items-center justify-between py-1 text-white/70">
              <span>
                {copy.expectedTitle} <span className="text-white/35">· {tally.bookings} {copy.countLabel}</span>
              </span>
              <span className="text-white">{inr(tally.expected)}</span>
            </p>
            <p className="flex items-center justify-between border-t border-dashed border-white/10 py-1 text-white/70">
              <span>
                {copy.inTitle} <span className="text-white/35">· {copy.openTabLabel} {inr(tally.inOpen)} · {copy.settledLabel} {inr(tally.inSettled)}</span>
              </span>
              <span className="text-white">{inr(tally.inTotal)}</span>
            </p>
          </div>
        </>
      )}
    </div>
  )
}
