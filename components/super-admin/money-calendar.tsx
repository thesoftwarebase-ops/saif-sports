'use client'

import { useState } from 'react'

/*
 * Money calendar: one month grid for picking the tally day. Each date
 * with business wears a status dot — emerald tallied, amber refunds
 * still to hand over, red does-not-tally. Mon-first, weekend tint,
 * today ring, 44px targets throughout. The title opens a year/month
 * jump view: arrows step the year there, twelve months jump straight
 * to any month — no new requests, the browser's dots cache covers it.
 */

export interface MoneyDayDot {
  gap: number
  refundsOwed: number
  refundsOwedCount: number
  status: 'matched' | 'owed' | 'gap' | null
}

function monthDays(year: number, monthIdx: number) {
  const first = new Date(year, monthIdx, 1)
  const lead = (first.getDay() + 6) % 7
  const count = new Date(year, monthIdx + 1, 0).getDate()
  const cells: Array<{ day: number; iso: string; weekend: boolean } | null> = []
  for (let i = 0; i < lead; i++) cells.push(null)
  for (let d = 1; d <= count; d++) {
    const wd = new Date(year, monthIdx, d).getDay()
    cells.push({
      day: d,
      iso: `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      weekend: wd === 0 || wd === 6,
    })
  }
  return cells
}

export function MoneyCalendar({
  year,
  monthIdx,
  days,
  selected,
  todayIso,
  onPick,
  onMonth,
  copy,
}: {
  year: number
  monthIdx: number
  days: Record<string, MoneyDayDot>
  selected: string
  todayIso: string
  onPick: (iso: string) => void
  onMonth: (year: number, monthIdx: number) => void
  copy: {
    prevMonthLabel: string
    nextMonthLabel: string
    prevYearLabel: string
    nextYearLabel: string
    yearLabel: string
    todayLabel: string
    calendarLabel: string
  }
}) {
  const [view, setView] = useState<'days' | 'months' | 'years'>('days')
  const title = new Date(year, monthIdx, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
  const cells = monthDays(year, monthIdx)
  const monthShort = (i: number) => new Date(2000, i, 1).toLocaleDateString('en-GB', { month: 'short' })
  const monthLong = (i: number) => new Date(2000, i, 1).toLocaleDateString('en-GB', { month: 'long' })
  const selectedMonth = selected.slice(0, 7)
  const decadeStart = year - (((year % 10) + 10) % 10)
  const pickToday = () => {
    const t = new Date()
    onMonth(t.getFullYear(), t.getMonth())
    onPick(todayIso)
    setView('days')
  }
  const go = (delta: number) => {
    if (view === 'years') {
      // Decade pages: reaching a distant tally takes a few flights, not
      // dozens of one-year arrow taps.
      onMonth(year + delta * 10, monthIdx)
      return
    }
    if (view === 'months') {
      onMonth(year + delta, monthIdx)
      return
    }
    const t = new Date(year, monthIdx + delta, 1)
    onMonth(t.getFullYear(), t.getMonth())
  }
  const goLabel = (delta: number) => {
    if (view === 'years' || view === 'months') return delta < 0 ? copy.prevYearLabel : copy.nextYearLabel
    return delta < 0 ? copy.prevMonthLabel : copy.nextMonthLabel
  }
  return (
    <div className="overflow-hidden rounded-3xl bg-white/[0.02] ring-1 ring-white/10">
      <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
        <button
          suppressHydrationWarning
          type="button"
          onClick={() => go(-1)}
          aria-label={goLabel(-1)}
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-white/65 ring-1 ring-white/10 transition-all hover:bg-white/[0.05] hover:text-white active:scale-[0.97]"
        >
          <span aria-hidden className="text-lg font-black leading-none">{view === 'years' ? '«' : '‹'}</span>
        </button>
        <button
          suppressHydrationWarning
          type="button"
          onClick={() => setView((v) => (v === 'days' ? 'months' : v === 'months' ? 'years' : 'months'))}
          aria-expanded={view !== 'days'}
          aria-label={view === 'days' ? title : String(year)}
          className="flex min-h-[44px] items-center gap-2 rounded-2xl px-4 text-[15px] font-extrabold text-white tabular-nums transition-all hover:bg-white/[0.05] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
        >
          {view === 'days' ? title : year}
          <span aria-hidden className={`text-[11px] font-black text-white/40 transition-transform duration-200 ${view !== 'days' ? 'rotate-180' : ''}`}>
            ▾
          </span>
        </button>
        <button
          suppressHydrationWarning
          type="button"
          onClick={() => go(1)}
          aria-label={goLabel(1)}
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-white/65 ring-1 ring-white/10 transition-all hover:bg-white/[0.05] hover:text-white active:scale-[0.97]"
        >
          <span aria-hidden className="text-lg font-black leading-none">{view === 'years' ? '»' : '›'}</span>
        </button>
      </div>
      {view === 'years' ? (
        <div className="p-3">
          <p className="mb-2 flex items-center justify-between gap-2 text-[10px] font-extrabold uppercase tracking-[0.18em] text-white/35">
            <span>{copy.yearLabel}</span>
            <span className="tabular-nums tracking-normal text-white/25">
              {decadeStart}–{decadeStart + 9}
            </span>
          </p>
          <div className="grid grid-cols-5 gap-1.5" role="listbox" aria-label={copy.yearLabel}>
            {Array.from({ length: 10 }, (_, i) => decadeStart + i).map((y) => {
              const on = y === year
              const current = y === new Date().getFullYear()
              return (
                <button
                  suppressHydrationWarning
                  key={y}
                  type="button"
                  role="option"
                  aria-selected={on}
                  onClick={() => {
                    onMonth(y, monthIdx)
                    setView('months')
                  }}
                  className={`flex min-h-[48px] items-center justify-center rounded-xl text-[14px] font-extrabold tabular-nums transition-all active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red ${
                    on
                      ? 'bg-gradient-to-b from-red to-[#a31212] text-white shadow-[0_8px_24px_rgba(220,38,38,0.45)]'
                      : 'bg-white/[0.03] text-white/70 ring-1 ring-white/10 hover:bg-white/[0.06] hover:text-white'
                  } ${current && !on ? 'ring-1 ring-red/50 text-red-200' : ''}`}
                >
                  {y}
                </button>
              )
            })}
          </div>
          <button
            suppressHydrationWarning
            type="button"
            onClick={pickToday}
            className="mt-2 flex min-h-[44px] w-full items-center justify-center rounded-2xl text-[12px] font-extrabold text-white/60 ring-1 ring-white/10 transition-all hover:bg-white/[0.05] hover:text-white active:scale-[0.99]"
          >
            {copy.todayLabel}
          </button>
        </div>
      ) : view === 'months' ? (
        <div className="p-3">
          <div className="grid grid-cols-3 gap-1.5" role="group" aria-label={copy.calendarLabel}>
            {Array.from({ length: 12 }, (_, i) => i).map((i) => {
              const on = selectedMonth === `${year}-${String(i + 1).padStart(2, '0')}`
              return (
                <button
                  suppressHydrationWarning
                  key={i}
                  type="button"
                  onClick={() => {
                    onMonth(year, i)
                    setView('days')
                  }}
                  aria-label={`${monthLong(i)} ${year}`}
                  aria-current={on ? 'date' : undefined}
                  className={`flex min-h-[52px] items-center justify-center rounded-2xl text-[14px] font-extrabold tabular-nums transition-all active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red ${
                    on
                      ? 'bg-gradient-to-b from-red to-[#a31212] text-white shadow-[0_8px_24px_rgba(220,38,38,0.45)]'
                      : 'bg-white/[0.03] text-white/70 ring-1 ring-white/10 hover:bg-white/[0.06] hover:text-white'
                  }`}
                >
                  {monthShort(i)}
                </button>
              )
            })}
          </div>
          <button
            suppressHydrationWarning
            type="button"
            onClick={pickToday}
            className="mt-2 flex min-h-[44px] w-full items-center justify-center rounded-2xl text-[12px] font-extrabold text-white/60 ring-1 ring-white/10 transition-all hover:bg-white/[0.05] hover:text-white active:scale-[0.99]"
          >
            {copy.todayLabel}
          </button>
        </div>
      ) : (
      <div className="p-3">
        <div className="grid grid-cols-7 gap-1" role="grid" aria-label={copy.calendarLabel}>
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((w, i) => (
            <p key={`${w}-${i}`} className="py-1 text-center text-[10px] font-extrabold uppercase tracking-[0.14em] text-white/35">
              {w}
            </p>
          ))}
          {cells.map((c, i) =>
            c === null ? (
              <span key={`x-${i}`} aria-hidden />
            ) : (
              <button
                suppressHydrationWarning
                key={c.iso}
                type="button"
                onClick={() => onPick(c.iso)}
                aria-label={c.iso}
                aria-current={c.iso === selected ? 'date' : undefined}
                className={`flex min-h-[72px] min-w-[44px] flex-col items-center justify-center gap-1 rounded-2xl text-base font-extrabold tabular-nums transition-all active:scale-[0.95] sm:min-h-[88px] ${
                  c.iso === selected
                    ? 'bg-red text-white shadow-[0_6px_20px_rgba(220,38,38,0.4)]'
                    : c.iso === todayIso
                      ? 'text-white ring-1 ring-red/60'
                      : c.weekend
                        ? 'bg-white/[0.03] text-white/70 ring-1 ring-white/[0.06] hover:bg-white/[0.06] hover:text-white'
                        : 'text-white/60 ring-1 ring-white/[0.07] hover:bg-white/[0.04] hover:text-white'
                }`}
              >
                {c.day}
                <span aria-hidden className="flex h-1.5 items-center gap-1">
                  {days[c.iso]?.status === 'matched' && (
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]" />
                  )}
                  {days[c.iso]?.status === 'owed' && (
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-300 shadow-[0_0_6px_rgba(252,211,77,0.9)]" />
                  )}
                  {days[c.iso]?.status === 'gap' && (
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-red shadow-[0_0_6px_rgba(220,38,38,0.9)]" />
                  )}
                </span>
              </button>
            ),
          )}
        </div>
        <button
          suppressHydrationWarning
          type="button"
          onClick={pickToday}
          className="mt-2 flex min-h-[44px] w-full items-center justify-center rounded-2xl text-[12px] font-extrabold text-white/60 ring-1 ring-white/10 transition-all hover:bg-white/[0.05] hover:text-white active:scale-[0.99]"
        >
          {copy.todayLabel}
        </button>
      </div>
      )}
    </div>
  )
}
