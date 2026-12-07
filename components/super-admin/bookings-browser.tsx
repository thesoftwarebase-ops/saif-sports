'use client'

/*
 * Staff bookings browser: the whole room is one client island. Month
 * moves, day picks, tabs, and pages fetch JSON and repaint in place —
 * no full reloads, ever. The URL still tracks state (history swap, no
 * server round trip) so any view stays shareable. First paint arrives
 * server-rendered from the page; every movement after is local.
 */

import Link from 'next/link'
import { Search, X, CircleCheck, Clock, Undo2, Wallet, Phone, Hash, ChevronRight, Store, CirclePlus } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { authedFetch } from '@/components/lib/authed-fetch'
import { CancelOrderButton } from '@/components/super-admin/cancel-order-button'
import { groupInItems } from '@/lib/money-groups.js'
import { venueToday } from '@/lib/venue-time.js'

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

type StatusFilter = 'all' | 'ongoing' | 'paid' | 'pending' | 'cancelled' | 'refund-done'

// Every status the console can show. A role that only owns the live
// orders (the Admin: BRIEF 7.1 "Ongoing Orders / Pending Payments") passes
// a shorter list, so the forever history stays out of its reach.
const ALL_TABS: readonly StatusFilter[] = [
  'all',
  'ongoing',
  'paid',
  'pending',
  'cancelled',
  'refund-done',
]

interface StatusCounts {
  all: number
  ongoing: number
  paid: number
  pending: number
  cancelled: number
  refundDone: number
}

const ZERO_COUNTS: StatusCounts = { all: 0, ongoing: 0, paid: 0, pending: 0, cancelled: 0, refundDone: 0 }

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
  orderId: string | null
  shut: boolean
}

// One card = one ORDER (a sale). Every slot of that sale lives inside
// the order, never as a card of its own.
export interface BrowserOrder {
  id: string
  source: 'app' | 'counter'
  customerName: string
  playerName: string
  avatar: string | null
  userPhone: string
  sportSlug: string
  sportName: string
  date: string
  mode: string
  method: string | null
  createdAt: string
  status: string
  slots: number
  liveSlots: number
  slotTimes: string[]
  total: number
  paid: number
  due: number
  balance: number
  charges: number
  chargeLines: Array<{ id: string; label: string; amountPaise: number; status: string; paymentMode: string; onOrder: boolean; slotLive: boolean }>
  refunds: Array<{ amountPaise: number; method: string; note: string; recordedBy: string; createdAt: string }>
  refundTotal: number
}

export interface BrowserCopy {
  calendarLabel: string
  prevMonthLabel: string
  nextMonthLabel: string
  prevYearLabel: string
  nextYearLabel: string
  pickerLabel: string
  tabOngoingLabel: string
  tabCompletedLabel: string
  allLabel: string
  filterLabel: string
  emptyLabel: string
  emptyFilterLabel: string
  loadFailedLabel: string
  pendingLabel: string
  paidLabel: string
  cancelledLabel: string
  refundDoneLabel: string
  prevPageLabel: string
  nextPageLabel: string
  loadingLabel: string
  searchLabel: string
  searchPlaceholder: string
  clearLabel: string
  collapseLabel: string
  expandLabel: string
  orderExpandLabel: string
  orderCollapseLabel: string
  orderCounterLabel: string
  orderSlotsLabel: string
  orderFinalDueLabel: string
  orderChargesLabel: string
  chargesClosedLabel: string
  chargesClosedNote: string
  orderRefundLabel: string
  orderTotalLabel: string
  truncatedLabel: string
  orderBalanceLabel: string
  orderOpenLabel: string
  cashLabel: string
  gpayLabel: string
  onlineLabel: string
  orderCancelLabel: string
  orderCancelBody: string
  orderCancelledTitle: string
  orderYesLabel: string
  orderNoLabel: string
  orderFailedLabel: string
  orderReasonLabel: string
  orderReasonPlaceholder: string
  yearLabel: string
  chargesTitle: string
  paidRowLabel: string
  dueLabel: string
  shutLabel: string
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
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return (parts[0] ?? '').slice(0, 1).toUpperCase()
  const first = (parts[0] ?? '').slice(0, 1)
  const last = (parts[parts.length - 1] ?? '').slice(0, 1)
  return `${first}${last}`.toUpperCase()
}

