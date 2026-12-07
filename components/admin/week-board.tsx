'use client'

/*
 * The Admin weekly calendar (BRIEF 7.1): bookings and pending orders for
 * today and the next six days, plus the walk-in booking sheet on top of
 * the live availability the players see. Free slots are read from
 * /api/availability, so the board can never disagree with the player's
 * calendar.
 *
 * Two views, one board:
 *  - THIS WEEK - the seven days around today, day by day.
 *  - ALL PENDING - every order that still owes money, on ANY date. The
 *    dates never move: a booking from last week that was never paid is
 *    simply there, with what it owes.
 *
 * The visual language is the staff bookings console: a gradient hero with
 * the totals, then one card per order (avatar, status pill, slot chips,
 * open extra charges, paid / due, open order).
 *
 * Every word arrives via props - nothing hardcoded.
 */

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CalendarDays, ChevronRight, Clock, Plus, RefreshCw } from 'lucide-react'
import { BookingSheet } from '@/components/admin/booking-sheet'
import type { BookingCourt, BookingSheetCopy } from '@/components/admin/booking-sheet'
import { Pager } from '@/components/ui/pager'
import { authedFetch } from '@/components/lib/authed-fetch'
import { pageOf } from '@/lib/pagination.js'

/** How many order cards one page of the board holds. */
const DAY_PAGE_SIZE = 8
const PENDING_PAGE_SIZE = 10

export interface WeekOrder {
  id: string
  customerName: string
  playerName: string
  avatar: string | null
  sportName: string
  slotTimes: string[]
  slots: number
  status: string
  paid: number
  due: number
  total: number
  chargesDue: number
  chargesCount: number
  /** The day of the booking - only the pending view names it. */
  dateLabel?: string
}

export interface WeekDay {
  date: string
  label: string
  dayNumber: string
  monthLabel: string
  isToday: boolean
  isTomorrow: boolean
  orders: WeekOrder[]
  collectedPaise: number
  duePaise: number
  slotsCount: number
  pendingCount: number
}

export interface WeekBoardCopy {
  calendarHeading: string
  calendarTitle: string
  calendarBody: string
  weekRangeLabel: string
  weekOrdersLabel: string
  weekSlotsLabel: string
  weekCollectedLabel: string
  weekDueLabel: string
  weekViewLabel: string
  pendingViewLabel: string
  pendingHeading: string
  pendingTitle: string
  pendingBody: string
  pendingRangeLabel: string
  pendingOrdersLabel: string
  pendingEmpty: string
  todayLabel: string
  tomorrowLabel: string
  dayOrdersLabel: string
  dayCollectedLabel: string
  dayDueLabel: string
  dayPendingLabel: string
  dayEmpty: string
  newBookingLabel: string
  openDayLabel: string
  consoleLinkLabel: string
  paidLabel: string
  dueLabel: string
  openOrderLabel: string
  extrasLabel: string
  statusPaid: string
  statusPending: string
  statusCancelled: string
  statusRefundDone: string
  refreshLabel: string
  pagerLabel: string
  pagerShowingLabel: string
  pagerOfLabel: string
  prevPageLabel: string
  nextPageLabel: string
}

