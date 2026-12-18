'use client'

/*
 * Money period navigator: the month and year controls above the month
 * board. Prev/next month arrows stay one tap away, while the Month and
 * Year buttons open proper pickers — all twelve months at once, and a
 * twelve-year window that pages earlier/later — so reaching a distant
 * month never means tapping arrows dozens of times. Everything carries
 * visible focus, 48px targets, and a tick or dot beyond colour alone.
 */

import { useEffect, useRef, useState, type FocusEvent } from 'react'
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'

export interface MoneyPeriodPickerCopy {
  monthPickerLabel: string
  monthPickerHeading: string
  yearLabel: string
  yearPickerHeading: string
  prevMonthLabel: string
  nextMonthLabel: string
  todayLabel: string
  earlierYearsLabel: string
  laterYearsLabel: string
  calendarNavLabel: string
}

export const PICKER_YEAR_WINDOW = 12
const YEARS_BEFORE_SELECTED = 5

const MONTH_NAMES = Array.from({ length: 12 }, (_, i) =>
  new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2024, i, 1))),
)

/** First year of the twelve-year window centred on the selected year. */
export function pickerYearWindowStart(year: number) {
  return year - YEARS_BEFORE_SELECTED
}

const MONTH_PANEL_ID = 'money-month-picker-panel'
const YEAR_PANEL_ID = 'money-year-picker-panel'

const arrowButtonClass =
  'inline-flex min-h-[48px] min-w-[48px] shrink-0 items-center justify-center rounded-2xl border border-white/10 bg-black/20 text-white/65 transition-all hover:border-white/20 hover:bg-white/[0.08] hover:text-white active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red'

const triggerBaseClass =
  'inline-flex min-h-[48px] min-w-0 items-center justify-between gap-2 rounded-2xl border px-3 py-1.5 text-left transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red'

function triggerTone(isOpen: boolean) {
  return isOpen
    ? 'border-red/60 bg-red/[0.08] ring-1 ring-red/25'
    : 'border-white/10 bg-black/20 hover:border-white/20 hover:bg-white/[0.06]'
}

const panelClass =
  'absolute left-1/2 top-[calc(100%+0.5rem)] z-40 w-[min(calc(100vw-2.5rem),22rem)] -translate-x-1/2 rounded-3xl border border-white/10 bg-card p-3 shadow-[0_24px_70px_-20px_rgba(0,0,0,0.85)] sm:left-auto sm:right-0 sm:translate-x-0 sm:p-3.5'

const panelArrowClass =
  'inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/[0.04] text-white/65 ring-1 ring-white/10 transition-all hover:bg-white/[0.08] hover:text-white active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red'

const optionBaseClass =
  'flex min-h-[48px] items-center justify-center gap-1 rounded-xl px-1.5 text-[clamp(11px,3.3vw,13px)] tabular-nums transition-all active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red sm:gap-1.5 sm:px-2 sm:text-[13px]'

function optionTone(selected: boolean, current: boolean) {
  if (selected) {
    return 'bg-red font-black text-white shadow-[0_8px_24px_-8px_rgba(220,38,38,0.8)]'
  }
  if (current) {
    return 'bg-red/[0.1] font-extrabold text-white ring-1 ring-red/45 hover:bg-red/[0.16]'
  }
  return 'bg-white/[0.03] font-extrabold text-white/70 ring-1 ring-white/10 hover:bg-white/[0.07] hover:text-white'
}

