'use client'

/*
 * Refund checklist behind a shutdown: one page (5 rows) of the bookings
 * a scoped cancel stamped, each with its refund record or a Record form.
 * The super-admin ticks handovers off one by one as cash goes out —
 * no bulk. Pages reload in place; recording refreshes. RefundExpander
 * is the collapsible menu that hides the checklist behind one tap on
 * every shut screen (venue day, whole sport, whole court, single block).
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { authedFetch } from '@/components/lib/authed-fetch'
import { RefundForm, type RefundCopy, type RefundRow } from '@/components/super-admin/refund-form'

export interface RefundBoxCopy extends RefundCopy {
  paidRowLabel: string
  titleLabel: string
  emptyLabel: string
  loadingLabel: string
  prevLabel: string
  nextLabel: string
}

/*
 * One collapsible menu for the refund checklist: a full-width header tap
 * (chevron turns as it opens) with the list tucked underneath. The parent
 * owns open state so a fresh shut can auto-open it and the staff can
 * collapse it back with the same tap.
 */
export function RefundExpander({
  open,
  onToggle,
  label,
  children,
}: {
  open: boolean
  onToggle: () => void
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="mt-2 overflow-hidden rounded-2xl bg-black/30 ring-1 ring-white/10">
      <button
        suppressHydrationWarning
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className="flex min-h-[48px] w-full items-center gap-2 px-3.5 text-left transition-all hover:bg-white/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red active:bg-white/[0.05]"
      >
        <span
          aria-hidden
          className={`text-[16px] font-black leading-none text-teal-200 transition-transform duration-200 ${open ? 'rotate-90' : ''}`}
        >
          ›
        </span>
        <span className="flex-1 text-[12px] font-extrabold uppercase tracking-[0.12em] text-teal-100">{label}</span>
        <span className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide ring-1 transition-all ${open ? 'bg-teal-400/20 text-teal-100 ring-teal-300/50' : 'bg-teal-400/10 text-teal-100/70 ring-teal-300/30'}`}>
          {open ? '–' : '+'}
        </span>
      </button>
      {open && <div className="border-t border-dashed border-white/10 px-3.5 pb-3.5">{children}</div>}
    </div>
  )
}

interface BoxRow {
  id: string
  playerName: string
  userPhone: string
  slotStart: string
  slotEnd: string
  amountPaise: number
  paidPaise: number
  refund: RefundRow | null
}

function fmtRange(start: string, end: string) {
  const t = (x: string) => {
    const [h, m] = x.split(':').map(Number)
    const ap = h! >= 12 ? 'PM' : 'AM'
    return `${h! % 12 === 0 ? 12 : h! % 12}:${String(m).padStart(2, '0')} ${ap}`
  }
  return `${t(start)} – ${t(end)}`
}

export function RefundBox({
  date,
  sport,
  court,
  start,
  end,
  copy,
}: {
  date: string
  sport: string | null
  court: string | null
  start: string | null
  end: string | null
  copy: RefundBoxCopy
}) {
  const [rows, setRows] = useState<BoxRow[]>([])
  const [total, setTotal] = useState(0)
  const [pages, setPages] = useState(1)
  const [pageNum, setPageNum] = useState(1)
  const [recorded, setRecorded] = useState(0)
  const [loading, setLoading] = useState(true)
  const [failed, setFailed] = useState(false)
  const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`
  const reqId = useRef(0)

  const load = useCallback(
    async (p: number) => {
      const id = ++reqId.current
      setLoading(true)
      setFailed(false)
      try {
        const q = new URLSearchParams({ date, page: String(p) })
        if (sport) q.set('sport', sport)
        if (court) q.set('court', court)
        if (start) q.set('start', start)
        if (end) q.set('end', end)
        const res = await authedFetch(`/api/super-admin/refunds?${q.toString()}`, { session: true })
        if (reqId.current !== id) return
        if (!res.ok) {
          setFailed(true)
          setLoading(false)
          return
        }
        const data = await res.json()
        setRows(data.items ?? [])
        setTotal(data.total ?? 0)
        setPages(Math.max(1, data.pages ?? 1))
        setPageNum(p)
        setRecorded(typeof data.recorded === 'number' ? data.recorded : 0)
        setLoading(false)
      } catch {
        if (reqId.current !== id) return
        setFailed(true)
        setLoading(false)
      }
    },
    [date, sport, court, start, end],
  )

  // One-shot page fetch on mount; every update after that is event-driven
  // (pager taps, saved refunds), guarded by request ids — no render loop.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(1)
  }, [load])

  if (loading && rows.length === 0) {
    return (
      <p className="mt-2 rounded-xl bg-white/[0.03] px-3 py-2.5 text-center text-[12px] font-bold text-white/60 ring-1 ring-white/10">
        {copy.loadingLabel}
      </p>
    )
  }
  if (failed) {
    return (
      <p role="alert" className="mt-2 rounded-xl bg-red/10 px-3 py-2.5 text-center text-[12px] font-bold text-red-200 ring-1 ring-red/40">
        {copy.errLabel}
      </p>
    )
  }
  if (rows.length === 0 && total === 0) {
    return (
      <p className="mt-2 rounded-xl bg-white/[0.03] px-3 py-2.5 text-center text-[12px] font-bold text-white/60 ring-1 ring-white/10">
        {copy.emptyLabel}
      </p>
    )
  }

  return (
    <div className="mt-2.5 border-t border-dashed border-white/10 pt-2.5">
      <p className="text-[12px] font-extrabold uppercase tracking-[0.12em] text-white/55 tabular-nums">
        {copy.titleLabel} · {recorded}/{total}
      </p>
      <ul className="mt-2 space-y-2">
        {rows.map((b) => (
          <li
            key={b.id}
            className="overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.015] transition-all hover:border-white/20"
          >
            <div className="flex items-center gap-3 px-3.5 pt-3.5">
              <span
                aria-hidden
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red/10 text-base font-black text-red-200 ring-1 ring-red/50"
              >
                {(b.playerName.trim().charAt(0) || '?').toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-extrabold text-white">{b.playerName}</p>
                <p className="truncate text-[11px] font-semibold text-white/45 tabular-nums">{b.userPhone}</p>
              </div>
              <div className="shrink-0 text-right">
                <p className="text-[13px] font-black text-white tabular-nums">{fmtRange(b.slotStart, b.slotEnd)}</p>
                <p className="mt-0.5 text-[11px] font-bold text-emerald-200/80 tabular-nums">
                  {copy.paidRowLabel} {inr(b.paidPaise)}
                </p>
              </div>
            </div>
            <div className="px-3.5 pb-3.5">
              <RefundForm
                bookingId={b.id}
                paidPaise={b.paidPaise}
                refund={b.refund}
                scope={{ sport, court, start, end }}
                copy={copy}
                onSaved={() => load(pageNum)}
              />
            </div>
          </li>
        ))}
      </ul>
      {pages > 1 && (
        <nav className="mt-2.5 flex items-center justify-center gap-1.5" aria-label={copy.titleLabel}>
          <button
            suppressHydrationWarning
            type="button"
            onClick={() => pageNum > 1 && void load(pageNum - 1)}
            aria-label={copy.prevLabel}
            disabled={pageNum <= 1 || loading}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[15px] font-black text-white/65 ring-1 ring-white/10 transition-all hover:bg-white/[0.05] hover:text-white active:scale-[0.97] disabled:opacity-40"
          >
            ‹
          </button>
          <span className="text-[12px] font-extrabold text-white/50 tabular-nums">
            {pageNum} / {pages}
          </span>
          <button
            suppressHydrationWarning
            type="button"
            onClick={() => pageNum < pages && void load(pageNum + 1)}
            aria-label={copy.nextLabel}
            disabled={pageNum >= pages || loading}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[15px] font-black text-white/65 ring-1 ring-white/10 transition-all hover:bg-white/[0.05] hover:text-white active:scale-[0.97] disabled:opacity-40"
          >
            ›
          </button>
        </nav>
      )}
    </div>
  )
}
