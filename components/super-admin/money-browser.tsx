'use client'

/*
 * Money island: full-width console for the venue's day-by-day tally. The
 * month board lists every date of the selected month with that day's
 * summary; the collapsible report panel sits above it, and the selected
 * day's money (verdict band, stat cards, topic tabs, entry cards and
 * read-only detail popup) follows below. The "what this page is" note
 * stays at the very end. Month moves and day picks repaint in place; the
 * first paint arrives from the server.
 */

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { authedFetch } from '@/components/lib/authed-fetch'
import {
  MoneyBoard,
  type GapRow,
  type MoneyBoardCopy,
  type MoneyLine,
  type MoneyMonthDay,
  type MoneyTally,
  type WeekOrder,
} from '@/components/super-admin/money-board'
import { venueToday } from '@/lib/venue-time.js'

export interface MoneyBrowserCopy extends MoneyBoardCopy {
  heading: string
  shownTitle: string
  shownInLabel: string
  shownOutLabel: string
  shownExpectedLabel: string
  shownOwedLabel: string
  shownRefundsOwedLabel: string
  calendarLabel: string
  yearLabel: string
  csvTitle: string
  csvBody: string
  csvScopeLabel: string
  csvScopeHelp: string
  csvDayLabel: string
  csvMonthLabel: string
  csvYearLabel: string
  csvDayInputLabel: string
  csvDayHelp: string
  csvMonthInputLabel: string
  csvMonthHelp: string
  csvYearInputLabel: string
  csvYearHelp: string
  csvCurrentLabel: string
  csvDownloadLabel: string
  csvMakingLabel: string
  csvFailedLabel: string
  csvDoneLabel: string
  pdfDownloadLabel: string
  pdfMakingLabel: string
  pdfDoneLabel: string
  csvShowLabel: string
  csvHideLabel: string
}

