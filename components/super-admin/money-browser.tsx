'use client'

/*
 * Money island: full-width console for the day's tally. Calendar rail on
 * the left (sticky on desktop), the verdict band + topic table on the
 * right, legend under the calendar, and the "what this page is" note at
 * the very end. Month moves and day picks repaint in place; the first
 * paint arrives from the server.
 */

import { useEffect, useRef, useState } from 'react'
import { authedFetch } from '@/components/lib/authed-fetch'
import { MoneyCalendar, type MoneyDayDot } from '@/components/super-admin/money-calendar'
import { MoneyDay, type GapRow, type MoneyDayCopy, type MoneyLine, type MoneyTally } from '@/components/super-admin/money-day'

export interface MoneyBrowserCopy extends MoneyDayCopy {
  heading: string
  body: string
  shownTitle: string
  shownInLabel: string
  shownOutLabel: string
  shownExpectedLabel: string
  shownOwedLabel: string
  shownRefundsOwedLabel: string
  calendarLabel: string
  prevYearLabel: string
  nextYearLabel: string
  yearLabel: string
  prevMonthLabel: string
  nextMonthLabel: string
  todayLabel: string
  legendMatchedLabel: string
  legendOwedLabel: string
  legendGapLabel: string
  loadingLabel: string
  failedLabel: string
  retryLabel: string
  slowDownLabel: string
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
}