export function MonthPickerPanel({
  year,
  monthIdx,
  todayYear,
  todayMonth,
  copy,
  onPickMonth,
}: {
  year: number
  monthIdx: number
  todayYear: number
  todayMonth: number
  copy: Pick<MoneyPeriodPickerCopy, 'monthPickerHeading' | 'todayLabel'>
  onPickMonth: (monthIdx: number) => void
}) {
  return (
    <div id={MONTH_PANEL_ID} role="dialog" aria-label={`${copy.monthPickerHeading} ${year}`} className={panelClass}>
      <div className="mb-2.5 flex items-baseline justify-between gap-2 px-1">
        <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-red-300/85">
          {copy.monthPickerHeading}
        </p>
        <span className="text-[12px] font-black text-white/55 tabular-nums">{year}</span>
      </div>
      <div role="group" aria-label={`${copy.monthPickerHeading} ${year}`} className="grid grid-cols-3 gap-1.5">
        {MONTH_NAMES.map((name, i) => {
          const selected = i === monthIdx
          const current = year === todayYear && i === todayMonth
          return (
            <button
              key={name}
              suppressHydrationWarning
              type="button"
              autoFocus={selected}
              aria-label={`${name} ${year}`}
              aria-pressed={selected}
              aria-current={current ? 'date' : undefined}
              title={current ? copy.todayLabel : undefined}
              onClick={() => onPickMonth(i)}
              className={`${optionBaseClass} ${optionTone(selected, current)}`}
            >
              <span className="truncate">{name}</span>
              {selected ? (
                <Check aria-hidden className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" strokeWidth={3} />
              ) : current ? (
                <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-red" />
              ) : null}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function YearPickerPanel({
  year,
  todayYear,
  yearStart,
  copy,
  onPickYear,
  onStepYears,
}: {
  year: number
  todayYear: number
  yearStart: number
  copy: Pick<MoneyPeriodPickerCopy, 'yearPickerHeading' | 'earlierYearsLabel' | 'laterYearsLabel' | 'todayLabel'>
  onPickYear: (year: number) => void
  onStepYears: (delta: number) => void
}) {
  const years = Array.from({ length: PICKER_YEAR_WINDOW }, (_, i) => yearStart + i)
  const last = yearStart + PICKER_YEAR_WINDOW - 1
  return (
    <div id={YEAR_PANEL_ID} role="dialog" aria-label={copy.yearPickerHeading} className={panelClass}>
      <div className="flex items-center justify-between gap-2">
        <button
          suppressHydrationWarning
          type="button"
          onClick={() => onStepYears(-PICKER_YEAR_WINDOW)}
          aria-label={copy.earlierYearsLabel}
          title={copy.earlierYearsLabel}
          className={panelArrowClass}
        >
          <ChevronLeft aria-hidden className="h-[18px] w-[18px]" strokeWidth={2.5} />
        </button>
        <div className="min-w-0 text-center">
          <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-red-300/85">
            {copy.yearPickerHeading}
          </p>
          <p aria-live="polite" className="mt-0.5 text-[15px] font-black text-white tabular-nums">
            {`${yearStart}\u2013${last}`}
          </p>
        </div>
        <button
          suppressHydrationWarning
          type="button"
          onClick={() => onStepYears(PICKER_YEAR_WINDOW)}
          aria-label={copy.laterYearsLabel}
          title={copy.laterYearsLabel}
          className={panelArrowClass}
        >
          <ChevronRight aria-hidden className="h-[18px] w-[18px]" strokeWidth={2.5} />
        </button>
      </div>
      <div
        role="group"
        aria-label={`${copy.yearPickerHeading} ${yearStart}\u2013${last}`}
        className="mt-2.5 grid grid-cols-4 gap-1.5"
      >
        {years.map((y) => {
          const selected = y === year
          const current = y === todayYear
          return (
            <button
              key={y}
              suppressHydrationWarning
              type="button"
              autoFocus={selected}
              aria-pressed={selected}
              aria-current={current ? 'date' : undefined}
              title={current ? copy.todayLabel : undefined}
              onClick={() => onPickYear(y)}
              className={`${optionBaseClass} ${optionTone(selected, current)}`}
            >
              <span>{y}</span>
              {selected ? (
                <Check aria-hidden className="h-3 w-3 shrink-0 sm:h-3.5 sm:w-3.5" strokeWidth={3} />
              ) : current ? (
                <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-red" />
              ) : null}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function MoneyPeriodPicker({
  year,
  monthIdx,
  today,
  onMonth,
  onToday,
  copy,
}: {
  year: number
  monthIdx: number
  today: string
  onMonth: (year: number, monthIdx: number) => void
  onToday: () => void
  copy: MoneyPeriodPickerCopy
}) {
  const [open, setOpen] = useState<'month' | 'year' | null>(null)
  const [yearStart, setYearStart] = useState(() => pickerYearWindowStart(year))
  const rootRef = useRef<HTMLDivElement>(null)
  const monthTriggerRef = useRef<HTMLButtonElement>(null)
  const yearTriggerRef = useRef<HTMLButtonElement>(null)
  const monthName = MONTH_NAMES[monthIdx] ?? ''
  const todayYear = Number(today.slice(0, 4))
  const todayMonth = Number(today.slice(5, 7)) - 1

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(null)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      const trigger = open === 'month' ? monthTriggerRef.current : yearTriggerRef.current
      trigger?.focus()
      setOpen(null)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const toggleMonth = () => setOpen((current) => (current === 'month' ? null : 'month'))

  const toggleYear = () => {
    if (open === 'year') {
      setOpen(null)
      return
    }
    setYearStart(pickerYearWindowStart(year))
    setOpen('year')
  }

  const stepMonth = (delta: number) => {
    setOpen(null)
    onMonth(year, monthIdx + delta)
  }

  const pickMonth = (month: number) => {
    setOpen(null)
    onMonth(year, month)
    monthTriggerRef.current?.focus()
  }

  const pickYear = (selected: number) => {
    setOpen(null)
    onMonth(selected, monthIdx)
    yearTriggerRef.current?.focus()
  }

  const pickToday = () => {
    setOpen(null)
    onToday()
  }

  const shiftYears = (delta: number) => setYearStart((start) => start + delta)

  const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
    if (!open) return
    const next = event.relatedTarget as Node | null
    // A null relatedTarget means the browser dropped focus without moving
    // to another control (Safari taps, clicking a panel heading). The
    // outside pointerdown listener covers those clicks; only close when
    // focus actually lands somewhere outside the picker.
    if (next && !rootRef.current?.contains(next)) setOpen(null)
  }

  return (
    <div
      ref={rootRef}
      role="group"
      aria-label={copy.calendarNavLabel}
      onBlur={handleBlur}
      className="relative flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-stretch sm:justify-end"
    >
      <div className="flex items-stretch gap-2">
        <button
          suppressHydrationWarning
          type="button"
          onClick={() => stepMonth(-1)}
          aria-label={copy.prevMonthLabel}
          title={copy.prevMonthLabel}
          className={arrowButtonClass}
        >
          <ChevronLeft aria-hidden className="h-5 w-5" strokeWidth={2.5} />
        </button>

        <button
          ref={monthTriggerRef}
          suppressHydrationWarning
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open === 'month'}
          aria-controls={open === 'month' ? MONTH_PANEL_ID : undefined}
          aria-label={`${copy.monthPickerLabel}: ${monthName} ${year}`}
          onClick={toggleMonth}
          className={`${triggerBaseClass} ${triggerTone(open === 'month')} min-w-0 flex-1 sm:flex-none sm:min-w-[9.25rem]`}
        >
          <span className="min-w-0">
            <span className="block text-[9px] font-extrabold uppercase tracking-[0.18em] text-white/40">
              {copy.monthPickerLabel}
            </span>
            <span className="mt-0.5 block truncate text-[14px] font-black leading-tight text-white">
              {monthName}
            </span>
          </span>
          <ChevronDown
            aria-hidden
            className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
              open === 'month' ? 'rotate-180 text-white' : 'text-white/45'
            }`}
          />
        </button>

        <button
          suppressHydrationWarning
          type="button"
          onClick={() => stepMonth(1)}
          aria-label={copy.nextMonthLabel}
          title={copy.nextMonthLabel}
          className={arrowButtonClass}
        >
          <ChevronRight aria-hidden className="h-5 w-5" strokeWidth={2.5} />
        </button>
      </div>

      <div className="flex items-stretch gap-2">
        <button
          ref={yearTriggerRef}
          suppressHydrationWarning
          type="button"
          aria-haspopup="dialog"
          aria-expanded={open === 'year'}
          aria-controls={open === 'year' ? YEAR_PANEL_ID : undefined}
          aria-label={`${copy.yearLabel}: ${year}`}
          onClick={toggleYear}
          className={`${triggerBaseClass} ${triggerTone(open === 'year')} min-w-0 flex-1 px-3 sm:flex-none sm:min-w-[6.25rem] sm:px-3.5`}
        >
          <span className="min-w-0">
            <span className="block text-[9px] font-extrabold uppercase tracking-[0.18em] text-white/40">
              {copy.yearLabel}
            </span>
            <span className="mt-0.5 block text-[14px] font-black leading-tight text-white tabular-nums">
              {year}
            </span>
          </span>
          <ChevronDown
            aria-hidden
            className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
              open === 'year' ? 'rotate-180 text-white' : 'text-white/45'
            }`}
          />
        </button>

        <button
          suppressHydrationWarning
          type="button"
          onClick={pickToday}
          className="inline-flex min-h-[48px] min-w-0 flex-1 items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/[0.04] px-4 text-[12px] font-extrabold text-white/75 transition-all hover:border-white/20 hover:bg-white/[0.08] hover:text-white active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red sm:flex-none"
        >
          <CalendarDays aria-hidden className="h-4 w-4 shrink-0" />
          {copy.todayLabel}
        </button>
      </div>

      {open === 'month' && (
        <MonthPickerPanel
          year={year}
          monthIdx={monthIdx}
          todayYear={todayYear}
          todayMonth={todayMonth}
          copy={copy}
          onPickMonth={pickMonth}
        />
      )}
      {open === 'year' && (
        <YearPickerPanel
          year={year}
          todayYear={todayYear}
          yearStart={yearStart}
          copy={copy}
          onPickYear={pickYear}
          onStepYears={shiftYears}
        />
      )}
    </div>
  )
}
