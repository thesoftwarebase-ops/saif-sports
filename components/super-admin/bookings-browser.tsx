'use client'

/*
 * Staff bookings browser: the whole room is one client island. Month
 * moves, day picks, tabs, and pages fetch JSON and repaint in place —
 * no full reloads, ever. The URL still tracks state (history swap, no
 * server round trip) so any view stays shareable. First paint arrives
 * server-rendered from the page; every movement after is local.
 */

import Link from 'next/link'
import { DayCancelControls } from '@/components/super-admin/day-cancel-controls'
import { Search, X } from 'lucide-react'
import { useCallback, useRef, useState } from 'react'
import { authedFetch } from '@/components/lib/authed-fetch'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export interface BrowserBooking {
  id: string
  userPhone: string
  customerName: string
  playerName: string
  avatar: string | null
  sportSlug: string
  sportName: string
  courtId: string
  courtName: string
  date: string
  slotStart: string
  slotEnd: string
  status: string
  amountPaise: number
  paidPaise: number
  chargesPaise: number
}

export interface BrowserCopy {
  calendarLabel: string
  prevMonthLabel: string
  nextMonthLabel: string
  prevYearLabel: string
  nextYearLabel: string
  pickerLabel: string
  tabActiveLabel: string
  tabCompletedLabel: string
  emptyLabel: string
  pendingLabel: string
  paidLabel: string
  cancelledLabel: string
  refundDoneLabel: string
  dayCancelLabel: string
  dayCancelBody: string
  dayCancelYesLabel: string
  dayCancelNote: string
  dayCancelledTitle: string
  dayCancelDoneTitle: string
  dayRevertLabel: string
  dayRevertBody: string
  dayRevertYesLabel: string
  dayRevertedTitle: string
  dayRevertSkippedLabel: string
  dayElapsedLabel: string
  dayInvalidLabel: string
  dayNothingLabel: string
  dayBusyLabel: string
  dayRetryLabel: string
  dayNoLabel: string
  prevPageLabel: string
  nextPageLabel: string
  loadingLabel: string
  searchLabel: string
  searchPlaceholder: string
  clearLabel: string
  collapseLabel: string
  expandLabel: string
  yearLabel: string
  chargesTitle: string
  paidRowLabel: string
}

function isoDay(y: number, m: number, d: number) {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

function monthTitle(year: number, month: number) {
  return new Date(year, month, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })
}

function fmtDayLong(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(y!, m! - 1, d!)
  return `${dt.toLocaleDateString('en-GB', { weekday: 'short' })} ${dt.getDate()} ${dt.toLocaleDateString('en-GB', { month: 'short' })} ${dt.getFullYear()}`
}

function fmtRange(start: string, end: string) {
  const t = (x: string) => {
    const [h, m] = x.split(':').map(Number)
    const ap = h! >= 12 ? 'PM' : 'AM'
    const hh = h! % 12 === 0 ? 12 : h! % 12
    return { text: `${hh}:${String(m).padStart(2, '0')}`, ap }
  }
  const a = t(start)
  const b = t(end)
  if (a.ap === b.ap) return `${a.text} – ${b.text} ${b.ap}`
  return `${a.text} ${a.ap} – ${b.text} ${b.ap}`
}

function initials(name: string) {
  const clean = (name ?? '').trim()
  return clean ? clean.slice(0, 1).toUpperCase() : '?'
}

function dayParts(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(y!, m! - 1, d!)
  return {
    day: String(dt.getDate()),
    mon: dt.toLocaleDateString('en-GB', { month: 'short' }),
  }
}

function todayIso() {
  const n = new Date()
  return isoDay(n.getFullYear(), n.getMonth(), n.getDate())
}