function todayLocal() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function MoneyCsvExport({ currentDate, copy }: { currentDate: string; copy: MoneyBrowserCopy }) {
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
          on ? 'bg-red text-white shadow-[0_6px_20px_rgba(220,38,38,0.4)]' : 'bg-white/[0.03] text-white/60 ring-1 ring-white/10 hover:bg-white/[0.06] hover:text-white'
        }`}
      >
        {label}
      </button>
    )
  }

  return (
    <section aria-label={copy.csvTitle} className="mt-5 overflow-hidden rounded-3xl bg-white/[0.02] ring-1 ring-white/10">
      <div className="border-b border-white/10 px-5 py-4">
        <p className="text-[12px] font-extrabold uppercase tracking-[0.16em] text-white/50">{copy.csvTitle}</p>
        <p className="mt-2 max-w-3xl text-[14px] font-semibold leading-relaxed text-white/60">{copy.csvBody}</p>
      </div>
      <div className="space-y-4 px-5 py-4">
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
            {copy.csvCurrentLabel}: {scope === 'day' ? copy.csvDayLabel : scope === 'month' ? copy.csvMonthLabel : copy.csvYearLabel}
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
            {busyKind === 'csv' ? copy.csvMakingLabel : wait > 0 ? `${copy.csvDownloadLabel} · ${wait}s` : copy.csvDownloadLabel}
          </button>
          <button
            suppressHydrationWarning
            type="button"
            onClick={() => download('pdf')}
            disabled={busyKind !== null || !valid || wait > 0}
            aria-disabled={busyKind !== null || !valid || wait > 0}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-b from-red to-[#a31212] px-6 text-[15px] font-extrabold text-white shadow-[0_8px_24px_rgba(220,38,38,0.45)] transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-60 sm:w-auto sm:min-w-[200px]"
          >
            {busyKind === 'pdf' ? copy.pdfMakingLabel : wait > 0 ? `${copy.pdfDownloadLabel} · ${wait}s` : copy.pdfDownloadLabel}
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
    </section>
  )
}

export function MoneyBrowser({
  initialDate,
  initialTally,
  initialLines,
  initialGaps,
  copy,
}: {
  initialDate: string
  initialTally: MoneyTally | null
  initialLines: MoneyLine[]
  initialGaps: { under: GapRow[]; over: GapRow[] }
  copy: MoneyBrowserCopy
}) {
  const today = todayLocal()
  const [date, setDate] = useState(initialDate)
  const [year, setYear] = useState(() => Number(initialDate.slice(0, 4)))
  const [monthIdx, setMonthIdx] = useState(() => Number(initialDate.slice(5, 7)) - 1)
  const [days, setDays] = useState<Record<string, MoneyDayDot>>({})
  const [tally, setTally] = useState<MoneyTally | null>(initialTally)
  const [lines, setLines] = useState<MoneyLine[]>(initialLines)
  const [gaps, setGaps] = useState<{ under: GapRow[]; over: GapRow[] }>(initialGaps)
  const [failed, setFailed] = useState(false)
  const [slowDown, setSlowDown] = useState(0)
  const [loading, setLoading] = useState(!initialTally)
  const [reloadKey, setReloadKey] = useState(0)
  const [calOpen, setCalOpen] = useState(false)
  const pristine = useRef(true)
  const selectedDot = days[date]?.status ?? null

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
        if (!live || !res.ok) return
        const data = await res.json().catch(() => null)
        if (live && data?.ok && data.days) setDays(data.days)
      } catch {
        // Dots are decoration; the tally below is the truth.
      }
    }
    run()
    return () => {
      live = false
    }
  }, [year, monthIdx])

  useEffect(() => {
    let live = true
    // First paint already carries today's tally from the server —
    // don't refetch it on mount, only on movement or retry.
    if (pristine.current && date === initialDate && reloadKey === 0 && initialTally) {
      pristine.current = false
      setLoading(false)
      return () => {
        live = false
      }
    }
    pristine.current = false
    const run = async () => {
      setLoading(true)
      setFailed(false)
      setSlowDown(0)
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
        setLines(Array.isArray(data.lines) ? data.lines : [])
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

  const pickMonth = (y: number, m: number) => {
    setYear(y)
    setMonthIdx(m)
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-extrabold uppercase tracking-[0.18em] text-red-300">{copy.heading}</p>
          <h1 className="mt-1 text-3xl font-black tracking-tight text-white sm:text-4xl">{copy.heading}</h1>
        </div>
        <p className="text-[12px] font-bold text-white/40 tabular-nums">{date}</p>
      </div>

      <div className="mt-5 overflow-hidden rounded-3xl bg-gradient-to-b from-white/[0.04] to-white/[0.01] ring-1 ring-white/10">
        <button
          suppressHydrationWarning
          type="button"
          onClick={() => setCalOpen((o) => !o)}
          aria-expanded={calOpen}
          className="flex min-h-[60px] w-full items-center gap-3 px-5 text-left transition-all hover:bg-white/[0.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red active:bg-white/[0.05]"
        >
          <span
            aria-hidden
            className={`text-xl font-black leading-none text-red-300 transition-transform duration-200 ${calOpen ? 'rotate-90' : ''}`}
          >
            ›
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[10px] font-extrabold uppercase tracking-[0.2em] text-white/40">{copy.calendarLabel}</span>
            <span className="mt-0.5 block truncate text-[16px] font-black text-white tabular-nums">{date}</span>
          </span>
          {selectedDot === 'matched' && <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.9)]" />}
          {selectedDot === 'owed' && <span aria-hidden className="h-2.5 w-2.5 rounded-full bg-amber-300 shadow-[0_0_10px_rgba(252,211,77,0.9)]" />}
          {selectedDot === 'gap' && <span aria-hidden className="h-2.5 w-2.5 animate-pulse rounded-full bg-red shadow-[0_0_10px_rgba(220,38,38,0.9)]" />}
          <span className={`rounded-full px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-wide ring-1 transition-all ${calOpen ? 'bg-red/15 text-white ring-red/50' : 'bg-white/[0.04] text-white/60 ring-white/10'}`}>
            {calOpen ? '–' : '+'}
          </span>
        </button>
        {calOpen && (
          <div className="border-t border-white/10 p-4">
            <MoneyCalendar
              year={year}
              monthIdx={monthIdx}
              days={days}
              selected={date}
              todayIso={today}
              onPick={(iso) => {
                setDate(iso)
              }}
              onMonth={pickMonth}
              copy={{
                prevMonthLabel: copy.prevMonthLabel,
                nextMonthLabel: copy.nextMonthLabel,
                prevYearLabel: copy.prevYearLabel,
                nextYearLabel: copy.nextYearLabel,
                yearLabel: copy.yearLabel,
                todayLabel: copy.todayLabel,
                calendarLabel: copy.calendarLabel,
              }}
            />
            <div className="mt-2.5 flex flex-wrap gap-2">
              {(
                [
                  { dot: 'bg-emerald-400', label: copy.legendMatchedLabel },
                  { dot: 'bg-amber-300', label: copy.legendOwedLabel },
                  { dot: 'bg-red', label: copy.legendGapLabel },
                ] as const
              ).map((l) => (
                <span
                  key={l.label}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.03] px-2.5 py-1.5 text-[11px] font-extrabold text-white/60 ring-1 ring-white/10"
                >
                  <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${l.dot}`} />
                  {l.label}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Remount on a calendar pick so the report's day/month/year always
          start on the newly selected date. */}
      <MoneyCsvExport key={date} currentDate={date} copy={copy} />

      <div className="mt-5 min-w-0">
        {loading ? (
            <div className="overflow-hidden rounded-3xl bg-white/[0.02] ring-1 ring-white/10" aria-label={copy.loadingLabel}>
              <div className="animate-pulse px-5 py-4">
                <div className="h-7 w-2/3 rounded-lg bg-white/[0.07]" />
                <div className="mt-2 h-4 w-1/3 rounded-lg bg-white/[0.05]" />
              </div>
              <div className="grid gap-2 px-5 pb-2 sm:grid-cols-4">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-16 animate-pulse rounded-2xl bg-white/[0.04]" />
                ))}
              </div>
              <div className="space-y-2 px-5 py-4">
                {[0, 1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-12 animate-pulse rounded-xl bg-white/[0.03]" />
                ))}
              </div>
            </div>
          ) : failed || !tally ? (
            <div className="rounded-3xl bg-red/[0.07] px-4 py-10 text-center ring-1 ring-red/40">
              <p role="alert" className="text-[15px] font-bold text-red-200">
                {slowDown > 0 ? copy.slowDownLabel : copy.failedLabel}
              </p>
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => setReloadKey((k) => k + 1)}
                disabled={slowDown > 0}
                aria-disabled={slowDown > 0}
                className="mt-4 inline-flex min-h-[52px] items-center rounded-2xl bg-red px-8 text-[15px] font-extrabold text-white transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
              >
                {slowDown > 0 ? `${copy.retryLabel} · ${slowDown}s` : copy.retryLabel}
              </button>
            </div>
          ) : (
            <MoneyDay date={date} tally={tally} lines={lines} gaps={gaps} isFuture={date > today} copy={copy} />
          )}
      </div>

      <div className="mt-6 overflow-hidden rounded-3xl bg-white/[0.02] ring-1 ring-white/10">
        <div className="border-b border-white/10 px-5 py-4">
          <p className="text-[12px] font-extrabold uppercase tracking-[0.16em] text-white/50">{copy.shownTitle}</p>
          <p className="mt-2 max-w-3xl text-[14px] font-semibold leading-relaxed text-white/60">{copy.body}</p>
        </div>
        <ul className="grid gap-px bg-white/[0.06] sm:grid-cols-2 lg:grid-cols-5">
          {[copy.shownInLabel, copy.shownOutLabel, copy.shownExpectedLabel, copy.shownOwedLabel, copy.shownRefundsOwedLabel].map(
            (line) => (
              <li key={line} className="flex gap-2.5 bg-[#0a1428] px-5 py-3.5 text-[13px] font-semibold leading-snug text-white/65">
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
