'use client'

/*
 * Money island: the explainer (what this page is + what each section
 * shows), the month calendar with status dots, the legend, and the
 * picked day's tally. Month moves and day picks repaint in place with
 * no reload; copy arrives from the server page.
 */

import { useEffect, useRef, useState } from 'react'
import { authedFetch } from '@/components/lib/authed-fetch'
import { MoneyCalendar, type MoneyDayDot } from '@/components/super-admin/money-calendar'
import { MoneyDay, type MoneyDayCopy, type MoneyLine, type MoneyTally } from '@/components/super-admin/money-day'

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
  prevMonthLabel: string
  nextMonthLabel: string
  todayLabel: string
  legendMatchedLabel: string
  legendOwedLabel: string
  legendGapLabel: string
  loadingLabel: string
  failedLabel: string
  retryLabel: string
}

function todayLocal() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function MoneyBrowser({
  initialDate,
  initialTally,
  initialLines,
  copy,
}: {
  initialDate: string
  initialTally: MoneyTally | null
  initialLines: MoneyLine[]
  copy: MoneyBrowserCopy
}) {
  const today = todayLocal()
  const [date, setDate] = useState(initialDate)
  const [year, setYear] = useState(() => Number(initialDate.slice(0, 4)))
  const [monthIdx, setMonthIdx] = useState(() => Number(initialDate.slice(5, 7)) - 1)
  const [days, setDays] = useState<Record<string, MoneyDayDot>>({})
  const [tally, setTally] = useState<MoneyTally | null>(initialTally)
  const [lines, setLines] = useState<MoneyLine[]>(initialLines)
  const [failed, setFailed] = useState(false)
  const [loading, setLoading] = useState(!initialTally)
  const [reloadKey, setReloadKey] = useState(0)
  const pristine = useRef(true)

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
      try {
        const res = await authedFetch(`/api/super-admin/reconciliation?date=${date}`, { session: true })
        if (!live || !res.ok) throw new Error('bad')
        const data = await res.json().catch(() => null)
        if (!live) return
        if (!data?.ok || !data.tally) throw new Error('bad')
        setTally(data.tally)
        setLines(Array.isArray(data.lines) ? data.lines : [])
      } catch {
        if (!live) return
        setFailed(true)
        setTally(null)
        setLines([])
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
      <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-red-300">{copy.heading}</p>
      <h1 className="mt-1 text-3xl font-black tracking-tight text-white">{copy.heading}</h1>
      <p className="mt-2 max-w-2xl text-[14px] font-semibold leading-relaxed text-white/60">{copy.body}</p>

      <div className="mt-4 grid items-start gap-4 md:grid-cols-5">
        <div className="md:col-span-2">
          <MoneyCalendar
            year={year}
            monthIdx={monthIdx}
            days={days}
            selected={date}
            todayIso={today}
            onPick={setDate}
            onMonth={pickMonth}
            copy={{
              prevMonthLabel: copy.prevMonthLabel,
              nextMonthLabel: copy.nextMonthLabel,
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

        <div className="md:col-span-3">
          {loading ? (
            <p className="rounded-2xl bg-white/[0.02] px-4 py-10 text-center text-sm font-bold text-white/50 ring-1 ring-white/10">
              {copy.loadingLabel}
            </p>
          ) : failed || !tally ? (
            <div className="rounded-2xl bg-red/[0.07] px-4 py-8 text-center ring-1 ring-red/40">
              <p role="alert" className="text-sm font-bold text-red-200">
                {copy.failedLabel}
              </p>
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => setReloadKey((k) => k + 1)}
                className="mt-3 inline-flex min-h-[44px] items-center rounded-full bg-red px-6 text-[14px] font-extrabold text-white transition-all hover:brightness-110 active:scale-[0.99]"
              >
                {copy.retryLabel}
              </button>
            </div>
          ) : (
            <MoneyDay date={date} tally={tally} lines={lines} isFuture={date > today} copy={copy} />
          )}
        </div>
      </div>

      <div className="mt-4 rounded-2xl bg-white/[0.02] px-4 py-3.5 ring-1 ring-white/10">
        <p className="text-[12px] font-extrabold uppercase tracking-[0.14em] text-white/50">{copy.shownTitle}</p>
        <ul className="mt-2 space-y-1.5 text-[13px] font-semibold leading-snug text-white/65">
          {[copy.shownInLabel, copy.shownOutLabel, copy.shownExpectedLabel, copy.shownOwedLabel, copy.shownRefundsOwedLabel].map(
            (line) => (
              <li key={line} className="flex gap-2.5">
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