export function BookingsBrowser({
  initial,
  copy,
}: {
  initial: {
    year: number
    month: number
    date: string | null
    tab: 'active' | 'completed'
    query: string
    items: BrowserBooking[]
    total: number
    pages: number
    page: number
    counts: { active: number; completed: number }
    dots: Record<string, { active: number; completed: number }>
    dayCancelled: boolean
    canDayCancel: boolean
  }
  copy: BrowserCopy
}) {
  const [ym, setYm] = useState({ y: initial.year, m: initial.month })
  const [date, setDate] = useState<string | null>(initial.date)
  const [tab, setTab] = useState<'active' | 'completed'>(initial.tab)
  const [query, setQuery] = useState(initial.query)
  const [phone, setPhone] = useState(initial.query.replace(/\D/g, ''))
  const [pageNum, setPageNum] = useState(initial.page)
  const [rows, setRows] = useState<BrowserBooking[]>(initial.items)
  const [total, setTotal] = useState(initial.total)
  const [pages, setPages] = useState(initial.pages)
  const [counts, setCounts] = useState(initial.counts)
  const [dots, setDots] = useState(initial.dots)
  const [dayCancelled, setDayCancelled] = useState(initial.dayCancelled)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [pickerView, setPickerView] = useState<'months' | 'years'>('months')
  const [calOpen, setCalOpen] = useState(!initial.date)
  const [loadingRows, setLoadingRows] = useState(false)
  const [loadingCal, setLoadingCal] = useState(false)
  const [failed, setFailed] = useState(false)
  const reqId = useRef(0)
  const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`

  const syncUrl = useCallback((y: number, m: number, d: string | null, t: string, ph: string) => {
    try {
      const q = new URLSearchParams()
      q.set('month', `${y}-${String(m + 1).padStart(2, '0')}`)
      if (d) q.set('date', d)
      if (t !== 'active') q.set('tab', t)
      if (ph) q.set('phone', ph)
      window.history.replaceState(null, '', `/super-admin/bookings?${q.toString()}`)
    } catch {
      // Shareability is decoration; the view already moved.
    }
  }, [])

  const loadRows = useCallback(
    async (d: string | null, t: 'active' | 'completed', p: number, ph: string) => {
      if (!d && !ph) {
        setRows([])
        setTotal(0)
        setPages(1)
        setCounts({ active: 0, completed: 0 })
        return
      }
      const id = ++reqId.current
      setLoadingRows(true)
      setFailed(false)
      try {
        const q = new URLSearchParams()
        if (d) q.set('date', d)
        q.set('tab', t)
        q.set('page', String(p))
        if (ph) q.set('phone', ph)
        const res = await authedFetch(`/api/super-admin/bookings?${q.toString()}`, { session: true })
        if (reqId.current !== id) return
        if (!res.ok) {
          setFailed(true)
          setLoadingRows(false)
          return
        }
        const data = await res.json()
        setRows(data.items ?? [])
        setTotal(data.total ?? 0)
        setPages(Math.max(1, data.pages ?? 1))
        if (data.counts) setCounts(data.counts)
        if (typeof data.dayCancelled === 'boolean') setDayCancelled(data.dayCancelled)
        setPageNum(p)
        setLoadingRows(false)
      } catch {
        if (reqId.current !== id) return
        setFailed(true)
        setLoadingRows(false)
      }
    },
    [],
  )

  const loadMonth = useCallback(async (y: number, m: number) => {
    const id = ++reqId.current
    setLoadingCal(true)
    try {
      const from = isoDay(y, m, 1)
      const to = isoDay(y, m + 1, 0)
      const res = await authedFetch(`/api/super-admin/booking-counts?from=${from}&to=${to}`, { session: true })
      if (reqId.current !== id) return
      if (res.ok) {
        const data = await res.json()
        setDots(data.dates ?? {})
      }
      setLoadingCal(false)
    } catch {
      if (reqId.current !== id) return
      setLoadingCal(false)
    }
  }, [])

  // First paint is server data; every month move refetches its own
  // dots explicitly (no mount effect — it would refetch what the
  // server just painted and trip the cascading-render lint).

  const moveMonth = (y: number, m: number) => {
    setYm({ y, m })
    setPickerOpen(false)
    syncUrl(y, m, date, tab, phone)
    void loadMonth(y, m)
  }

  const pickDate = (d: string) => {
    setDate(d)
    setPhone('')
    setQuery('')
    setCalOpen(false)
    setPickerOpen(false)
    syncUrl(ym.y, ym.m, d, tab, '')
    void loadRows(d, tab, 1, '')
  }

  const switchTab = (t: 'active' | 'completed') => {
    setTab(t)
    syncUrl(ym.y, ym.m, date, t, phone)
    void loadRows(date, t, 1, phone)
  }

  const goPage = (p: number) => {
    syncUrl(ym.y, ym.m, date, tab, phone)
    void loadRows(date, tab, p, phone)
    try {
      document.getElementById('booking-rows')?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    } catch {
      // Scroll is decoration.
    }
  }

  const dayChanged = (cancelled: boolean) => {
    setDayCancelled(cancelled)
    void loadRows(date, tab, 1, phone)
    void loadMonth(ym.y, ym.m)
  }

  const submitSearch = (e?: { preventDefault?: () => void }) => {    e?.preventDefault?.()
    const digits = query.replace(/\D/g, '')
    setPhone(digits)
    setDate(null)
    syncUrl(ym.y, ym.m, null, tab, digits)
    void loadRows(null, tab, 1, digits)
  }

  const clearSearch = () => {
    setQuery('')
    setPhone('')
    syncUrl(ym.y, ym.m, date, tab, '')
    void loadRows(date, tab, 1, '')
  }

  const leadBlanks = (new Date(ym.y, ym.m, 1).getDay() + 6) % 7
  const daysInMonth = new Date(ym.y, ym.m + 1, 0).getDate()
  const today = todayIso()
  const pageNums = [...new Set([1, pages, pageNum - 1, pageNum, pageNum + 1])]
    .filter((n) => n >= 1 && n <= pages)
    .sort((a, b) => a - b)
  const dimmed = loadingRows || loadingCal

  return (
    <>
      <form
        onSubmit={submitSearch}
        role="search"
        aria-label={copy.searchLabel}
        className={`mt-5 flex items-center gap-2 rounded-full border bg-white/[0.02] py-1.5 pl-4 pr-1.5 transition-all focus-within:border-white/25 ${
          phone ? 'border-red/50' : 'border-white/[0.08]'
        }`}
      >
        <Search aria-hidden className="h-[18px] w-[18px] shrink-0 text-white/40" />
        <label htmlFor="booking-phone-search" className="sr-only">
          {copy.searchLabel}
        </label>
        <input
          id="booking-phone-search"
          suppressHydrationWarning
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={copy.searchPlaceholder}
          inputMode="numeric"
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent text-[14px] font-bold text-white placeholder:text-white/30 focus:outline-none tabular-nums"
        />
        {query || phone ? (
          <button
            suppressHydrationWarning
            type="button"
            onClick={clearSearch}
            aria-label={copy.clearLabel}
            className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-full text-white/50 transition-all hover:bg-white/[0.06] hover:text-white"
          >
            <X aria-hidden className="h-4 w-4" />
          </button>
        ) : null}
        <button
          suppressHydrationWarning
          type="submit"
          className="flex min-h-[40px] shrink-0 items-center rounded-full bg-red px-5 text-[13px] font-extrabold text-white transition-all hover:brightness-110 active:scale-[0.98]"
        >
          {copy.searchLabel}
        </button>
      </form>
      <div className="mt-4 overflow-hidden rounded-[20px] border border-white/[0.08] bg-white/[0.015]">
        <div className="flex items-center justify-center gap-2 px-2 pb-0.5 pt-2.5">
          <div className="flex min-w-0 flex-1 items-center justify-center gap-1">
            <button
              suppressHydrationWarning
              type="button"
              onClick={() => {
              setPickerOpen((v) => !v)
              setPickerView('months')
            }}
              aria-expanded={pickerOpen}
              aria-label={copy.pickerLabel}
              className={`min-w-0 rounded-xl px-3 py-1.5 text-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.98] ${pickerOpen ? 'bg-white/[0.06] ring-1 ring-white/15' : 'hover:bg-white/[0.04]'}`}
            >
              <span className="block text-[10px] font-extrabold uppercase tracking-[0.22em] text-red-300/80">
                {copy.calendarLabel}
              </span>
              <span className="mt-0.5 block truncate text-[17px] font-black tracking-tight text-white">
                {!calOpen && date ? fmtDayLong(date) : monthTitle(ym.y, ym.m)}
              </span>
            </button>
            <button
              suppressHydrationWarning
              type="button"
              onClick={() => {
                setCalOpen((v) => !v)
                setPickerOpen(false)
              }}
              aria-expanded={calOpen}
              aria-label={calOpen ? copy.collapseLabel : copy.expandLabel}
              className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-white/60 ring-1 ring-white/10 transition-all hover:bg-white/[0.06] hover:text-white active:scale-[0.97]"
            >
              <span
                aria-hidden
                className={`inline-block text-lg font-black leading-none transition-transform ${calOpen ? 'rotate-90' : '-rotate-90'}`}
              >
                ‹
              </span>
            </button>
          </div>
        </div>
        {calOpen && (
          <>
            {pickerOpen && (
          <div className="mx-2.5 mb-2 rounded-2xl border border-white/[0.08] bg-black/30 px-2.5 pb-3 pt-2">
            <div className="flex items-center justify-between gap-2">
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => moveMonth(ym.y - 1, ym.m)}
                aria-label={copy.prevYearLabel}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-white/50 transition-all hover:bg-white/[0.05] hover:text-white active:scale-[0.97]"
              >
                <span aria-hidden className="text-base font-black leading-none">«</span>
              </button>
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => setPickerView((v) => (v === 'months' ? 'years' : 'months'))}
                aria-label={copy.yearLabel}
                className="rounded-lg px-3 py-1.5 text-center transition-all hover:bg-white/[0.05] active:scale-[0.98]"
              >
                <span className="block text-[9px] font-extrabold uppercase tracking-[0.2em] text-white/35">
                  {copy.yearLabel}
                </span>
                <span className="block text-[20px] font-black tracking-tight text-white tabular-nums">{ym.y}</span>
              </button>
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => moveMonth(ym.y + 1, ym.m)}
                aria-label={copy.nextYearLabel}
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-white/50 transition-all hover:bg-white/[0.05] hover:text-white active:scale-[0.97]"
              >
                <span aria-hidden className="text-base font-black leading-none">»</span>
              </button>
            </div>
            {pickerView === 'years' ? (
              <div className="mt-2 grid grid-cols-3 gap-1" role="listbox" aria-label={copy.yearLabel}>
                {Array.from({ length: 12 }).map((_, i) => {
                  const y = ym.y - 6 + i
                  const current = y === ym.y
                  const isThisYear = y === new Date().getFullYear()
                  return (
                    <button
                      key={y}
                      suppressHydrationWarning
                      type="button"
                      role="option"
                      aria-selected={current}
                      onClick={() => {
                        moveMonth(y, ym.m)
                        setPickerView('months')
                      }}
                      className={`flex min-h-[46px] items-center justify-center rounded-lg text-[14px] tabular-nums transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.97] ${
                        current
                          ? 'bg-red text-white font-black shadow-[0_6px_20px_rgba(220,38,38,0.4)]'
                          : 'font-bold text-white/55 hover:bg-white/[0.05] hover:text-white'
                      } ${isThisYear && !current ? 'ring-1 ring-red/50 text-red-200' : ''}`}
                    >
                      {y}
                    </button>
                  )
                })}
              </div>
            ) : (
              <div className="mt-2 grid grid-cols-3 gap-1" role="listbox" aria-label={copy.pickerLabel}>
                {Array.from({ length: 12 }).map((_, m) => {
                  const current = m === ym.m
                  const mon = new Date(ym.y, m, 1).toLocaleDateString('en-GB', { month: 'long' })
                  const isThisMonth = ym.y === new Date().getFullYear() && m === new Date().getMonth()
                  return (
                    <button
                      key={m}
                      suppressHydrationWarning
                      type="button"
                      role="option"
                      aria-selected={current}
                      onClick={() => moveMonth(ym.y, m)}
                      className={`flex min-h-[44px] items-center justify-center rounded-lg text-[13px] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.97] ${
                        current
                          ? 'bg-red font-black text-white shadow-[0_6px_20px_rgba(220,38,38,0.4)]'
                          : 'font-semibold text-white/55 hover:bg-white/[0.05] hover:text-white'
                      } ${isThisMonth && !current ? 'ring-1 ring-red/50 text-red-200' : ''}`}
                    >
                      {mon}
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        )}
        <div className="grid grid-cols-7 gap-0.5 px-2.5 pb-1 pt-1.5" aria-hidden>
          {WEEKDAYS.map((w) => (
            <p key={w} className="py-0.5 text-center text-[9px] font-extrabold uppercase tracking-[0.14em] text-white/30">
              {w}
            </p>
          ))}
        </div>
        <div className={`grid grid-cols-7 gap-0.5 px-2.5 pb-3 transition-opacity ${dimmed ? 'opacity-60' : ''}`} role="listbox" aria-label={copy.calendarLabel}>
          {Array.from({ length: leadBlanks }).map((_, i) => (
            <span key={`blank-${i}`} aria-hidden />
          ))}
          {Array.from({ length: daysInMonth }).map((_, i) => {
            const iso = isoDay(ym.y, ym.m, i + 1)
            const c = dots[iso]
            const selected = iso === date
            const isToday = iso === today
            const weekend = (leadBlanks + i) % 7 >= 5
            return (
              <button
                key={iso}
                suppressHydrationWarning
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => pickDate(iso)}
                className={`flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-xl transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.96] ${
                  selected ? '' : 'hover:bg-white/[0.04]'
                }`}
              >
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-full text-[13px] font-extrabold tabular-nums transition-all ${
                    selected
                      ? 'bg-red text-white shadow-[0_4px_16px_rgba(220,38,38,0.5)]'
                      : weekend
                        ? 'text-white/40'
                        : isToday
                          ? 'bg-red/15 text-red-100 ring-1 ring-red/60 shadow-[0_0_12px_rgba(220,38,38,0.35)]'
                          : 'text-white/85'
                  }`}
                >
                  {i + 1}
                </span>
                <span className="flex h-1.5 items-center gap-1" aria-hidden>
                  {c && c.active > 0 && (
                    <span className={`h-1.5 w-1.5 rounded-full ${selected ? 'bg-white' : 'bg-red'}`} />
                  )}
                  {c && c.completed > 0 && (
                    <span className={`h-1.5 w-1.5 rounded-full ${selected ? 'bg-white/70' : 'bg-emerald-400'}`} />
                  )}
                </span>
              </button>
            )
          })}
        </div>
          </>
        )}
      </div>

      {date && !phone && initial.canDayCancel && (
        <DayCancelControls
          date={date}
          dayCancelled={dayCancelled}
          copy={{
            cancelLabel: copy.dayCancelLabel,
            cancelBody: copy.dayCancelBody,
            cancelYesLabel: copy.dayCancelYesLabel,
            cancelledBanner: copy.dayCancelledTitle,
            cancelDoneTitle: copy.dayCancelDoneTitle,
            revertLabel: copy.dayRevertLabel,
            revertBody: copy.dayRevertBody,
            revertYesLabel: copy.dayRevertYesLabel,
            revertedTitle: copy.dayRevertedTitle,
            skippedLabel: copy.dayRevertSkippedLabel,
            noLabel: copy.dayNoLabel,
            note: copy.dayCancelNote,
            elapsedLabel: copy.dayElapsedLabel,
            invalidLabel: copy.dayInvalidLabel,
            nothingLabel: copy.dayNothingLabel,
            busyLabel: copy.dayBusyLabel,
            retryLabel: copy.dayRetryLabel,
          }}
          onChanged={dayChanged}
        />
      )}
      {(date || phone) && (
        <div className="mt-3.5 grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.04]" role="tablist">          {(
            [
              { id: 'active', label: copy.tabActiveLabel, count: counts.active },
              { id: 'completed', label: copy.tabCompletedLabel, count: counts.completed },
            ] as const
          ).map((t) => {
            const on = t.id === tab
            return (
              <button
                key={t.id}
                suppressHydrationWarning
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => switchTab(t.id)}
                className={`flex min-h-[44px] items-center justify-center gap-2 text-[13px] font-extrabold tabular-nums transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-red active:scale-[0.99] ${
                  on ? 'bg-red text-white' : 'bg-[#0a1735] text-white/50 hover:text-white'
                }`}
              >
                {t.label}
                <span
                  className={`rounded-full px-1.5 py-px text-[10px] font-extrabold tabular-nums ${
                    on ? 'bg-black/25 text-white' : 'bg-white/[0.05] text-white/50'
                  }`}
                >
                  {t.count}
                </span>
              </button>
            )
          })}
        </div>
      )}

      {!date && !phone ? (
        <p className="mt-4 rounded-2xl bg-white/[0.03] px-4 py-3.5 text-center text-sm font-bold text-white/60 ring-1 ring-white/10">
          {copy.emptyLabel}
        </p>
      ) : failed ? (
        <p role={failed ? 'alert' : undefined} className="mt-4 rounded-2xl bg-white/[0.03] px-4 py-3.5 text-center text-sm font-bold text-white/60 ring-1 ring-white/10">
          {copy.emptyLabel}
        </p>
      ) : loadingRows && rows.length === 0 ? (
        <p className="mt-4 rounded-2xl bg-white/[0.03] px-4 py-3.5 text-center text-sm font-bold text-white/60 ring-1 ring-white/10">
          {copy.loadingLabel}
        </p>
      ) : rows.length === 0 ? (
        <p className="mt-4 rounded-2xl bg-white/[0.03] px-4 py-3.5 text-center text-sm font-bold text-white/60 ring-1 ring-white/10">
          {copy.emptyLabel}
        </p>
      ) : (
        <>
          <ul id="booking-rows" className={`mt-4 space-y-3 transition-opacity sm:grid sm:grid-cols-2 sm:items-start sm:gap-4 sm:space-y-0 ${loadingRows ? 'opacity-60' : ''}`}>
            {rows.map((b) => (
              <li
                key={b.id}
                className="overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.015] transition-all hover:border-white/20 hover:bg-white/[0.03] active:scale-[0.99]"
              >
                <Link href={`/super-admin/bookings/${b.id}`} className="flex gap-3 px-3.5 py-3">
                  <div
                    aria-hidden
                    className={`flex w-[60px] shrink-0 flex-col items-center justify-center self-stretch rounded-xl py-2 ${
                      b.status === 'paid'
                        ? 'bg-emerald-400/10 ring-1 ring-emerald-400/30'
                        : b.status === 'pending'
                          ? 'bg-red/[0.12] ring-1 ring-red/30'
                          : 'bg-white/[0.04] ring-1 ring-white/10'
                    }`}
                  >
                    <span className="text-[22px] font-black leading-none text-white tabular-nums">
                      {dayParts(b.date).day}
                    </span>
                    <span className="mt-0.5 text-[10px] font-bold text-white/45">{dayParts(b.date).mon}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-3">
                    {b.avatar ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={b.avatar}
                        alt=""
                        aria-hidden
                        className="h-10 w-10 shrink-0 rounded-full bg-white/[0.05] object-cover ring-1 ring-red/50"
                      />
                    ) : (
                      <span
                        aria-hidden
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red/10 text-base font-black text-red-200 ring-1 ring-red/50"
                      >
                        {initials(b.playerName)}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-extrabold text-white">{b.playerName}</p>
                      <p className="truncate text-[11px] font-semibold text-white/45 tabular-nums">{b.userPhone}</p>
                    </div>
                    {b.chargesPaise > 0 && (
                      <span className="shrink-0 rounded-full bg-violet-400/15 px-2.5 py-1 text-[11px] font-black text-violet-200 ring-1 ring-violet-400/50 tabular-nums">
                        + {inr(b.chargesPaise)}
                      </span>
                    )}
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${
                        b.status === 'paid'
                          ? 'bg-emerald-400/10 text-emerald-200 ring-1 ring-emerald-400/30'
                          : b.status === 'pending'
                            ? 'bg-red/10 text-red-200 ring-1 ring-red/30'
                            : b.status === 'refund-done'
                              ? 'bg-teal-400/10 text-teal-100 ring-1 ring-teal-300/40'
                              : 'bg-white/[0.05] text-white/45 ring-1 ring-white/10'
                      }`}
                    >
                      {b.status === 'paid'
                        ? copy.paidLabel
                        : b.status === 'pending'
                          ? copy.pendingLabel
                          : b.status === 'refund-done'
                            ? copy.refundDoneLabel
                            : copy.cancelledLabel}
                    </span>
                  </div>
                  <div className="mt-2 flex items-end justify-between gap-3 border-t border-white/[0.07] pt-2">
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-bold text-white tabular-nums">
                        {fmtRange(b.slotStart, b.slotEnd)}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] font-medium text-white/40">
                        {b.sportName} · {b.courtName}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-[15px] font-extrabold text-white tabular-nums">{inr(b.amountPaise)}</p>
                      {b.paidPaise > 0 && (
                        <p className="mt-0.5 text-[11px] font-bold text-emerald-200 tabular-nums">
                          {copy.paidRowLabel} {inr(b.paidPaise)}
                        </p>
                      )}
                    </div>
                  </div>
                  {b.chargesPaise > 0 && (
                    <p className="mt-1.5 truncate text-[11px] font-bold text-white/45 tabular-nums">
                      + {inr(b.chargesPaise)} {copy.chargesTitle.toLowerCase()}
                    </p>
                  )}
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          {pages > 1 && (
            <nav className="mt-5 flex items-center justify-center gap-1.5" aria-label={copy.calendarLabel}>
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => pageNum > 1 && goPage(pageNum - 1)}
                aria-label={copy.prevPageLabel}
                disabled={pageNum <= 1}
                className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full ring-1 transition-all active:scale-[0.97] disabled:opacity-40 ${
                  pageNum <= 1 ? 'text-white/25 ring-white/[0.08]' : 'text-white/65 ring-white/10 hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                <span aria-hidden className="text-lg font-black leading-none">‹</span>
              </button>
              {[...new Set([1, pages, pageNum - 1, pageNum, pageNum + 1])]
                .filter((n) => n >= 1 && n <= pages)
                .sort((a, b) => a - b)
                .map((n, i, arr) => {
                  const showGap = i > 0 && n - arr[i - 1]! > 1
                  return (
                    <span key={n} className="flex items-center gap-1.5">
                      {showGap && (
                        <span aria-hidden className="px-0.5 text-[12px] font-black text-white/30">
                          …
                        </span>
                      )}
                      <button
                        suppressHydrationWarning
                        type="button"
                        onClick={() => goPage(n)}
                        aria-label={`${n}`}
                        aria-current={n === pageNum ? 'page' : undefined}
                        className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-[12px] font-extrabold tabular-nums transition-all active:scale-[0.97] ${
                          n === pageNum
                            ? 'bg-red text-white'
                            : 'text-white/55 ring-1 ring-white/[0.08] hover:bg-white/[0.04] hover:text-white'
                        }`}
                      >
                        {n}
                      </button>
                    </span>
                  )
                })}
              <button
                suppressHydrationWarning
                type="button"
                onClick={() => pageNum < pages && goPage(pageNum + 1)}
                aria-label={copy.nextPageLabel}
                disabled={pageNum >= pages}
                className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full ring-1 transition-all active:scale-[0.97] disabled:opacity-40 ${
                  pageNum >= pages ? 'text-white/25 ring-white/[0.08]' : 'text-white/65 ring-white/10 hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                <span aria-hidden className="text-lg font-black leading-none">›</span>
              </button>
            </nav>
          )}
        </>
      )}
    </>
  )
}