function MoneyCsvExport({
  currentDate,
  copy,
  open,
  onToggle,
}: {
  currentDate: string
  copy: MoneyBrowserCopy
  open: boolean
  onToggle: () => void
}) {
  const [scope, setScope] = useState<'day' | 'month' | 'year'>('day')
  const [dayVal, setDayVal] = useState(currentDate)
  const [monthVal, setMonthVal] = useState(currentDate.slice(0, 7))
  const [yearVal, setYearVal] = useState(currentDate.slice(0, 4))
  const [busyKind, setBusyKind] = useState<null | 'csv' | 'pdf'>(null)
  const [failedKind, setFailedKind] = useState<null | 'csv' | 'pdf'>(null)
  const [doneKind, setDoneKind] = useState<null | 'csv' | 'pdf'>(null)
  const [wait, setWait] = useState(0)

  useEffect(() => {
    if (wait <= 0) return
    const t = setTimeout(() => setWait((s) => Math.max(0, s - 1)), 1000)
    return () => clearTimeout(t)
  }, [wait])

  const query = scope === 'day' ? `date=${dayVal}` : scope === 'month' ? `month=${monthVal}` : `year=${yearVal}`
  const current = scope === 'day' ? dayVal : scope === 'month' ? monthVal : yearVal
  const valid =
    scope === 'day'
      ? /^\d{4}-\d{2}-\d{2}$/.test(dayVal)
      : scope === 'month'
        ? /^\d{4}-\d{2}$/.test(monthVal)
        : /^\d{4}$/.test(yearVal) && Number(yearVal) >= 2020 && Number(yearVal) <= 2100

  const download = async (kind: 'csv' | 'pdf') => {
    if (busyKind || !valid) return
    setBusyKind(kind)
    setFailedKind(null)
    setDoneKind(null)
    setWait(0)
    try {
      const res = await authedFetch(`/api/super-admin/reconciliation/${kind}?${query}`, { session: true })
      if (!res.ok) {
        if (res.status === 429) {
          const body = await res.json().catch(() => null)
          const secs = Number(body?.retryAfterSecs)
          setWait(Number.isFinite(secs) && secs > 0 ? Math.ceil(secs) : 60)
        }
        throw new Error('bad')
      }
      const blob = await res.blob()
      const dispo = res.headers.get('content-disposition') ?? ''
      const named = dispo.match(/filename="([^"]+)"/)?.[1] ?? `saif-money-${scope}-${current}.${kind}`
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = named
      document.body.appendChild(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 5000)
      setDoneKind(kind)
    } catch {
      setFailedKind(kind)
    } finally {
      setBusyKind(null)
    }
  }

  const resetStatus = () => {
    setFailedKind(null)
    setDoneKind(null)
  }

  const scopeBtn = (id: 'day' | 'month' | 'year', label: string) => {
    const on = scope === id
    return (
      <button
        suppressHydrationWarning
        key={id}
        type="button"
        aria-pressed={on}
        onClick={() => {
          setScope(id)
          resetStatus()
        }}
        className={`flex min-h-[44px] flex-1 items-center justify-center rounded-2xl px-4 text-[13px] font-extrabold transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red ${
          on
            ? 'bg-red text-white shadow-[0_6px_20px_rgba(220,38,38,0.4)]'
            : 'bg-white/[0.03] text-white/60 ring-1 ring-white/10 hover:bg-white/[0.06] hover:text-white'
        }`}
      >
        {label}
      </button>
    )
  }

  return (
    <section
      aria-label={copy.csvTitle}
      className="mt-5 overflow-hidden rounded-3xl bg-white/[0.02] ring-1 ring-white/10"
    >
      <button
        suppressHydrationWarning
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls="money-export-panel"
        className="flex min-h-[64px] w-full items-center gap-3 px-5 py-4 text-left transition-all hover:bg-white/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red active:bg-white/[0.05]"
      >
        <span
          aria-hidden
          className={`text-xl font-black leading-none text-red-300 transition-transform duration-200 ${open ? 'rotate-90' : ''}`}
        >
          ›
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[12px] font-extrabold uppercase tracking-[0.16em] text-white/50">
            {copy.csvTitle}
          </span>
          <span className="mt-1 block max-w-3xl text-[13px] font-semibold leading-relaxed text-white/60">
            {copy.csvBody}
          </span>
        </span>
        <span className="shrink-0 rounded-full bg-white/[0.04] px-3 py-1.5 text-[11px] font-extrabold text-white/60 ring-1 ring-white/10">
          {open ? copy.csvHideLabel : copy.csvShowLabel}
        </span>
      </button>
      {open && (
        <div id="money-export-panel" className="space-y-4 border-t border-white/10 px-5 py-4">
          <div>
            <p id="csv-scope-label" className="text-[13px] font-extrabold text-white">
              {copy.csvScopeLabel}
            </p>
            <p className="mt-1 text-[12px] font-semibold leading-relaxed text-white/45">{copy.csvScopeHelp}</p>
            <div className="mt-2.5 flex gap-2" role="group" aria-labelledby="csv-scope-label">
              {scopeBtn('day', copy.csvDayLabel)}
              {scopeBtn('month', copy.csvMonthLabel)}
              {scopeBtn('year', copy.csvYearLabel)}
            </div>
            <p className="mt-2 text-[12px] font-bold text-white/40 tabular-nums">
              {copy.csvCurrentLabel}:{' '}
              {scope === 'day' ? copy.csvDayLabel : scope === 'month' ? copy.csvMonthLabel : copy.csvYearLabel}
            </p>
          </div>

          {scope === 'day' && (
            <div>
              <label htmlFor="csv-day" className="text-[13px] font-extrabold text-white">
                {copy.csvDayInputLabel}
              </label>
              <p className="mt-1 text-[12px] font-semibold leading-relaxed text-white/45">{copy.csvDayHelp}</p>
              <input
                id="csv-day"
                type="date"
                value={dayVal}
                onChange={(e) => {
                  setDayVal(e.target.value)
                  resetStatus()
                }}
                className="mt-2.5 flex min-h-[52px] w-full items-center rounded-2xl bg-white/[0.03] px-4 text-[15px] font-bold text-white ring-1 ring-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
              />
              <p className="mt-2 text-[12px] font-bold text-white/40 tabular-nums">
                {copy.csvCurrentLabel}: {dayVal || '—'}
              </p>
            </div>
          )}

          {scope === 'month' && (
            <div>
              <label htmlFor="csv-month" className="text-[13px] font-extrabold text-white">
                {copy.csvMonthInputLabel}
              </label>
              <p className="mt-1 text-[12px] font-semibold leading-relaxed text-white/45">{copy.csvMonthHelp}</p>
              <input
                id="csv-month"
                type="month"
                value={monthVal}
                onChange={(e) => {
                  setMonthVal(e.target.value)
                  resetStatus()
                }}
                className="mt-2.5 flex min-h-[52px] w-full items-center rounded-2xl bg-white/[0.03] px-4 text-[15px] font-bold text-white ring-1 ring-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
              />
              <p className="mt-2 text-[12px] font-bold text-white/40 tabular-nums">
                {copy.csvCurrentLabel}: {monthVal || '—'}
              </p>
            </div>
          )}

          {scope === 'year' && (
            <div>
              <label htmlFor="csv-year" className="text-[13px] font-extrabold text-white">
                {copy.csvYearInputLabel}
              </label>
              <p className="mt-1 text-[12px] font-semibold leading-relaxed text-white/45">{copy.csvYearHelp}</p>
              <input
                id="csv-year"
                type="number"
                inputMode="numeric"
                min={2020}
                max={2100}
                step={1}
                value={yearVal}
                onChange={(e) => {
                  setYearVal(e.target.value)
                  resetStatus()
                }}
                placeholder="2026"
                className="mt-2.5 flex min-h-[52px] w-full items-center rounded-2xl bg-white/[0.03] px-4 text-[15px] font-bold text-white ring-1 ring-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
              />
              <p className="mt-2 text-[12px] font-bold text-white/40 tabular-nums">
                {copy.csvCurrentLabel}: {yearVal || '—'}
              </p>
            </div>
          )}

          <div className="flex flex-col gap-2 pb-1 sm:flex-row">
            <button
              suppressHydrationWarning
              type="button"
              onClick={() => download('csv')}
              disabled={busyKind !== null || !valid || wait > 0}
              aria-disabled={busyKind !== null || !valid || wait > 0}
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-white/[0.04] px-6 text-[15px] font-extrabold text-white ring-1 ring-white/15 transition-all hover:bg-white/[0.08] active:scale-[0.99] disabled:opacity-60 sm:w-auto sm:min-w-[200px]"
            >
              {busyKind === 'csv'
                ? copy.csvMakingLabel
                : wait > 0
                  ? `${copy.csvDownloadLabel} · ${wait}s`
                  : copy.csvDownloadLabel}
            </button>
            <button
              suppressHydrationWarning
              type="button"
              onClick={() => download('pdf')}
              disabled={busyKind !== null || !valid || wait > 0}
              aria-disabled={busyKind !== null || !valid || wait > 0}
              className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-red to-[#a31212] px-6 text-[15px] font-extrabold text-white shadow-[0_8px_24px_rgba(220,38,38,0.45)] transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-60 sm:w-auto sm:min-w-[200px]"
            >
              {busyKind === 'pdf'
                ? copy.pdfMakingLabel
                : wait > 0
                  ? `${copy.pdfDownloadLabel} · ${wait}s`
                  : copy.pdfDownloadLabel}
            </button>
          </div>
          <div>
            {failedKind && (
              <p role="alert" className="mt-2.5 text-[13px] font-bold text-red-200">
                {wait > 0 ? copy.slowDownLabel : copy.csvFailedLabel}
              </p>
            )}
            {!failedKind && doneKind === 'csv' && (
              <p role="status" className="mt-2.5 text-[13px] font-bold text-emerald-200">
                {copy.csvDoneLabel}
              </p>
            )}
            {!failedKind && doneKind === 'pdf' && (
              <p role="status" className="mt-2.5 text-[13px] font-bold text-emerald-200">
                {copy.pdfDoneLabel}
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  )
}

export function MoneyBrowser({
  initialDate,
  initialTally,
  initialLines,
  initialGaps,
  sports,
  pending,
  copy,
}: {
  initialDate: string
  initialTally: MoneyTally | null
  initialLines: MoneyLine[]
  initialGaps: { under: GapRow[]; over: GapRow[] }
  sports: Array<{ slug: string; name: string }>
  pending: WeekOrder[]
  copy: MoneyBrowserCopy
}) {
  const router = useRouter()
  const today = venueToday()
  const [date, setDate] = useState(initialDate)
  const [year, setYear] = useState(() => Number(initialDate.slice(0, 4)))
  const [monthIdx, setMonthIdx] = useState(() => Number(initialDate.slice(5, 7)) - 1)
  const [days, setDays] = useState<Record<string, MoneyMonthDay>>({})
  const [monthLoading, setMonthLoading] = useState(true)
  const [monthFailed, setMonthFailed] = useState(false)
  const [monthReloadKey, setMonthReloadKey] = useState(0)
  const [tally, setTally] = useState<MoneyTally | null>(initialTally)
  const [lines, setLines] = useState<MoneyLine[]>(initialLines)
  const [gaps, setGaps] = useState<{ under: GapRow[]; over: GapRow[] }>(initialGaps)
  const [failed, setFailed] = useState(false)
  const [slowDown, setSlowDown] = useState(0)
  const [loading, setLoading] = useState(!initialTally)
  const [reloadKey, setReloadKey] = useState(0)
  const [exportOpen, setExportOpen] = useState(false)
  const pristine = useRef(true)

  useEffect(() => {
    if (slowDown <= 0) return
    const t = setTimeout(() => setSlowDown((s) => Math.max(0, s - 1)), 1000)
    return () => clearTimeout(t)
  }, [slowDown])

  useEffect(() => {
    let live = true
    const run = async () => {
      try {
        const res = await authedFetch(
          `/api/super-admin/reconciliation?month=${year}-${String(monthIdx + 1).padStart(2, '0')}`,
          { session: true },
        )
        if (!live) return
        if (!res.ok) throw new Error('bad')
        const data = await res.json().catch(() => null)
        if (!live) return
        if (!data?.ok || !data.days) throw new Error('bad')
        setDays(data.days)
      } catch {
        if (!live) return
        setMonthFailed(true)
      } finally {
        if (live) setMonthLoading(false)
      }
    }
    run()
    return () => {
      live = false
    }
  }, [year, monthIdx, monthReloadKey])

  useEffect(() => {
    let live = true
    // First paint already carries today's tally from the server —
    // don't refetch it on mount, only on movement or retry.
    if (pristine.current && date === initialDate && reloadKey === 0 && initialTally) {
      pristine.current = false
      return () => {
        live = false
      }
    }
    pristine.current = false
    const run = async () => {
      try {
        const res = await authedFetch(`/api/super-admin/reconciliation?date=${date}`, { session: true })
        if (!live) return
        if (!res.ok) {
          // 429 means the day's tally asked too often: show the cooldown
          // instead of letting retry hammer a locked door.
          if (res.status === 429) {
            const body = await res.json().catch(() => null)
            const wait = Number(body?.retryAfterSecs)
            setSlowDown(Number.isFinite(wait) && wait > 0 ? Math.ceil(wait) : 60)
          }
          throw new Error('bad')
        }
        const data = await res.json().catch(() => null)
        if (!live) return
        if (!data?.ok || !data.tally) throw new Error('bad')
        setTally(data.tally)
        setLines(
          Array.isArray(data.tableLines)
            ? data.tableLines
            : Array.isArray(data.lines)
              ? data.lines
              : [],
        )
        setGaps(data.gaps && Array.isArray(data.gaps.under) ? data.gaps : { under: [], over: [] })
      } catch {
        if (!live) return
        setFailed(true)
        setTally(null)
        setLines([])
        setGaps({ under: [], over: [] })
      } finally {
        if (live) setLoading(false)
      }
    }
    run()
    return () => {
      live = false
    }
  }, [date, reloadKey, initialDate, initialTally])

  const selectDate = (iso: string) => {
    if (iso === date) return
    setDate(iso)
    setLoading(true)
    setFailed(false)
    setSlowDown(0)
    // Drop the previous day's figures straight away: the header must never
    // show the old day's money or booked count while the new day loads.
    setTally(null)
    setLines([])
    setGaps({ under: [], over: [] })
  }

  const reloadMonth = () => {
    setDays({})
    setMonthLoading(true)
    setMonthFailed(false)
    setMonthReloadKey((k) => k + 1)
  }

  const pickMonth = (y: number, m: number) => {
    const next = new Date(Date.UTC(y, m, 1))
    const ny = next.getUTCFullYear()
    const nm = next.getUTCMonth()
    if (ny !== year || nm !== monthIdx) {
      setYear(ny)
      setMonthIdx(nm)
      setDays({})
      setMonthLoading(true)
      setMonthFailed(false)
    }
    const prefix = `${ny}-${String(nm + 1).padStart(2, '0')}`
    if (!date.startsWith(prefix)) {
      selectDate(today.startsWith(prefix) ? today : `${prefix}-01`)
    }
  }

  const refreshAll = () => {
    setMonthLoading(true)
    setMonthFailed(false)
    setDays({})
    setMonthReloadKey((k) => k + 1)
    setLoading(true)
    setFailed(false)
    setSlowDown(0)
    setReloadKey((k) => k + 1)
    router.refresh()
  }

  const retryDay = () => {
    setLoading(true)
    setFailed(false)
    setSlowDown(0)
    setReloadKey((k) => k + 1)
  }

  return (
    <div className="staff-pure-white">
      <MoneyBoard
        date={date}
        today={today}
        year={year}
        monthIdx={monthIdx}
        days={days}
        monthLoading={monthLoading}
        monthFailed={monthFailed}
        onPickDate={selectDate}
        onMonth={pickMonth}
        onMonthRetry={reloadMonth}
        tally={tally}
        lines={lines}
        gaps={gaps}
        dayLoading={loading}
        dayFailed={failed}
        slowDown={slowDown}
        onDayRetry={retryDay}
        sports={sports}
        pending={pending}
        copy={copy}
        onRefresh={refreshAll}
        exportPanel={
          <MoneyCsvExport
            key={date}
            currentDate={date}
            copy={copy}
            open={exportOpen}
            onToggle={() => setExportOpen((o) => !o)}
          />
        }
      />

      <div className="mt-6 overflow-hidden rounded-3xl bg-white/[0.02] ring-1 ring-white/10">
        <div className="border-b border-white/10 px-5 py-4">
          <p className="text-[12px] font-extrabold uppercase tracking-[0.16em] text-white/50">{copy.shownTitle}</p>
          <p className="mt-2 max-w-3xl text-[14px] font-semibold leading-relaxed text-white/60">{copy.body}</p>
        </div>
        <ul className="grid gap-px bg-white/[0.06] sm:grid-cols-2 lg:grid-cols-3">
          {[copy.dayBasisLabel, copy.shownInLabel, copy.shownOutLabel, copy.shownExpectedLabel, copy.shownOwedLabel, copy.shownRefundsOwedLabel].map(
            (line) => (
              <li
                key={line}
                className="flex gap-2.5 bg-card-deep px-5 py-3.5 text-[13px] font-semibold leading-snug text-white/65"
              >
                <span aria-hidden className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-red/70" />
                {line}
              </li>
            ),
          )}
        </ul>
      </div>
    </div>
  )
}