function dayParts(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(y!, m! - 1, d!)
  return {
    day: String(dt.getDate()),
    mon: dt.toLocaleDateString('en-GB', { month: 'short' }),
    wkd: dt.toLocaleDateString('en-GB', { weekday: 'short' }),
  }
}

function todayIso() {
  const n = new Date()
  return isoDay(n.getFullYear(), n.getMonth(), n.getDate())
}

export function BookingsBrowser({
  initial,
  copy,
  basePath = '/super-admin',
  tabs = ALL_TABS,
}: {
  initial: {
    year: number
    month: number
    date: string | null
    status: StatusFilter
    query: string
    items: BrowserOrder[]
    total: number
    pages: number
    page: number
    counts: StatusCounts
    dots: Record<string, { active: number; completed: number }>
    truncated: boolean
  }
  copy: BrowserCopy
  basePath?: string
  tabs?: readonly StatusFilter[]
}) {
  const [ym, setYm] = useState({ y: initial.year, m: initial.month })
  const [date, setDate] = useState<string | null>(initial.date)
  const [status, setStatus] = useState<StatusFilter>(initial.status)
  const [query, setQuery] = useState(initial.query)
  const [term, setTerm] = useState(initial.query.trim())
  const [pageNum, setPageNum] = useState(initial.page)
  const [rows, setRows] = useState<BrowserOrder[]>(initial.items)
  const [total, setTotal] = useState(initial.total)
  const [pages, setPages] = useState(initial.pages)
  const [counts, setCounts] = useState<StatusCounts>(initial.counts)
  const [dots, setDots] = useState(initial.dots)
  const [truncated, setTruncated] = useState(initial.truncated)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [pickerView, setPickerView] = useState<'months' | 'years'>('months')
  const [calOpen, setCalOpen] = useState(!initial.date)
  const [loadingRows, setLoadingRows] = useState(false)
  const [loadingCal, setLoadingCal] = useState(false)
  const [failed, setFailed] = useState(false)
  const reqId = useRef(0)
  const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`

  const syncUrl = useCallback((y: number, m: number, d: string | null, s: StatusFilter, search: string) => {
    try {
      const q = new URLSearchParams()
      q.set('month', `${y}-${String(m + 1).padStart(2, '0')}`)
      if (d) q.set('date', d)
      if (s !== 'ongoing') q.set('status', s)
      if (search) q.set('q', search)
      window.history.replaceState(null, '', `${basePath}/bookings?${q.toString()}`)
    } catch {
      // Shareability is decoration; the view already moved.
    }
  }, [basePath])

  const loadRows = useCallback(
    async (d: string | null, s: StatusFilter, p: number, search: string) => {
      if (!d && !search) {
        setRows([])
        setTotal(0)
        setPages(1)
        setCounts(ZERO_COUNTS)
        return
      }
      const id = ++reqId.current
      setLoadingRows(true)
      setFailed(false)
      try {
        const q = new URLSearchParams()
        if (d) q.set('date', d)
        q.set('status', s)
        q.set('page', String(p))
        if (search) q.set('q', search)
        const res = await authedFetch(`/api/super-admin/orders?${q.toString()}`, { session: true })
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
        setTruncated(data.truncated === true)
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

  // A sale made at the counter (the Admin's own booking sheet) asks the
  // list to reload, so the new order is on screen at once.
  useEffect(() => {
    const bump = () => {
      if (!date) return
      void loadRows(date, status, pageNum, term)
    }
    try {
      window.addEventListener('saif-bookings-changed', bump)
    } catch {
      // Non-browser render: no events.
    }
    return () => {
      try {
        window.removeEventListener('saif-bookings-changed', bump)
      } catch {
        // Already gone.
      }
    }
  }, [date, status, pageNum, term, loadRows])

  const moveMonth = (y: number, m: number) => {
    setYm({ y, m })
    setPickerOpen(false)
    syncUrl(y, m, date, status, term)
    void loadMonth(y, m)
  }

  const pickDate = (d: string) => {
    setDate(d)
    setTerm('')
    setQuery('')
    setCalOpen(false)
    setPickerOpen(false)
    // A past day has nothing ongoing - show what that day does have
    // instead of an empty list.
    const next =
      status === 'ongoing' && d < venueToday()
        ? tabs.includes('paid')
          ? 'paid'
          : tabs.includes('all')
            ? 'all'
            : 'pending'
        : status
    if (next !== status) setStatus(next)
    syncUrl(ym.y, ym.m, d, next, '')
    void loadRows(d, next, 1, '')
  }

  const switchStatus = (next: StatusFilter) => {
    setStatus(next)
    setRows([])
    setTotal(0)
    setPages(1)
    setTruncated(false)
    setPageNum(1)
    syncUrl(ym.y, ym.m, date, next, term)
    void loadRows(date, next, 1, term)
  }

  const goPage = (p: number) => {
    syncUrl(ym.y, ym.m, date, status, term)
    void loadRows(date, status, p, term)
    try {
      document.getElementById('booking-rows')?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    } catch {
      // Scroll is decoration.
    }
  }

  const submitSearch = (e?: { preventDefault?: () => void }) => {
    e?.preventDefault?.()
    // A counter search is a name or the last digits of the phone — keep
    // the term as typed (letters and digits), only tidy the spaces. One
    // digit or one letter is enough to start.
    const next = query.trim().replace(/\s+/g, ' ')
    if (next.length === 0) return
    setTerm(next)
    setQuery(next)
    setDate(null)
    // Drop the old view at once: showing last day's rows while a new
    // search loads reads as a glitch.
    setRows([])
    setTotal(0)
    setPages(1)
    setCounts(ZERO_COUNTS)
    setTruncated(false)
    setPageNum(1)
    syncUrl(ym.y, ym.m, null, status, next)
    void loadRows(null, status, 1, next)
  }

  const clearSearch = () => {
    // Clearing a live search returns to today's day view (the search
    // had cleared the date); clearing unsubmitted text just restores
    // the day already on screen. The calendar follows to that month.
    const back = term ? todayIso() : date
    const [backYear, backMonth] = back ? back.split('-').map(Number) : []
    const y = backYear ?? ym.y
    const m = backMonth ? backMonth - 1 : ym.m
    if (term) setYm({ y, m })
    setQuery('')
    setTerm('')
    setDate(back)
    setRows([])
    setTotal(0)
    setPages(1)
    setCounts(ZERO_COUNTS)
    setTruncated(false)
    setPageNum(1)
    syncUrl(y, m, back, status, '')
    void loadRows(back, status, 1, '')
  }

  const leadBlanks = (new Date(ym.y, ym.m, 1).getDay() + 6) % 7
  const daysInMonth = new Date(ym.y, ym.m + 1, 0).getDate()
  const today = todayIso()
  const pageNums = [...new Set([1, pages, pageNum - 1, pageNum, pageNum + 1])]
    .filter((n) => n >= 1 && n <= pages)
    .sort((a, b) => a - b)
  const dimmed = loadingRows || loadingCal

  const renderAvatar = (name: string, avatar: string | null, status: string) => {
    const dot =
      status === 'paid'
        ? 'bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.85)]'
        : status === 'pending'
          ? 'bg-red shadow-[0_0_12px_rgba(248,113,113,0.85)]'
          : status === 'refund-done'
            ? 'bg-teal-300 shadow-[0_0_12px_rgba(94,234,212,0.75)]'
            : 'bg-white/40'
    return (
      <span className="relative shrink-0">
        {avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={avatar}
            alt=""
            aria-hidden
            className="h-[52px] w-[52px] rounded-2xl object-cover shadow-[0_10px_24px_-14px_rgba(0,0,0,0.9)] ring-1 ring-white/20 sm:h-[60px] sm:w-[60px]"
          />
        ) : (
          <span
            aria-hidden
            className="flex h-[52px] w-[52px] items-center justify-center rounded-2xl bg-gradient-to-br from-red/35 via-white/[0.09] to-white/[0.02] text-[20px] font-black tracking-tight text-white shadow-[0_10px_24px_-14px_rgba(0,0,0,0.9)] ring-1 ring-white/20 sm:h-[60px] sm:w-[60px] sm:text-[22px]"
          >
            {initials(name)}
          </span>
        )}
        <span
          aria-hidden
          className={`absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full ring-2 ring-[#0b1730] ${dot}`}
        />
      </span>
    )
  }

  const renderStatusPill = (status: string | null) => {
    const base =
      'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[10px] font-black uppercase tracking-[0.1em] ring-1 backdrop-blur-sm'
    if (status === 'paid') {
      return (
        <span className={`${base} bg-emerald-400/[0.09] text-emerald-200 ring-emerald-400/25 shadow-[0_0_22px_-8px_rgba(52,211,153,0.6)]`}>
          <CircleCheck aria-hidden className="h-3.5 w-3.5" />
          {copy.paidLabel}
        </span>
      )
    }
    if (status === 'pending') {
      return (
        <span className={`${base} bg-red/[0.09] text-red-200 ring-red/30 shadow-[0_0_22px_-8px_rgba(248,113,113,0.6)]`}>
          <Clock aria-hidden className="h-3.5 w-3.5" />
          {copy.pendingLabel}
        </span>
      )
    }
    if (status === 'refund-done') {
      return (
        <span className={`${base} bg-teal-400/[0.08] text-teal-100 ring-teal-300/25`}>
          <Undo2 aria-hidden className="h-3.5 w-3.5" />
          {copy.refundDoneLabel}
        </span>
      )
    }
    if (status === 'cancelled') {
      return (
        <span className={`${base} bg-white/[0.045] text-white/45 ring-white/10`}>
          <X aria-hidden className="h-3.5 w-3.5" />
          {copy.cancelledLabel}
        </span>
      )
    }
    return <span className="shrink-0 text-[10px] font-extrabold uppercase tracking-wide text-white/25">—</span>
  }

  // One card per ORDER — a sale. Read top to bottom: the day, who, what
  // was sold, the slots, any extras/refunds, then the money and the one
  // action. Same fields as before, only arranged.
  const renderOrderCard = (o: BrowserOrder) => {
    const live = o.status === 'paid' || o.status === 'pending'
    const methodLabel =
      o.method === 'cash' ? copy.cashLabel : o.method === 'gpay' ? copy.gpayLabel : o.method ? copy.onlineLabel : null
    const day = dayParts(o.date)
    const accent =
      o.status === 'paid'
        ? 'via-emerald-400/60'
        : o.status === 'pending'
          ? 'via-red/70'
          : o.status === 'refund-done'
            ? 'via-teal-300/50'
            : 'via-white/15'
    const glow =
      o.status === 'paid'
        ? 'bg-emerald-400/[0.07]'
        : o.status === 'pending'
          ? 'bg-red/[0.08]'
          : o.status === 'refund-done'
            ? 'bg-teal-300/[0.05]'
            : 'bg-white/[0.025]'
    const barTone = !live
      ? 'from-white/25 to-white/15'
      : o.due > 0
        ? o.paid > 0
          ? 'from-amber-500 to-amber-300'
          : 'from-red/80 to-red/50'
        : 'from-emerald-500 to-emerald-300'
    const slotsShown = o.slotTimes.slice(0, 6)
    const slotsMore = o.slotTimes.length - slotsShown.length
    const chargesTotal = o.chargeLines.reduce((n, c) => n + c.amountPaise, 0)
    const chargeIsClosed = (c: BrowserOrder['chargeLines'][number]) =>
      c.status !== 'paid' && !(c.onOrder ? live : c.slotLive)
    const closedCharges = o.chargeLines.filter(chargeIsClosed)
    // Money still owed counts against the bar: an order whose slots are
    // paid but that still carries an open extra charge is not 100% paid.
    const openChargesDue = o.chargeLines
      .filter((c) => c.status === 'pending' && !chargeIsClosed(c))
      .reduce((n, c) => n + c.amountPaise, 0)
    const moneyTotal = o.total + openChargesDue
    const paidPct = moneyTotal > 0 ? Math.max(0, Math.min(100, Math.round((o.paid / moneyTotal) * 100))) : 0
    return (
      <li
        key={o.id}
        className="group relative overflow-hidden rounded-2xl border border-white/[0.09] bg-[linear-gradient(155deg,rgba(22,40,82,0.7),rgba(8,19,42,0.92))] shadow-[0_24px_60px_-40px_rgba(0,0,0,1)] transition-all duration-300 hover:-translate-y-0.5 hover:border-white/[0.18] hover:shadow-[0_30px_70px_-36px_rgba(0,0,0,1)] motion-reduce:transition-none motion-reduce:hover:translate-y-0"
      >
        <span
          aria-hidden
          className={`pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent ${accent} to-transparent`}
        />
        <span
          aria-hidden
          className={`pointer-events-none absolute -right-16 -top-24 h-44 w-44 rounded-full blur-[70px] ${glow}`}
        />
        <div className="relative p-4 sm:p-5">
          <div className="flex items-center gap-2.5 sm:gap-3.5">
            {/* The day, at a glance. */}
            <div className="flex h-[50px] w-[44px] shrink-0 flex-col items-center justify-center rounded-xl bg-white/[0.045] shadow-[0_8px_18px_-12px_rgba(0,0,0,0.9)] ring-1 ring-white/10 sm:h-[56px] sm:w-[50px]">
              <span className="text-[9px] font-black uppercase tracking-[0.18em] text-red-200/80 sm:text-[10px]">{day.mon}</span>
              <span className="mt-0.5 text-[19px] font-black leading-none text-white tabular-nums sm:text-[22px]">{day.day}</span>
              <span className="mt-0.5 text-[8px] font-bold uppercase tracking-[0.14em] text-white/25 sm:text-[9px]">{day.wkd}</span>
            </div>

            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2.5 sm:flex-nowrap sm:gap-3">
              {renderAvatar(o.playerName || o.customerName, o.avatar, o.status)}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <p className="min-w-0 truncate text-[15px] font-black tracking-tight text-white sm:text-[16px]">
                    {o.playerName || o.customerName}
                  </p>
                  {o.source === 'counter' && (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-sky-400/[0.08] px-1.5 py-0.5 text-[9px] font-black uppercase tracking-[0.12em] text-sky-200 ring-1 ring-sky-400/20">
                      <Store aria-hidden className="h-2.5 w-2.5" />
                      {copy.orderCounterLabel}
                    </span>
                  )}
                </div>
                <p className="mt-1 flex min-w-0 items-center gap-1 text-[11px] font-medium text-white/40">
                  <Phone aria-hidden className="h-3 w-3 shrink-0 text-white/25" />
                  <span className="truncate tabular-nums">{o.userPhone}</span>
                </p>
              </div>
              <div className="hidden shrink-0 sm:block">{renderStatusPill(o.status)}</div>
            </div>
          </div>

          {/* What was sold. */}
          <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[11px] font-semibold text-white/45 sm:text-[12px]">
            <span className="sm:hidden">{renderStatusPill(o.status)}</span>
            <span className="font-bold text-white/75">{o.sportName}</span>
            <span aria-hidden className="h-1 w-1 rounded-full bg-white/20" />
            <span>
              {o.slots} {copy.orderSlotsLabel}
            </span>
            {methodLabel && (
              <>
                <span aria-hidden className="h-1 w-1 rounded-full bg-white/20" />
                <span className="inline-flex items-center gap-1">
                  <Wallet aria-hidden className="h-3 w-3 text-white/25" />
                  {methodLabel}
                </span>
              </>
            )}
            <span aria-hidden className="h-1 w-1 rounded-full bg-white/20" />
            <span className="inline-flex min-w-0 items-center gap-1 text-white/25">
              <Hash aria-hidden className="h-3 w-3 shrink-0" />
              <span className="max-w-[170px] truncate font-mono text-[10px] font-medium select-all" title={o.id}>
                {o.id}
              </span>
            </span>
          </div>

          {/* Every slot named. */}
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {slotsShown.map((t, i) => (
              <span
                key={`${t}-${i}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.045] px-2 py-1 text-[11px] font-semibold text-white/60 ring-1 ring-white/[0.06]"
              >
                <Clock aria-hidden className="h-3 w-3 text-white/25" />
                <span className="tabular-nums">{t}</span>
              </span>
            ))}
            {slotsMore > 0 && (
              <span className="inline-flex items-center rounded-lg bg-white/[0.03] px-2 py-1 text-[10px] font-black text-white/35 ring-1 ring-white/[0.06] tabular-nums">
                +{slotsMore}
              </span>
            )}
          </div>

          {/* Extras and refunds — every rupee named, never a sentence. */}
          {(o.chargeLines.length > 0 || o.refunds.length > 0) && (
            <div className={`mt-3 grid gap-2 ${o.chargeLines.length > 0 && o.refunds.length > 0 ? 'sm:grid-cols-2' : ''}`}>
              {o.chargeLines.length > 0 && (
                <div className="rounded-xl bg-violet-400/[0.045] px-3 py-2.5 ring-1 ring-violet-400/15">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-[9px] font-black uppercase tracking-[0.14em] text-violet-300/80 sm:text-[10px]">
                      <CirclePlus aria-hidden className="h-3 w-3" />
                      {copy.orderChargesLabel}
                    </p>
                    {chargesTotal > 0 && (
                      <p className="text-[11px] font-bold text-violet-100/70 tabular-nums">{inr(chargesTotal)}</p>
                    )}
                  </div>
                  <ul className="mt-1.5 space-y-1">
                    {o.chargeLines.map((c) => (
                      <li key={c.id} className="flex items-baseline justify-between gap-2 text-[11px] leading-snug">
                        <span className="min-w-0 truncate text-violet-100/75">{c.label}</span>
                        <span className="flex shrink-0 items-baseline gap-1.5">
                          <span className="text-violet-100/60 tabular-nums">{inr(c.amountPaise)}</span>
                          <span
                            className={`rounded px-1 py-px text-[8px] font-black uppercase tracking-wide ${
                              c.status === 'paid'
                                ? 'bg-emerald-400/10 text-emerald-300/90'
                                : chargeIsClosed(c)
                                  ? 'bg-white/[0.06] text-white/40'
                                  : 'bg-amber-400/10 text-amber-300/90'
                            }`}
                          >
                            {c.status === 'paid'
                              ? copy.paidLabel
                              : chargeIsClosed(c)
                                ? copy.chargesClosedLabel
                                : copy.pendingLabel}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                  {!live && closedCharges.length > 0 && (
                    <p className="mt-1.5 text-[10px] font-semibold leading-snug text-white/35">{copy.chargesClosedNote}</p>
                  )}
                </div>
              )}
              {o.refunds.length > 0 && (
                <div className="rounded-xl bg-teal-400/[0.04] px-3 py-2.5 ring-1 ring-teal-300/15">
                  <div className="flex items-center justify-between gap-2">
                    <p className="flex items-center gap-1.5 text-[9px] font-black uppercase tracking-[0.14em] text-teal-300/80 sm:text-[10px]">
                      <Undo2 aria-hidden className="h-3.5 w-3.5" />
                      {copy.orderRefundLabel}
                    </p>
                    <p className="text-[11px] font-bold text-teal-100/70 tabular-nums">{inr(o.refundTotal)}</p>
                  </div>
                  <ul className="mt-1.5 space-y-1">
                    {o.refunds.map((r, i) => (
                      <li key={`${r.createdAt}-${i}`} className="flex items-baseline justify-between gap-2 text-[11px] leading-snug">
                        <span className="min-w-0 truncate text-teal-100/70">
                          {r.method === 'gpay' ? copy.gpayLabel : copy.cashLabel}
                          {r.note ? ` — “${r.note}”` : ''}
                        </span>
                        <span className="shrink-0 text-teal-100/60 tabular-nums">{inr(r.amountPaise)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Money, then the action. */}
          <div className="mt-4 border-t border-white/[0.07] pt-4">
            <div className="flex flex-col gap-3.5 sm:flex-row sm:items-end sm:justify-between">
              <div className="min-w-0 flex-1 sm:max-w-[360px]">
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <p className="text-[9px] font-black uppercase tracking-[0.16em] text-white/30 sm:text-[10px]">
                      {copy.orderTotalLabel}
                    </p>
                    <p className="mt-1 text-[15px] font-extrabold leading-none text-white tabular-nums sm:text-[16px]">
                      {inr(o.total)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[9px] font-black uppercase tracking-[0.16em] text-white/30 sm:text-[10px]">
                      {copy.paidRowLabel}
                    </p>
                    <p className="mt-1 text-[15px] font-extrabold leading-none text-emerald-200/90 tabular-nums sm:text-[16px]">
                      {inr(o.paid)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[9px] font-black uppercase tracking-[0.16em] text-white/30 sm:text-[10px]">
                      {copy.orderFinalDueLabel}
                    </p>
                    <p
                      className={`mt-1 text-[15px] font-extrabold leading-none tabular-nums sm:text-[16px] ${
                        o.due > 0 ? 'text-red-300' : 'text-white/35'
                      }`}
                    >
                      {inr(o.due)}
                    </p>
                  </div>
                </div>
                <div className="mt-2.5 flex items-center gap-2" aria-hidden>
                  <span className="h-1 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                    <span className={`block h-full rounded-full bg-gradient-to-r ${barTone}`} style={{ width: `${paidPct}%` }} />
                  </span>
                  <span className="w-7 text-right text-[10px] font-bold tabular-nums text-white/25">{paidPct}%</span>
                </div>
              </div>
              <Link
                href={`${basePath}/orders/${o.id}`}
                className="group/link flex min-h-[44px] w-full shrink-0 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-b from-red to-[#b91c1c] px-5 text-[12px] font-black text-white shadow-[0_10px_24px_-12px_rgba(220,38,38,0.8)] ring-1 ring-white/10 transition-all hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 active:scale-[0.99] sm:w-auto"
              >
                {copy.orderOpenLabel}
                <ChevronRight aria-hidden className="h-4 w-4 transition-transform group-hover/link:translate-x-0.5" />
              </Link>
            </div>
            {live && o.paid > 0 && o.liveSlots > 0 && (
              <div className="mt-3">
                <CancelOrderButton
                  orderId={o.id}
                  count={o.liveSlots}
                  onDone={() => {
                    void loadRows(date, status, pageNum, term)
                  }}
                  copy={{
                    cancelLabel: copy.orderCancelLabel,
                    confirmBody: copy.orderCancelBody,
                    yesLabel: copy.orderYesLabel,
                    noLabel: copy.orderNoLabel,
                    doneTitle: copy.orderCancelledTitle,
                    failedLabel: copy.orderFailedLabel,
                    reasonLabel: copy.orderReasonLabel,
                    reasonPlaceholder: copy.orderReasonPlaceholder,
                  }}
                />
              </div>
            )}
          </div>
        </div>
      </li>
    )
  }

  return (
    <>
      <form
        onSubmit={submitSearch}
        role="search"
        aria-label={copy.searchLabel}
        className={`mt-5 flex items-center gap-2 rounded-full border bg-white/[0.02] py-1.5 pl-4 pr-1.5 transition-all focus-within:border-white/25 ${
          term ? 'border-red/50' : 'border-white/[0.08]'
        }`}
      >
        <Search aria-hidden className="h-[18px] w-[18px] shrink-0 text-white/40" />
        <label htmlFor="booking-search" className="sr-only">
          {copy.searchLabel}
        </label>
        <input
          id="booking-search"
          suppressHydrationWarning
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={copy.searchPlaceholder}
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          className="min-w-0 flex-1 bg-transparent text-[14px] font-bold text-white placeholder:text-white/30 focus:outline-none"
        />
        {query || term ? (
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

      {(date || term) && (
        <div
          className="mt-3.5 flex flex-wrap gap-1.5"
          role="tablist"
          aria-label={copy.filterLabel}
        >
          {(
            [
              { id: 'all', label: copy.allLabel, count: counts.all, dot: '' },
              { id: 'ongoing', label: copy.tabOngoingLabel, count: counts.ongoing, dot: '' },
              { id: 'paid', label: copy.paidLabel, count: counts.paid, dot: 'bg-emerald-400' },
              { id: 'pending', label: copy.pendingLabel, count: counts.pending, dot: 'bg-red' },
              { id: 'cancelled', label: copy.cancelledLabel, count: counts.cancelled, dot: 'bg-white/35' },
              { id: 'refund-done', label: copy.refundDoneLabel, count: counts.refundDone, dot: 'bg-teal-300' },
            ] as const
          )
            .filter((f) => tabs.includes(f.id))
            .map((f) => {
            const on = f.id === status
            return (
              <button
                key={f.id}
                suppressHydrationWarning
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => switchStatus(f.id)}
                className={`flex min-h-[44px] shrink-0 items-center gap-2 rounded-full px-3.5 text-[12px] font-extrabold ring-1 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.98] ${
                  on
                    ? 'bg-red text-white ring-red shadow-[0_8px_24px_-12px_rgba(220,38,38,0.9)]'
                    : 'bg-white/[0.03] text-white/55 ring-white/[0.08] hover:bg-white/[0.06] hover:text-white'
                }`}
              >
                {f.dot && <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${on ? 'bg-white/80' : f.dot}`} />}
                {f.label}
                <span
                  className={`rounded-full px-1.5 py-px text-[10px] font-extrabold tabular-nums ${
                    on ? 'bg-black/25 text-white' : 'bg-white/[0.05] text-white/45'
                  }`}
                >
                  {f.count}
                </span>
              </button>
            )
          })}
        </div>
      )}

      {!date && !term ? (
        <p className="mt-4 rounded-2xl bg-white/[0.03] px-4 py-3.5 text-center text-sm font-bold text-white/60 ring-1 ring-white/10">
          {copy.emptyLabel}
        </p>
      ) : failed ? (
        <p role="alert" className="mt-4 rounded-2xl bg-white/[0.03] px-4 py-3.5 text-center text-sm font-bold text-white/60 ring-1 ring-white/10">
          {copy.loadFailedLabel}
        </p>
      ) : loadingRows && rows.length === 0 ? (
        <p className="mt-4 rounded-2xl bg-white/[0.03] px-4 py-3.5 text-center text-sm font-bold text-white/60 ring-1 ring-white/10">
          {copy.loadingLabel}
        </p>
      ) : rows.length === 0 ? (
        <p className="mt-4 rounded-2xl bg-white/[0.03] px-4 py-3.5 text-center text-sm font-bold text-white/60 ring-1 ring-white/10">
          {status === 'all' || status === 'ongoing' ? copy.emptyLabel : copy.emptyFilterLabel}
        </p>
      ) : (
        <>
          <ul
            id="booking-rows"
            className={`mt-4 space-y-3 transition-opacity ${loadingRows ? 'opacity-60' : ''}`}
          >
            {truncated && (
              <li className="rounded-2xl border border-amber-400/20 bg-amber-400/[0.06] px-4 py-3 text-[12px] font-semibold leading-snug text-amber-200">
                {copy.truncatedLabel}
              </li>
            )}
            {rows.map((o) => renderOrderCard(o))}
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
