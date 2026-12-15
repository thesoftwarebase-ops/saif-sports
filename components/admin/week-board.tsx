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
 * The selected day carries the same live slot board the staff use on the
 * Super-Admin pages: every court, every block, with Free / Peak / Special /
 * Booked / Held / Time passed / Closed stated on the tile. A booked block
 * opens the order behind it - read-only, instant, from the orders already
 * on this page.
 *
 * The visual language is the staff bookings console: a gradient hero with
 * the totals, then one card per order (avatar, status pill, slot chips,
 * open extra charges, paid / due, open order).
 *
 * Every word arrives via props - nothing hardcoded.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { CalendarDays, ChevronRight, Clock, Plus, RefreshCw } from 'lucide-react'
import { BookingSheet } from '@/components/admin/booking-sheet'
import type { BookingCourt, BookingSheetCopy } from '@/components/admin/booking-sheet'
import { Pager } from '@/components/ui/pager'
import { authedFetch } from '@/components/lib/authed-fetch'
import { pageOf } from '@/lib/pagination.js'
import { slotDisplayState } from '@/lib/slot-state.js'
import { isSlotElapsed } from '@/lib/venue-time.js'

/** How many order cards one page of the board holds. */
const DAY_PAGE_SIZE = 8
const PENDING_PAGE_SIZE = 5

/** One booked block of an order: the court and time the sale holds. */
export interface WeekSlotBlock {
  courtId: string
  courtName: string
  date: string
  start: string
  end: string
  /** The booking row's own state (a cancelled row is not a booked block). */
  status: string
}