const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`

function initials(name: string) {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return (parts[0] ?? '').slice(0, 1).toUpperCase()
  return `${(parts[0] ?? '').slice(0, 1)}${(parts[parts.length - 1] ?? '').slice(0, 1)}`.toUpperCase()
}

function statusPill(status: string, copy: WeekBoardCopy) {
  if (status === 'paid') {
    return (
      <span className="shrink-0 rounded-full bg-emerald-400/10 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.12em] text-emerald-200 ring-1 ring-emerald-400/30">
        {copy.statusPaid}
      </span>
    )
  }
  if (status === 'pending') {
    return (
      <span className="shrink-0 rounded-full bg-red/10 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.12em] text-red-200 ring-1 ring-red/400/30">
        {copy.statusPending}
      </span>
    )
  }
  if (status === 'refund-done') {
    return (
      <span className="shrink-0 rounded-full bg-teal-400/10 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.12em] text-teal-200 ring-1 ring-teal-400/30">
        {copy.statusRefundDone}
      </span>
    )
  }
  return (
    <span className="shrink-0 rounded-full bg-white/[0.06] px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.12em] text-white/45 ring-1 ring-white/10">
      {copy.statusCancelled}
    </span>
  )
}

function WeekOrderCard({ order, copy }: { order: WeekOrder; copy: WeekBoardCopy }) {
  const slots = order.slotTimes.slice(0, 4)
  const more = order.slotTimes.length - slots.length
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-[linear-gradient(155deg,rgba(22,40,82,0.55),rgba(8,19,42,0.92))] p-3">
      <div className="flex items-start gap-2.5">
        {order.avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={order.avatar}
            alt=""
            className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-white/15"
          />
        ) : (
          <span
            aria-hidden
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/[0.07] text-[11px] font-extrabold text-white/70 ring-1 ring-white/10"
          >
            {initials(order.playerName || order.customerName)}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-extrabold leading-tight text-white">
            {order.playerName || order.customerName}
          </p>
          <p className="mt-0.5 truncate text-[11px] font-semibold text-white/45">
            {order.sportName}
            {order.dateLabel ? ` · ${order.dateLabel}` : ''}
          </p>
        </div>
        {statusPill(order.status, copy)}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1">
        {slots.map((t) => (
          <span
            key={t}
            className="inline-flex items-center gap-1 rounded-lg bg-white/[0.05] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-white/65 ring-1 ring-white/[0.06]"
          >
            <Clock aria-hidden className="h-2.5 w-2.5 text-white/25" />
            {t}
          </span>
        ))}
        {more > 0 && (
          <span className="rounded-lg bg-white/[0.03] px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums text-white/35">
            +{more}
          </span>
        )}
      </div>

      {order.chargesDue > 0 && (
        <p className="mt-2 rounded-lg bg-violet-400/[0.08] px-2 py-1 text-[10px] font-extrabold text-violet-200/85 ring-1 ring-violet-400/20">
          {copy.extrasLabel} {inr(order.chargesDue)} · {order.chargesCount}
        </p>
      )}

      <div className="mt-2.5 flex items-center justify-between gap-2">
        <span className="text-[11px] font-extrabold tabular-nums text-emerald-200/90">
          {copy.paidLabel} {inr(order.paid)}
          {order.due > 0 && (
            <span className="ml-2 text-red-200">· {copy.dueLabel} {inr(order.due)}</span>
          )}
        </span>
        <Link
          href={`/admin/orders/${order.id}`}
          className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg bg-white/[0.07] px-2.5 text-[10px] font-extrabold text-white/80 ring-1 ring-white/10 transition-all hover:bg-white/[0.12] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
        >
          {copy.openOrderLabel}
          <ChevronRight aria-hidden className="h-3 w-3" />
        </Link>
      </div>
    </div>
  )
}

function MiniStat({ value, label, tone }: { value: string; label: string; tone: string }) {
  return (
    <div className={`min-w-0 rounded-xl px-2 py-1.5 text-center ring-1 ${tone}`}>
      <p className="truncate text-[13px] font-black leading-none tabular-nums">{value}</p>
      <p className="mt-1 truncate text-[9px] font-extrabold uppercase tracking-[0.08em] opacity-70">{label}</p>
    </div>
  )
}

export function WeekBoard({
  days,
  sports,
  copy,
  rangeLabel,
  pending,
  sheetCopy,
}: {
  days: WeekDay[]
  sports: Array<{ slug: string; name: string }>
  copy: WeekBoardCopy
  rangeLabel: string
  /** Every order that still owes money, on any date. */
  pending: WeekOrder[]
  sheetCopy: BookingSheetCopy
}) {
  const router = useRouter()
  const [sheetDate, setSheetDate] = useState<string | null>(null)
  const [selected, setSelected] = useState(days[0]?.date ?? '')
  const [warm, setWarm] = useState<{ key: string; courts: BookingCourt[] } | null>(null)
  const [view, setView] = useState<'week' | 'pending'>('week')
  // One page per list. The page belongs to the day (or to the pending
  // list), so picking another day starts again at page one.
  const [dayPager, setDayPager] = useState({ key: '', page: 1 })
  const [pendingPager, setPendingPager] = useState({ key: 'pending', page: 1 })
  const selectedDay = days.find((d) => d.date === selected) ?? days[0] ?? null

  const dayKey = selectedDay?.date ?? ''
  // A new day starts at page one (React's documented way to adjust state
  // when an input changes - no effect, no extra render pass).
  if (dayPager.key !== dayKey) setDayPager({ key: dayKey, page: 1 })

  // One page of the day's orders, and one page of the pending list. The
  // page math is shared with the bookings console.
  const day = pageOf(selectedDay?.orders ?? [], dayPager.key === dayKey ? dayPager.page : 1, DAY_PAGE_SIZE)
  const owedPage = pageOf(pending, pendingPager.page, PENDING_PAGE_SIZE)
  const scrollTo = (id: string) => {
    try {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } catch {
      // Scrolling is decoration; the page already moved.
    }
  }

  // Availability is the slow read (a few seconds over Atlas), so the
  // selected day is warmed in the background: the walk-in sheet then opens
  // with its slots already in hand.
  useEffect(() => {
    const slug = sports[0]?.slug
    if (!slug || !selected) return
    let live = true
    const key = `${slug}|${selected}`
    void (async () => {
      try {
        const res = await authedFetch(`/api/availability?sport=${encodeURIComponent(slug)}&date=${selected}`, {
          session: true,
        })
        const data = await res.json().catch(() => null)
        if (!live) return
        setWarm({
          key,
          courts: (data?.courts ?? []).map((c: { id: string; name: string; slots: BookingCourt['slots'] }) => ({
            id: c.id,
            name: c.name,
            slots: c.slots ?? [],
          })),
        })
      } catch {
        // The sheet fetches for itself if the warm-up failed.
      }
    })()
    return () => {
      live = false
    }
  }, [sports, selected])

  const week = useMemo(
    () =>
      days.reduce(
        (acc, day) => ({
          orders: acc.orders + day.orders.length,
          slots: acc.slots + day.slotsCount,
          collected: acc.collected + day.collectedPaise,
          due: acc.due + day.duePaise,
        }),
        { orders: 0, slots: 0, collected: 0, due: 0 },
      ),
    [days],
  )

  const owed = useMemo(
    () =>
      pending.reduce(
        (acc, o) => ({
          orders: acc.orders + 1,
          slots: acc.slots + o.slots,
          collected: acc.collected + o.paid,
          due: acc.due + o.due,
        }),
        { orders: 0, slots: 0, collected: 0, due: 0 },
      ),
    [pending],
  )

  return (
    <section className="mx-auto max-w-[1600px] px-4 py-6">
      <div className="rounded-[26px] bg-gradient-to-br from-blue/50 via-white/[0.06] to-red/40 p-[1.5px] shadow-[0_18px_60px_rgba(31,58,147,0.28)] ring-1 ring-white/10">
        <div className="rounded-[24px] bg-[#081126]/95 p-5 md:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.16em] text-blue-200/70">
                <CalendarDays aria-hidden className="h-3.5 w-3.5" />
                {view === 'week' ? copy.calendarHeading : copy.pendingHeading}
              </p>
              <h1 className="mt-1 text-2xl font-black tracking-tight text-white md:text-3xl">
                {view === 'week' ? copy.calendarTitle : copy.pendingTitle}
              </h1>
              <p className="mt-1 max-w-xl text-[13px] font-semibold leading-relaxed text-white/55">
                {view === 'week' ? copy.calendarBody : copy.pendingBody}
              </p>
              <p className="mt-2 inline-flex items-center gap-2 rounded-full bg-white/[0.05] px-3 py-1 text-[11px] font-extrabold text-white/70 ring-1 ring-white/10">
                {view === 'week' ? `${copy.weekRangeLabel} ${rangeLabel}` : copy.pendingRangeLabel}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/admin/bookings"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-white/[0.05] px-4 text-[13px] font-extrabold text-white/75 ring-1 ring-white/10 transition-all hover:bg-white/[0.09] hover:text-white active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
              >
                {copy.consoleLinkLabel}
              </Link>
              <button
                type="button"
                onClick={() => router.refresh()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-red px-4 text-[13px] font-extrabold text-white shadow-[0_10px_30px_rgba(220,38,38,0.4)] transition-all hover:brightness-110 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <RefreshCw aria-hidden className="h-4 w-4" />
                {copy.refreshLabel}
              </button>
            </div>
          </div>

          {/* Two views of the same money: the week around today, or every
              order that still owes, whatever its date. */}
          <div className="mt-5 inline-flex rounded-2xl bg-white/[0.04] p-1 ring-1 ring-white/10" role="tablist">
            {(
              [
                { id: 'week', label: copy.weekViewLabel },
                { id: 'pending', label: `${copy.pendingViewLabel} (${pending.length})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={view === t.id}
                onClick={() => setView(t.id)}
                className={`min-h-[40px] rounded-xl px-4 text-[12px] font-extrabold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red ${
                  view === t.id
                    ? 'bg-red text-white shadow-[0_8px_22px_rgba(220,38,38,0.35)]'
                    : 'text-white/55 hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {view === 'week' ? (
              <>
                <MiniStat
                  value={String(week.orders)}
                  label={copy.weekOrdersLabel}
                  tone="bg-white/[0.04] text-white ring-white/10"
                />
                <MiniStat
                  value={String(week.slots)}
                  label={copy.weekSlotsLabel}
                  tone="bg-white/[0.04] text-white ring-white/10"
                />
                <MiniStat
                  value={inr(week.collected)}
                  label={copy.weekCollectedLabel}
                  tone="bg-emerald-400/[0.07] text-emerald-200 ring-emerald-400/20"
                />
                <MiniStat
                  value={inr(week.due)}
                  label={copy.weekDueLabel}
                  tone="bg-red/[0.07] text-red-200 ring-red/400/25"
                />
              </>
            ) : (
              <>
                <MiniStat
                  value={String(owed.orders)}
                  label={copy.pendingOrdersLabel}
                  tone="bg-white/[0.04] text-white ring-white/10"
                />
                <MiniStat
                  value={String(owed.slots)}
                  label={copy.weekSlotsLabel}
                  tone="bg-white/[0.04] text-white ring-white/10"
                />
                <MiniStat
                  value={inr(owed.collected)}
                  label={copy.weekCollectedLabel}
                  tone="bg-emerald-400/[0.07] text-emerald-200 ring-emerald-400/20"
                />
                <MiniStat
                  value={inr(owed.due)}
                  label={copy.weekDueLabel}
                  tone="bg-red/[0.07] text-red-200 ring-red/400/25"
                />
              </>
            )}
          </div>
        </div>
      </div>

      {view === 'week' ? (
        <>
          {/* The week strip: one card per day, numbers stacked so nothing
              collides. A phone scrolls it sideways; md+ lays it out as a
              grid. */}
          <div className="-mx-4 mt-4 flex snap-x gap-2.5 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-4 md:overflow-visible md:px-0 xl:grid-cols-7">
            {days.map((day) => {
              const on = day.date === selected
              return (
                <button
                  key={day.date}
                  type="button"
                  onClick={() => setSelected(day.date)}
                  aria-pressed={on}
                  className={`w-[46vw] shrink-0 snap-start rounded-[20px] p-3 text-left ring-1 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red sm:w-[30vw] md:w-auto md:snap-align-none ${
                    on
                      ? 'bg-[linear-gradient(155deg,rgba(92,12,24,0.55),rgba(10,23,53,0.95))] ring-red/50'
                      : 'bg-white/[0.03] ring-white/[0.07] hover:bg-white/[0.06]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-1.5">
                    <p className="min-w-0 truncate text-[11px] font-extrabold uppercase tracking-[0.12em] text-white/45">
                      {day.label} · {day.monthLabel}
                    </p>
                    {day.isToday ? (
                      <span className="shrink-0 rounded-full bg-red/15 px-1.5 py-0.5 text-[8px] font-extrabold uppercase tracking-[0.12em] text-red-200 ring-1 ring-red/40">
                        {copy.todayLabel}
                      </span>
                    ) : day.isTomorrow ? (
                      <span className="shrink-0 rounded-full bg-blue/15 px-1.5 py-0.5 text-[8px] font-extrabold uppercase tracking-[0.12em] text-blue-200 ring-1 ring-blue-400/30">
                        {copy.tomorrowLabel}
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-xl font-black tracking-tight text-white tabular-nums">{day.dayNumber}</p>

                  <div className="mt-2 space-y-1 border-t border-white/[0.07] pt-2">
                    <p className="flex items-baseline justify-between gap-2 text-[11px]">
                      <span className="truncate text-white/40">{copy.dayOrdersLabel}</span>
                      <span className="shrink-0 font-extrabold tabular-nums text-white">{day.orders.length}</span>
                    </p>
                    <p className="flex items-baseline justify-between gap-2 text-[11px]">
                      <span className="truncate text-white/40">{copy.dayCollectedLabel}</span>
                      <span className="shrink-0 font-extrabold tabular-nums text-emerald-200/90">
                        {inr(day.collectedPaise)}
                      </span>
                    </p>
                    <p className="flex items-baseline justify-between gap-2 text-[11px]">
                      <span className="truncate text-white/40">{copy.dayDueLabel}</span>
                      <span className="shrink-0 font-extrabold tabular-nums text-red-200/90">{inr(day.duePaise)}</span>
                    </p>
                  </div>

                  {day.pendingCount > 0 && (
                    <p className="mt-2 rounded-lg bg-red/[0.08] px-2 py-1 text-[10px] font-extrabold text-red-200/90 ring-1 ring-red/400/25">
                      {day.pendingCount} {copy.dayPendingLabel}
                    </p>
                  )}
                </button>
              )
            })}
          </div>

          {/* The selected day, in the same wide order cards as the
              bookings console. */}
          {selectedDay && (
            <div className="mt-4 rounded-[26px] bg-gradient-to-br from-blue/50 via-white/[0.06] to-red/40 p-[1.5px] shadow-[0_18px_60px_rgba(31,58,147,0.28)] ring-1 ring-white/10">
              <div className="rounded-[24px] bg-[#081126]/95 p-5 md:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-blue-200/70">
                      {selectedDay.label} · {selectedDay.monthLabel} {selectedDay.dayNumber}
                    </p>
                    <h2 className="mt-1 text-xl font-black tracking-tight text-white">
                      {selectedDay.orders.length} {copy.dayOrdersLabel} · {inr(selectedDay.collectedPaise)}{' '}
                      {copy.dayCollectedLabel}
                      {selectedDay.duePaise > 0 ? ` · ${inr(selectedDay.duePaise)} ${copy.dayDueLabel}` : ''}
                    </h2>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/admin/bookings?date=${selectedDay.date}`}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl bg-white/[0.05] px-3.5 text-[12px] font-extrabold text-white/75 ring-1 ring-white/10 transition-all hover:bg-white/[0.09] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
                    >
                      {copy.openDayLabel}
                      <ChevronRight aria-hidden className="h-3.5 w-3.5" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => setSheetDate(selectedDay.date)}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl bg-red px-4 text-[12px] font-extrabold text-white shadow-[0_10px_28px_rgba(220,38,38,0.4)] transition-all hover:brightness-110 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      <Plus aria-hidden className="h-3.5 w-3.5" />
                      {copy.newBookingLabel}
                    </button>
                  </div>
                </div>

                <div id="week-orders" className="mt-4 space-y-2.5">
                  {day.total === 0 ? (
                    <p className="rounded-2xl bg-white/[0.02] px-4 py-8 text-center text-[12px] font-semibold text-white/35">
                      {copy.dayEmpty}
                    </p>
                  ) : (
                    day.rows.map((order) => <WeekOrderCard key={order.id} order={order} copy={copy} />)
                  )}
                </div>
                <Pager
                  page={day.page}
                  pages={day.pages}
                  from={day.from}
                  to={day.to}
                  total={day.total}
                  onPage={(n) => {
                    setDayPager({ key: dayKey, page: n })
                    scrollTo('week-orders')
                  }}
                  ariaLabel={copy.pagerLabel}
                  prevLabel={copy.prevPageLabel}
                  nextLabel={copy.nextPageLabel}
                  showingLabel={copy.pagerShowingLabel}
                  ofLabel={copy.pagerOfLabel}
                />
              </div>
            </div>
          )}
        </>
      ) : (
        /* Every order that still owes money, on any date. Oldest first:
           the debt that has waited longest comes first. */
        <div className="mt-4 rounded-[26px] bg-gradient-to-br from-blue/50 via-white/[0.06] to-red/40 p-[1.5px] shadow-[0_18px_60px_rgba(31,58,147,0.28)] ring-1 ring-white/10">
          <div className="rounded-[24px] bg-[#081126]/95 p-5 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-blue-200/70">
                  {copy.pendingRangeLabel}
                </p>
                <h2 className="mt-1 text-xl font-black tracking-tight text-white">
                  {owed.orders} {copy.pendingOrdersLabel} · {inr(owed.due)} {copy.weekDueLabel}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => router.refresh()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl bg-white/[0.05] px-4 text-[12px] font-extrabold text-white/75 ring-1 ring-white/10 transition-all hover:bg-white/[0.09] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
              >
                <RefreshCw aria-hidden className="h-3.5 w-3.5" />
                {copy.refreshLabel}
              </button>
            </div>

            <div id="pending-orders" className="mt-4 space-y-2.5">
              {owedPage.total === 0 ? (
                <p className="rounded-2xl bg-white/[0.02] px-4 py-8 text-center text-[12px] font-semibold text-white/35">
                  {copy.pendingEmpty}
                </p>
              ) : (
                owedPage.rows.map((order) => <WeekOrderCard key={order.id} order={order} copy={copy} />)
              )}
            </div>
            <Pager
              page={owedPage.page}
              pages={owedPage.pages}
              from={owedPage.from}
              to={owedPage.to}
              total={owedPage.total}
              onPage={(n) => {
                setPendingPager({ key: 'pending', page: n })
                scrollTo('pending-orders')
              }}
              ariaLabel={copy.pagerLabel}
              prevLabel={copy.prevPageLabel}
              nextLabel={copy.nextPageLabel}
              showingLabel={copy.pagerShowingLabel}
              ofLabel={copy.pagerOfLabel}
            />
          </div>
        </div>
      )}

      {sheetDate && (
        <BookingSheet
          date={sheetDate}
          sports={sports}
          copy={sheetCopy}
          warm={warm}
          onClose={() => setSheetDate(null)}
          onCreated={() => {
            setSheetDate(null)
            router.refresh()
          }}
        />
      )}
    </section>
  )
}