export interface WeekOrder {
  id: string
  orderId: string | null
  customerName: string
  playerName: string
  userPhone: string
  avatar: string | null
  sportName: string
  date: string
  slotTimes: string[]
  /** The court behind each block - the slot board's link to this order. */
  slotDetails: WeekSlotBlock[]
  slots: number
  status: string
  mode: string
  method: string | null
  source: string
  createdAt: string
  paid: number
  due: number
  total: number
  charges: number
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

/** One block from GET /api/availability - the live state the players see. */
export interface DaySlot {
  start: string
  end: string
  pricePaise: number
  peak: boolean
  special: boolean
  status: 'free' | 'held' | 'booked' | 'past' | 'closed'
  cancelled?: boolean
  note?: string | null
}

export interface DayCourt {
  id: string
  name: string
  slotLengthMinutes: number
  slots: DaySlot[]
}

export interface DaySport {
  slug: string
  name: string
  courts: DayCourt[]
}

/** The day slot board + the booked-slot order popup, in the owner's words. */
export interface DaySlotsCopy {
  heading: string
  body: string
  loading: string
  failed: string
  empty: string
  retry: string
  free: string
  peak: string
  special: string
  booked: string
  held: string
  passed: string
  closed: string
  orderTitle: string
  orderEmpty: string
  orderOrder: string
  orderPlayer: string
  orderPhone: string
  orderStatus: string
  orderSlots: string
  orderTotal: string
  orderPaid: string
  orderDue: string
  orderCharges: string
  orderMode: string
  orderAdvance: string
  orderFull: string
  orderSource: string
  orderCounter: string
  orderApp: string
  orderCreated: string
  orderUnpaid: string
  orderSettled: string
  orderReceipt: string
  orderClose: string
}

export interface WeekBoardCopy {
  calendarHeading: string
  calendarTitle: string
  calendarBody: string
  weekRangeLabel: string
  weekOrdersLabel: string
  weekSlotsLabel: string
  /** The plain word "slots" - the day card's second tab. */
  slotsLabel: string
  /** The sport filter's group label ("Sport") and its all-sports chip. */
  sportLabel: string
  allSportsLabel: string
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
  slots: DaySlotsCopy
}

const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`

// The sport filter chips on the slot board: white when picked, so they
// sit a level below the red day tabs and never read as a second tab bar.
const sportChipClass = (on: boolean) =>
  `inline-flex min-h-[40px] items-center rounded-xl px-3.5 text-[12px] font-extrabold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red ${
    on
      ? 'bg-white text-[#081126] shadow-[0_6px_18px_rgba(255,255,255,0.12)]'
      : 'text-white/55 hover:bg-white/[0.05] hover:text-white'
  }`

const bookedAtLabel = (iso: string) => {
  const d = new Date(iso)
  if (!Number.isFinite(d.getTime())) return iso
  return d.toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
}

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

// One colour per slot case on the day board - the same table the
// Super-Admin grid uses, so the staff read one language everywhere. A
// solid bar on the left edge carries the case and the word on the tile
// names it: colour is never the only signal.
type DayToneKey = 'free' | 'peak' | 'special' | 'booked' | 'held' | 'closed' | 'passed'
const daySlotTone: Record<DayToneKey, { tile: string; bar: string; ink: string }> = {
  free: { tile: 'bg-emerald-400/[0.05] ring-emerald-300/20', bar: 'bg-emerald-400/50', ink: 'text-emerald-200' },
  peak: { tile: 'bg-fuchsia-500/[0.14] ring-fuchsia-300/40', bar: 'bg-fuchsia-400', ink: 'text-fuchsia-200' },
  special: { tile: 'bg-violet-400/[0.08] ring-violet-300/30', bar: 'bg-violet-400/80', ink: 'text-violet-200' },
  booked: { tile: 'bg-amber-400/[0.10] ring-amber-300/35', bar: 'bg-amber-300', ink: 'text-amber-200' },
  held: { tile: 'bg-sky-400/[0.09] ring-sky-300/30', bar: 'bg-sky-300', ink: 'text-sky-200' },
  closed: { tile: 'bg-slate-500/[0.14] ring-slate-400/25', bar: 'bg-slate-400', ink: 'text-slate-300' },
  passed: { tile: 'bg-white/[0.02] ring-white/[0.07]', bar: 'bg-white/20', ink: 'text-white/40' },
}

function SlotDetailRow({
  label,
  value,
  mono,
  wrap,
  tone,
}: {
  label: string
  value: string
  mono?: boolean
  wrap?: boolean
  tone?: string
}) {
  return (
    <li className="flex items-start justify-between gap-3 py-2.5">
      <span className="shrink-0 text-[11px] font-extrabold uppercase tracking-[0.12em] text-white/45">{label}</span>
      <span
        className={`min-w-0 text-right text-[13.5px] font-bold text-white/85 ${
          wrap ? 'break-words' : 'truncate'
        } ${mono ? 'font-mono text-[11px] text-white/70' : ''} ${tone ?? ''}`}
      >
        {value}
      </span>
    </li>
  )
}

/** The sale behind one booked block - the same rows the Super-Admin popup shows. */
function SlotOrderDetails({ order, copy }: { order: WeekOrder; copy: DaySlotsCopy }) {
  const status =
    order.status === 'paid' ? copy.orderSettled : order.status === 'pending' ? copy.orderUnpaid : order.status
  return (
    <div className="mt-3 overflow-hidden rounded-2xl bg-white/[0.03] ring-1 ring-white/10">
      <ul className="divide-y divide-dashed divide-white/10 px-4">
        <SlotDetailRow label={copy.orderPlayer} value={order.playerName} />
        <SlotDetailRow label={copy.orderPhone} value={order.userPhone} />
        <SlotDetailRow
          label={copy.orderStatus}
          value={status}
          tone={order.status === 'paid' ? 'text-emerald-200' : 'text-amber-200'}
        />
        {order.orderId && <SlotDetailRow label={copy.orderOrder} value={order.orderId} mono />}
        <SlotDetailRow label={copy.orderSlots} value={`${order.slots} · ${order.slotTimes.join(', ')}`} wrap />
        <SlotDetailRow label={copy.orderTotal} value={inr(order.total)} tone="text-white" />
        <SlotDetailRow label={copy.orderPaid} value={inr(order.paid)} />
        <SlotDetailRow
          label={copy.orderDue}
          value={inr(order.due)}
          tone={order.due > 0 ? 'text-amber-200' : 'text-white/70'}
        />
        {order.charges > 0 && <SlotDetailRow label={copy.orderCharges} value={inr(order.charges)} />}
        <SlotDetailRow
          label={copy.orderMode}
          value={order.mode === 'advance' ? copy.orderAdvance : copy.orderFull}
        />
        <SlotDetailRow
          label={copy.orderSource}
          value={order.source === 'counter' ? copy.orderCounter : copy.orderApp}
        />
        {order.createdAt && <SlotDetailRow label={copy.orderCreated} value={bookedAtLabel(order.createdAt)} />}
      </ul>
    </div>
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
        {slots.map((t, i) => (
          <span
            // One sale can hold the same hour on two courts, so the time
            // alone is not unique - the position is.
            key={`${t}-${i}`}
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
  // The day card opens on its orders - the calendar's job - with the live
  // slot board one tap away. The choice sticks while the staff walk the
  // week, so inspecting Tuesday's slots then tapping Wednesday shows
  // Wednesday's slots.
  const [dayTab, setDayTab] = useState<'orders' | 'slots'>('orders')
  // The slot board's sport filter ("all" or a sport slug). Like the day
  // tab, it sticks while the staff walk the week - inspecting badminton on
  // Monday and tapping Tuesday keeps badminton.
  const [sportFilter, setSportFilter] = useState('all')
  // One page per list. The page belongs to the day (or to the pending
  // list), so picking another day starts again at page one.
  const [dayPager, setDayPager] = useState({ key: '', page: 1 })
  const [pendingPager, setPendingPager] = useState({ key: 'pending', page: 1 })
  // The live slot board of the selected day (every sport), and the booked
  // block whose order popup is open.
  const [slotBoard, setSlotBoard] = useState<{ date: string; sports: DaySport[] | null; failed: boolean } | null>(null)
  const [slotLoading, setSlotLoading] = useState(true)
  const [slotReload, setSlotReload] = useState(0)
  const [orderPanel, setOrderPanel] = useState<{
    courtName: string
    start: string
    end: string
    order: WeekOrder | null
  } | null>(null)
  const dialogRef = useRef<HTMLDivElement | null>(null)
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

  // One read per sport for the selected day: the same live availability the
  // players book from, so the board can never disagree with them. The first
  // sport also warms the walk-in sheet, so it opens with its slots in hand.
  useEffect(() => {
    if (!selected) return
    let live = true
    const run = async () => {
      setSlotLoading(true)
      try {
        const boards = await Promise.all(
          sports.map(async (s) => {
            const res = await authedFetch(
              `/api/availability?sport=${encodeURIComponent(s.slug)}&date=${selected}`,
              { session: true },
            )
            if (!res.ok) throw new Error(`availability ${res.status}`)
            const data = await res.json().catch(() => null)
            const courts = (Array.isArray(data?.courts) ? data.courts : []) as DayCourt[]
            return { slug: s.slug, name: s.name, courts }
          }),
        )
        if (!live) return
        setSlotBoard({ date: selected, sports: boards, failed: false })
        const first = boards[0]
        if (first) {
          setWarm({
            key: `${first.slug}|${selected}`,
            courts: first.courts.map((c) => ({ id: c.id, name: c.name, slots: c.slots })),
          })
        }
      } catch {
        if (!live) return
        setSlotBoard({ date: selected, sports: null, failed: true })
      } finally {
        if (live) setSlotLoading(false)
      }
    }
    void run()
    return () => {
      live = false
    }
    // `days` changes when the server refreshes the page (a new sale), which
    // is exactly when the board must be read again.
  }, [sports, selected, days, slotReload])

  // Which order owns each booked block: the day already holds every paid
  // and pending sale of the week, so the popup opens instantly.
  const orderByBlock = useMemo(() => {
    const map = new Map<string, WeekOrder>()
    for (const d of days) {
      for (const o of d.orders) {
        for (const b of o.slotDetails) {
          // Only a live slot is booked; a cancelled row in the same sale is
          // free again and must never claim the block.
          if (b.status !== 'paid' && b.status !== 'pending') continue
          map.set(`${b.date}|${b.courtId}|${b.start}`, o)
        }
      }
    }
    return map
  }, [days])

  const closeOrder = useCallback(() => setOrderPanel(null), [])

  // How many blocks are sold on the day on screen - the Slots tab badge.
  // It reads the same block index the tiles use, so the number and the
  // amber tiles can never disagree. No extra request.
  const dayBookedCount = useMemo(() => {
    let n = 0
    for (const key of orderByBlock.keys()) if (key.startsWith(`${dayKey}|`)) n += 1
    return n
  }, [orderByBlock, dayKey])

  // The popup: Escape closes it, the page behind does not scroll, and focus
  // lands inside the dialog.
  useEffect(() => {
    if (!orderPanel) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOrderPanel(null)
    }
    window.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialogRef.current?.focus()
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [orderPanel])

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

  // The board belongs to the day on screen: while another day loads, the
  // previous day's blocks are never shown under the new date.
  const board = slotBoard !== null && slotBoard.date === dayKey ? slotBoard : null
  const boardSports = board?.sports ?? []
  // A stale slug (the owner edited the sports list while this page was
  // open) falls back to every sport, never an empty board.
  const activeSport = sportFilter !== 'all' && sports.some((s) => s.slug === sportFilter) ? sportFilter : 'all'
  const visibleSports = activeSport === 'all' ? boardSports : boardSports.filter((s) => s.slug === activeSport)
  const boardHasSlots = visibleSports.some((s) => s.courts.some((c) => c.slots.length > 0))

  const openSlot = (court: DayCourt, slot: DaySlot) => {
    setOrderPanel({
      courtName: court.name,
      start: slot.start,
      end: slot.end,
      order: orderByBlock.get(`${dayKey}|${court.id}|${slot.start}`) ?? null,
    })
  }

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

                {/* Two reads of one day: its orders - the calendar's job,
                    first - and the live slot board one tap away. On the
                    slot board a sport filter sits beside the tabs. */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                  <div
                    className="inline-flex flex-wrap items-center gap-1 rounded-2xl bg-black/20 p-1 ring-1 ring-white/10"
                    role="group"
                    aria-label={copy.calendarHeading}
                  >
                    <button
                      type="button"
                      aria-pressed={dayTab === 'orders'}
                      onClick={() => setDayTab('orders')}
                      className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-3.5 text-[12px] font-extrabold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red ${
                        dayTab === 'orders'
                          ? 'bg-red text-white shadow-[0_8px_22px_rgba(220,38,38,0.35)]'
                          : 'text-white/55 hover:bg-white/[0.05] hover:text-white'
                      }`}
                    >
                      <span className="capitalize">{copy.dayOrdersLabel}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-black tabular-nums ${
                          dayTab === 'orders' ? 'bg-black/25 text-white' : 'bg-white/[0.07] text-white/50'
                        }`}
                      >
                        {selectedDay.orders.length}
                      </span>
                    </button>
                    <button
                      type="button"
                      aria-pressed={dayTab === 'slots'}
                      onClick={() => setDayTab('slots')}
                      className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-3.5 text-[12px] font-extrabold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red ${
                        dayTab === 'slots'
                          ? 'bg-red text-white shadow-[0_8px_22px_rgba(220,38,38,0.35)]'
                          : 'text-white/55 hover:bg-white/[0.05] hover:text-white'
                      }`}
                    >
                      <span className="capitalize">{copy.slotsLabel}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[10px] font-black tabular-nums ${
                          dayTab === 'slots' ? 'bg-black/25 text-white' : 'bg-white/[0.07] text-white/50'
                        }`}
                      >
                        {dayBookedCount} {copy.slots.booked}
                      </span>
                    </button>
                  </div>

                  {dayTab === 'slots' && sports.length > 1 && (
                    <div
                      className="inline-flex flex-wrap items-center gap-1 rounded-2xl bg-black/20 p-1 ring-1 ring-white/10"
                      role="group"
                      aria-label={copy.sportLabel}
                    >
                      <button
                        type="button"
                        aria-pressed={activeSport === 'all'}
                        onClick={() => setSportFilter('all')}
                        className={sportChipClass(activeSport === 'all')}
                      >
                        {copy.allSportsLabel}
                      </button>
                      {sports.map((s) => (
                        <button
                          key={s.slug}
                          type="button"
                          aria-pressed={activeSport === s.slug}
                          onClick={() => setSportFilter(s.slug)}
                          className={sportChipClass(activeSport === s.slug)}
                        >
                          {s.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* The live slot board of the day: every court, every block,
                    with its state on the tile. One language with the
                    Super-Admin grid: colour plus a word, never colour alone. */}
                {dayTab === 'slots' ? (
                <div className="mt-4 rounded-2xl bg-white/[0.02] p-3.5 ring-1 ring-white/10 sm:p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-[14px] font-extrabold text-white">{copy.slots.heading}</h3>
                      <p className="mt-0.5 text-[11px] font-semibold leading-snug text-white/45">{copy.slots.body}</p>
                    </div>
                    {board?.failed && (
                      <button
                        type="button"
                        onClick={() => setSlotReload((n) => n + 1)}
                        className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl bg-white/[0.05] px-3 text-[11px] font-extrabold text-white/75 ring-1 ring-white/10 transition-all hover:bg-white/[0.09] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
                      >
                        <RefreshCw aria-hidden className="h-3.5 w-3.5" />
                        {copy.slots.retry}
                      </button>
                    )}
                  </div>

                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    {(
                      [
                        ['free', copy.slots.free],
                        ['peak', copy.slots.peak],
                        ['special', copy.slots.special],
                        ['booked', copy.slots.booked],
                        ['held', copy.slots.held],
                        ['passed', copy.slots.passed],
                        ['closed', copy.slots.closed],
                      ] as Array<[DayToneKey, string]>
                    ).map(([key, text]) => (
                      <span
                        key={key}
                        className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.03] px-2 py-0.5 text-[10px] font-extrabold text-white/60 ring-1 ring-white/10"
                      >
                        <span
                          aria-hidden
                          className={`relative inline-block h-2.5 w-2.5 shrink-0 overflow-hidden rounded-[2px] ring-1 ${daySlotTone[key].tile}`}
                        >
                          <span className={`absolute inset-y-0 left-0 w-1 ${daySlotTone[key].bar}`} />
                        </span>
                        {text}
                      </span>
                    ))}
                  </div>

                  {(slotLoading || board === null) && (
                    <p className="mt-3 rounded-xl bg-white/[0.02] px-3 py-2.5 text-[11px] font-bold text-white/50 ring-1 ring-white/[0.07]">
                      {copy.slots.loading}
                    </p>
                  )}

                  {!slotLoading && board?.failed && (
                    <p
                      role="alert"
                      className="mt-3 rounded-xl bg-red/10 px-3 py-2.5 text-[11px] font-bold text-red-200 ring-1 ring-red/40"
                    >
                      {copy.slots.failed}
                    </p>
                  )}

                  {!slotLoading && board !== null && !board.failed && !boardHasSlots && (
                    <p className="mt-3 rounded-xl bg-white/[0.02] px-3 py-2.5 text-[11px] font-semibold text-white/40 ring-1 ring-white/[0.07]">
                      {copy.slots.empty}
                    </p>
                  )}

                  {board !== null && !board.failed && boardHasSlots && (
                    <div className="mt-1">
                      {visibleSports.map((sport) => {
                        const courts = sport.courts.filter((c) => c.slots.length > 0)
                        if (courts.length === 0) return null
                        return (
                          <div key={sport.slug} className="mt-3">
                            <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-blue-200/70">
                              {sport.name}
                            </p>
                            {courts.map((court) => {
                              const allClosed = court.slots.every((s) => s.status === 'closed')
                              return (
                                <div
                                  key={court.id}
                                  className="mt-2 rounded-xl bg-white/[0.02] p-2.5 ring-1 ring-white/[0.07]"
                                >
                                  <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                                    <p className="min-w-0 truncate text-[12px] font-extrabold text-white">{court.name}</p>
                                    <p className="shrink-0 text-[10px] font-bold tabular-nums text-white/40">
                                      {court.slots.length} × {court.slotLengthMinutes} min
                                    </p>
                                  </div>
                                  {allClosed && (
                                    <p className="mt-1.5 rounded-lg bg-slate-500/10 px-2.5 py-1.5 text-[10px] font-bold text-slate-200 ring-1 ring-slate-400/25">
                                      {copy.slots.closed}
                                      {court.slots[0]?.note ? ` · ${court.slots[0].note}` : ''}
                                    </p>
                                  )}
                                  <ul className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3 xl:grid-cols-4">
                                    {court.slots.map((s) => {
                                      // The page's own sales are the booked
                                      // truth: the player availability API
                                      // ranks "past" over "booked", so a sold
                                      // block that already started would read
                                      // as only passed. The order wins here.
                                      const booked = orderByBlock.has(`${dayKey}|${court.id}|${s.start}`)
                                      const elapsed = isSlotElapsed(dayKey, s.start)
                                      // State first, price last: a sold or shut
                                      // block must never read like a free one.
                                      const state = slotDisplayState({
                                        closed: s.status === 'closed',
                                        taken: booked,
                                        held: s.status === 'held',
                                        elapsed,
                                      })
                                      const tone =
                                        state === 'free'
                                          ? s.special
                                            ? daySlotTone.special
                                            : s.peak
                                              ? daySlotTone.peak
                                              : daySlotTone.free
                                          : daySlotTone[state]
                                      const badge =
                                        state === 'booked'
                                          ? copy.slots.booked
                                          : state === 'held'
                                            ? copy.slots.held
                                            : state === 'passed'
                                              ? copy.slots.passed
                                              : null
                                      const titleText =
                                        state === 'closed'
                                          ? s.note ?? copy.slots.closed
                                          : state === 'passed'
                                            ? copy.slots.passed
                                            : undefined
                                      const inner = (
                                        <>
                                          <span
                                            aria-hidden
                                            className={`absolute inset-y-0 left-0 w-1 rounded-l-[inherit] ${tone.bar}`}
                                          />
                                          <p className="text-[12px] font-extrabold tabular-nums text-white">
                                            {s.start}–{s.end}
                                          </p>
                                          {state === 'closed' ? (
                                            <p className="mt-0.5 text-[11px] font-bold text-slate-300">
                                              <span className="text-[9px] font-extrabold uppercase tracking-wide">
                                                · {copy.slots.closed}
                                              </span>
                                              {s.note && (
                                                <span className="mt-0.5 block truncate text-[10px] font-semibold text-slate-400">
                                                  {s.note}
                                                </span>
                                              )}
                                            </p>
                                          ) : (
                                            <>
                                              <p className="mt-0.5 text-[11px] font-bold tabular-nums text-white/70">
                                                {inr(s.pricePaise)}
                                                {s.special && (
                                                  <span className="ml-1.5 text-[9px] font-extrabold uppercase tracking-wide text-violet-200">
                                                    · {copy.slots.special}
                                                  </span>
                                                )}
                                                {!s.special && s.peak && (
                                                  <span className="ml-1.5 text-[9px] font-extrabold uppercase tracking-wide text-fuchsia-200">
                                                    · {copy.slots.peak}
                                                  </span>
                                                )}
                                              </p>
                                              {badge && (
                                                <p
                                                  className={`mt-0.5 text-[9px] font-extrabold uppercase tracking-[0.14em] ${tone.ink}`}
                                                >
                                                  {badge}
                                                </p>
                                              )}
                                            </>
                                          )}
                                        </>
                                      )
                                      // A booked block opens the sale behind it.
                                      if (booked) {
                                        return (
                                          <li key={s.start}>
                                            <button
                                              suppressHydrationWarning
                                              type="button"
                                              onClick={() => openSlot(court, s)}
                                              aria-label={`${court.name} ${s.start} ${copy.slots.booked}`}
                                              className={`relative min-h-[54px] w-full rounded-xl py-1.5 pl-3 pr-2.5 text-left ring-1 transition-all hover:scale-[1.01] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99] ${tone.tile}`}
                                            >
                                              {inner}
                                            </button>
                                          </li>
                                        )
                                      }
                                      return (
                                        <li
                                          key={s.start}
                                          title={titleText}
                                          className={`relative rounded-xl py-1.5 pl-3 pr-2.5 ring-1 ${tone.tile}`}
                                        >
                                          {inner}
                                        </li>
                                      )
                                    })}
                                  </ul>
                                </div>
                              )
                            })}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
                ) : (
                  <>
                <div id="week-orders" className="mt-4 grid gap-2.5 xl:grid-cols-2">
                  {day.total === 0 ? (
                    <p className="rounded-2xl bg-white/[0.02] px-4 py-8 text-center text-[12px] font-semibold text-white/35 xl:col-span-2">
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
                  </>
                )}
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

            <div id="pending-orders" className="mt-4 grid gap-2.5 xl:grid-cols-2">
              {owedPage.total === 0 ? (
                <p className="rounded-2xl bg-white/[0.02] px-4 py-8 text-center text-[12px] font-semibold text-white/35 xl:col-span-2">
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

      {/* The order behind a booked block: read-only, instant (the sale is
          already on this page), and dismissible every way staff expect. */}
      {orderPanel !== null && (
        <div
          ref={dialogRef}
          tabIndex={-1}
          className="fixed inset-0 z-[80] flex items-end justify-center outline-none sm:items-center sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={copy.slots.orderTitle}
        >
          <span aria-hidden className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={closeOrder} />
          <div className="safe-bottom relative max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-t-[24px] bg-[#0a1735] p-5 ring-1 ring-white/15 sm:rounded-[24px]">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-white/45">
              {copy.slots.orderTitle}
            </p>
            <p className="mt-1 text-xl font-black tracking-tight text-white tabular-nums">
              {orderPanel.courtName} · {orderPanel.start}–{orderPanel.end}
            </p>

            {orderPanel.order === null ? (
              <p className="mt-3 rounded-2xl bg-white/[0.03] px-4 py-3 text-sm font-bold text-white/60 ring-1 ring-white/10">
                {copy.slots.orderEmpty}
              </p>
            ) : (
              <SlotOrderDetails order={orderPanel.order} copy={copy.slots} />
            )}

            <div className="mt-4 grid gap-2">
              {orderPanel.order?.orderId && (
                <Link
                  href={`/admin/orders/${orderPanel.order.orderId}`}
                  className="flex min-h-[52px] items-center justify-center rounded-2xl bg-red px-5 text-[15px] font-black text-white transition-all hover:brightness-110 active:scale-[0.99]"
                >
                  {copy.slots.orderReceipt}
                </Link>
              )}
              <button
                suppressHydrationWarning
                type="button"
                onClick={closeOrder}
                className="flex min-h-[52px] w-full items-center justify-center rounded-2xl bg-white/[0.06] px-5 text-[15px] font-extrabold text-white ring-1 ring-white/15 transition-all hover:bg-white/[0.1] active:scale-[0.99]"
              >
                {copy.slots.orderClose}
              </button>
            </div>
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
