'use client'

/*
 * The Money board - the Super-Admin mirror of the Admin weekly calendar
 * (WeekBoard), wired to the venue's money truth.
 *
 * Two views, one board:
 *  - THIS MONTH - every date of the selected month as an Admin-style day
 *    card carrying the day's summary and tally state. Picking a day opens
 *    its money orders (grouped reconciliation lines) and the live slot
 *    board one tap away.
 *  - ALL PENDING - every order that still owes money, on any date.
 *
 * Everything here is read-only; every link stays under /super-admin.
 */

import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { CalendarDays, ChevronRight, Clock, RefreshCw } from 'lucide-react'
import { Pager } from '@/components/ui/pager'
import { SLOT_TONES, type SlotToneKey } from '@/components/ui/slot-tones'
import { authedFetch } from '@/components/lib/authed-fetch'
import { pageOf } from '@/lib/pagination.js'
import { slotDisplayState } from '@/lib/slot-state.js'
import { isSlotElapsed, VENUE_TIME_ZONE } from '@/lib/venue-time.js'

/** How many order cards one page of the board holds. */
const DAY_PAGE_SIZE = 8
const PENDING_PAGE_SIZE = 5

export interface MoneyTally {
  inOnline: number
  inCash: number
  inGpay: number
  inTotal: number
  inOpen: number
  inSettled: number
  outTotal: number
  outCash: number
  outGpay: number
  outCount: number
  expected: number
  expectedBooking: number
  expectedSettled: number
  owed: number
  owedShut: number
  owedShutCount: number
  refundsOwed: number
  refundsOwedCount: number
  failedCount: number
  failedTotal: number
  gap: number
  bookings: number
}

export interface MoneyLine {
  section: 'in' | 'out' | 'owed' | 'refundsOwed' | 'failed' | 'extras'
  method: 'online' | 'cash' | 'gpay' | null
  player: string
  phone: string
  bookingId: string
  avatar: string | null
  status: string | null
  bookingStatus?: string | null
  shut?: boolean
  slot: string
  orderId: string | null
  amount: number
  total: number
  paid: number
  balance: number
  openExtras: number
  totalDue: number
  firstHand: 'online' | 'cash' | 'gpay' | null
  note: string
  tag: string
  chargeLabel: string
  orderWide?: boolean
  chargeLive?: boolean
  extrasList: Array<{ label: string; amount: number }>
  recordedBy: string
  createdAt: string
  refundAmount: number
  refundMethod: 'online' | 'cash' | 'gpay' | null
  refundNote: string
  refundRecordedBy: string
}

export interface GapRow {
  bookingId: string
  player: string
  slot: string
  avatar: string | null
  amount: number
  payments?: number
}

export interface MoneyDaySummary {
  bookings: number
  inTotal: number
  inOnline: number
  inCash: number
  inGpay: number
  outTotal: number
  expected: number
  owed: number
  owedShut: number
  refundsOwed: number
  refundsOwedCount: number
  failedTotal: number
  failedCount: number
  gap: number
}

export interface MoneyMonthDay {
  gap: number
  refundsOwed: number
  refundsOwedCount: number
  status: 'matched' | 'owed' | 'gap' | null
  summary?: MoneyDaySummary
}

export interface WeekSlotBlock {
  id?: string
  courtId: string
  courtName: string
  date: string
  start: string
  end: string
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
  dateLabel?: string
}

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
  orderLoading: string
  orderFailed: string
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
  orderBooking: string
  orderClose: string
}

export interface MoneyBoardCopy {
  heading: string
  body: string
  calendarHeading: string
  calendarTitle: string
  calendarBody: string
  monthRangeLabel: string
  pendingHeading: string
  pendingTitle: string
  pendingBody: string
  pendingRangeLabel: string
  monthViewLabel: string
  pendingViewLabel: string
  refreshLabel: string
  pendingOrdersLabel: string
  pendingSlotsLabel: string
  pendingCollectedLabel: string
  pendingDueLabel: string
  pendingEmpty: string
  dayOrdersLabel: string
  dayBasisLabel: string
  slotsLabel: string
  sportLabel: string
  allSportsLabel: string
  extrasLabel: string
  outTitle: string
  failedTitle: string
  monthBoardTitle: string
  monthBoardBody: string
  prevMonthLabel: string
  nextMonthLabel: string
  prevYearLabel: string
  nextYearLabel: string
  todayLabel: string
  monthLoadingLabel: string
  monthFailedLabel: string
  retryLabel: string
  legendMatchedLabel: string
  legendOwedLabel: string
  legendGapLabel: string
  gapOverLabel: string
  gapUnderLabel: string
  dayFutureLabel: string
  dayEmptyLabel: string
  dayBookingsLabel: string
  dayInLabel: string
  dayOwedLabel: string
  consoleLinkLabel: string
  openDayLabel: string
  loadingLabel: string
  failedLabel: string
  slowDownLabel: string
  emptyLabel: string
  emptyBookingsLabel: string
  futureLabel: string
  noRowsLabel: string
  onlineLabel: string
  cashLabel: string
  gpayLabel: string
  paidLabel: string
  dueLabel: string
  totalLabel: string
  balanceLabel: string
  amountLabel: string
  phoneLabel: string
  slotLabel: string
  refundsOwedTitle: string
  extrasTitle: string
  owedShutLabel: string
  statusPaidLabel: string
  statusPendingLabel: string
  statusCancelledLabel: string
  statusRefundDoneLabel: string
  statusUnpaidLabel: string
  statusOwedLabel: string
  statusShutLabel: string
  statusFailedLabel: string
  statusNotPaidLabel: string
  paidAtLabel: string
  refundedAtLabel: string
  bookedOnLabel: string
  chargedAtLabel: string
  attemptedAtLabel: string
  paidByLabel: string
  refundedToLabel: string
  mixedLabel: string
  tableStatusLabel: string
  tableBookingLabel: string
  tableMethodLabel: string
  tableOrderLabel: string
  tableTimeLabel: string
  tableExtraChargeLabel: string
  tableNoteLabel: string
  orderWideLabel: string
  orderSlotsLabel: string
  refundAmountLabel: string
  refundNoteLabel: string
  paymentsLabel: string
  recordedByLabel: string
  settlesLabel: string
  openDetailLabel: string
  openOrderLabel: string
  openBookingLabel: string
  closeLabel: string
  pagerLabel: string
  pagerShowingLabel: string
  pagerOfLabel: string
  prevPageLabel: string
  nextPageLabel: string
  slots: DaySlotsCopy
}

const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`

const WEEKDAY_SHORT = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' })
const WEEKDAY_NARROW = new Intl.DateTimeFormat('en-GB', { weekday: 'narrow', timeZone: 'UTC' })
const MONTH_SHORT = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' })
const MONTH_LONG = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })

const dayNumOf = (iso: string) => String(Number(iso.slice(8, 10)))
const weekdayOf = (iso: string) => WEEKDAY_SHORT.format(new Date(`${iso}T00:00:00Z`))
const monthShortOf = (iso: string) => MONTH_SHORT.format(new Date(`${iso}T00:00:00Z`))
const longDate = (iso: string) => `${weekdayOf(iso)} · ${dayNumOf(iso)} ${MONTH_LONG.format(new Date(`${iso}T00:00:00Z`))}`

function monthCells(year: number, monthIdx: number) {
  const firstWd = new Date(Date.UTC(year, monthIdx, 1)).getUTCDay()
  const lead = (firstWd + 6) % 7
  const count = new Date(Date.UTC(year, monthIdx + 1, 0)).getUTCDate()
  const cells: Array<{ day: number; iso: string; weekend: boolean } | null> = []
  for (let i = 0; i < lead; i++) cells.push(null)
  for (let d = 1; d <= count; d++) {
    const wd = new Date(Date.UTC(year, monthIdx, d)).getUTCDay()
    cells.push({
      day: d,
      iso: `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      weekend: wd === 0 || wd === 6,
    })
  }
  return cells
}

function weekdayHeads() {
  return Array.from({ length: 7 }, (_, i) => WEEKDAY_NARROW.format(new Date(Date.UTC(2024, 0, 1 + i))))
}

function tallyTone(status: 'matched' | 'owed' | 'gap') {
  if (status === 'matched')
    return { dot: 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]', text: 'text-emerald-200' }
  if (status === 'owed')
    return { dot: 'bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.9)]', text: 'text-amber-200' }
  return { dot: 'bg-red shadow-[0_0_8px_rgba(220,38,38,0.9)]', text: 'text-red-200' }
}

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

type Method = 'online' | 'cash' | 'gpay'

function methodText(method: Method | null | undefined, copy: MoneyBoardCopy) {
  if (method === 'cash') return copy.cashLabel
  if (method === 'gpay') return copy.gpayLabel
  if (method === 'online') return copy.onlineLabel
  return '—'
}

function methodDot(method: Method | null | undefined) {
  if (method === 'cash') return 'bg-amber-300'
  if (method === 'gpay') return 'bg-violet-300'
  if (method === 'online') return 'bg-emerald-400'
  return 'bg-white/20'
}

function MethodMark({ method, copy }: { method: Method | null | undefined; copy: MoneyBoardCopy }) {
  if (!method) return <span className="text-white/25">—</span>
  return (
    <span className="inline-flex items-center gap-1.5 font-extrabold text-white/75">
      <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${methodDot(method)}`} />
      {methodText(method, copy)}
    </span>
  )
}

function statusPillText(status: string | null | undefined, copy: MoneyBoardCopy) {
  if (status === 'paid') return { text: copy.statusPaidLabel, cls: 'bg-emerald-400/10 text-emerald-200 ring-emerald-400/30' }
  if (status === 'pending') return { text: copy.statusPendingLabel, cls: 'bg-red/10 text-red-200 ring-red/30' }
  if (status === 'failed') return { text: copy.statusFailedLabel, cls: 'bg-red/10 text-red-200 ring-red/30' }
  if (status === 'refund-done')
    return { text: copy.statusRefundDoneLabel, cls: 'bg-teal-400/10 text-teal-100 ring-teal-300/40' }
  if (status === 'cancelled')
    return { text: copy.statusCancelledLabel, cls: 'bg-white/[0.05] text-white/45 ring-white/10' }
  return null
}

function StatusPill({ status, copy }: { status: string | null | undefined; copy: MoneyBoardCopy }) {
  const pill = statusPillText(status, copy)
  if (!pill) return null
  return (
    <span className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.12em] ring-1 ${pill.cls}`}>
      {pill.text}
    </span>
  )
}

function DetailRow({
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
      <span className="shrink-0 text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/45">{label}</span>
      <span
        className={`min-w-0 text-right text-[13px] font-bold text-white/85 ${
          wrap ? 'break-words' : 'truncate'
        } ${mono ? 'break-all font-mono text-[11px] text-white/70' : ''} ${tone ?? ''}`}
      >
        {value}
      </span>
    </li>
  )
}

function Pill({ pill }: { pill: { text: string; cls: string } | null }) {
  if (!pill) return null
  return (
    <span
      className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.1em] ring-1 ${pill.cls}`}
    >
      {pill.text}
    </span>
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

/* ================================================================ *
 * The day's money cards: one card per order (else per booking), built
 * from the same reconciliation lines the table used to show.
 * ================================================================ */

export interface MoneyCardModel {
  key: string
  orderId: string | null
  bookingId: string
  bookingIds: string[]
  player: string
  phone: string
  avatar: string | null
  sportName: string
  slotTimes: string[]
  status: string
  total: number
  paid: number
  balance: number
  openExtras: number
  due: number
  refundDone: number
  refundsOwed: number
  failedTotal: number
  failedCount: number
  extras: MoneyLine[]
  lines: MoneyLine[]
  createdAt: string
}

function slotPieces(slot: string) {
  return (slot || '')
    .split(' | ')
    .map((s) => s.trim())
    .filter(Boolean)
}

export function buildMoneyCards(lines: MoneyLine[]): MoneyCardModel[] {
  const groups = new Map<string, MoneyLine[]>()
  for (const l of lines) {
    const key = l.orderId ? `order:${l.orderId}` : `booking:${l.bookingId}`
    const list = groups.get(key)
    if (list) list.push(l)
    else groups.set(key, [l])
  }
  const cards: MoneyCardModel[] = []
  for (const [key, groupLines] of groups) {
    const first = groupLines[0] as MoneyLine
    const orderId = first.orderId ?? groupLines.find((l) => l.orderId)?.orderId ?? null
    const bookingIds: string[] = []
    const reps = new Map<string, MoneyLine>()
    const bookingStatus = new Map<string, string>()
    const refundByBooking = new Map<string, number>()
    const slotSeen = new Set<string>()
    const slotTimes: string[] = []
    let sportName = ''
    let player = ''
    let phone = ''
    let avatar: string | null = null
    let createdAt = ''
    let refundsOwed = 0
    let failedTotal = 0
    let failedCount = 0
    const extras: MoneyLine[] = []

    for (const l of groupLines) {
      if (!reps.has(l.bookingId)) reps.set(l.bookingId, l)
      if (!bookingIds.includes(l.bookingId)) bookingIds.push(l.bookingId)
      if (!player && l.player) player = l.player
      if (!phone && l.phone) phone = l.phone
      if (!avatar && l.avatar) avatar = l.avatar
      if (l.createdAt && (!createdAt || l.createdAt < createdAt)) createdAt = l.createdAt
      const bs =
        l.bookingStatus ??
        (l.section === 'failed' && (l.status === 'failed' || l.status === 'created') ? null : l.status)
      if (bs) {
        const prev = bookingStatus.get(l.bookingId)
        if (!prev || prev === 'paid' || prev === 'cancelled' || prev === 'refund-done') {
          if (!prev || bs === 'pending' || (bs === 'paid' && prev === 'cancelled')) {
            bookingStatus.set(l.bookingId, bs)
          }
        }
      }
      if (l.section === 'in' && l.refundAmount > 0) {
        refundByBooking.set(l.bookingId, Math.max(refundByBooking.get(l.bookingId) ?? 0, l.refundAmount))
      }
      // A refund row already belongs to this card's order — show the badge
      // here even if the linked payment sits on a different card.
      if (l.section === 'out') {
        refundByBooking.set(l.bookingId, Math.max(refundByBooking.get(l.bookingId) ?? 0, l.amount))
      }
      if (l.section === 'refundsOwed') refundsOwed += l.amount
      if (l.section === 'failed') {
        failedTotal += l.amount
        failedCount += 1
      }
      if (l.section === 'extras') extras.push(l)
      for (const piece of slotPieces(l.slot)) {
        const segs = piece.split(' · ').map((s) => s.trim()).filter(Boolean)
        if (!sportName && segs.length > 1) sportName = segs[0] ?? ''
        const time = segs.length > 1 ? (segs[segs.length - 1] ?? piece) : piece
        const dedupe = `${l.bookingId}|${time}`
        if (!slotSeen.has(dedupe)) {
          slotSeen.add(dedupe)
          slotTimes.push(time)
        }
      }
    }

    let balance = 0
    let openExtras = 0
    let due = 0
    for (const r of reps.values()) {
      balance += r.balance ?? 0
      openExtras += r.openExtras ?? 0
      due += r.totalDue ?? (r.balance ?? 0) + (r.openExtras ?? 0)
    }
    // Money actually received on this order — not the booking's lifetime
    // paid figure, which repeats on every split-payment order card.
    const paid = groupLines.reduce((n, l) => n + (l.section === 'in' ? l.amount : 0), 0)
    const total = paid + due
    const refundDone = [...refundByBooking.values()].reduce((n, v) => n + v, 0)
    const statuses = [...bookingStatus.values()]
    const onlyFailed = groupLines.every((l) => l.section === 'failed')
    let status = 'pending'
    if (statuses.includes('pending') || due > 0 || openExtras > 0) status = 'pending'
    else if (statuses.includes('paid')) status = 'paid'
    else if (statuses.includes('refund-done')) status = 'refund-done'
    else if (statuses.includes('cancelled')) status = 'cancelled'
    else if (first.status && first.status !== 'failed' && first.status !== 'created') status = first.status
    // A card with only failed/abandoned attempts is not a paid card, even
    // when the same booking was paid under another order.
    if (onlyFailed && due <= 0 && openExtras <= 0) status = 'failed'
    cards.push({
      key,
      orderId,
      bookingId: first.bookingId,
      bookingIds,
      player: player || first.player || first.phone || '—',
      phone,
      avatar,
      sportName,
      slotTimes,
      status,
      total,
      paid,
      balance,
      openExtras,
      due,
      refundDone,
      refundsOwed,
      failedTotal,
      failedCount,
      extras,
      lines: groupLines,
      createdAt,
    })
  }
  cards.sort((a, b) => {
    const sa = a.slotTimes[0] ?? ''
    const sb = b.slotTimes[0] ?? ''
    return sa === sb ? a.player.localeCompare(b.player) : sa.localeCompare(sb)
  })
  return cards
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
      <span className="shrink-0 text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/45">{label}</span>
      <span
        className={`min-w-0 text-right text-[13px] font-bold text-white/85 ${
          wrap ? 'break-words' : 'truncate'
        } ${mono ? 'break-all font-mono text-[11px] text-white/70' : ''} ${tone ?? ''}`}
      >
        {value}
      </span>
    </li>
  )
}

function shapeSlotOrder(raw: Record<string, unknown> | null): WeekOrder | null {
  if (!raw) return null
  const o = raw as Record<string, unknown>
  const slotDetailsRaw = Array.isArray(o.slotDetails) ? (o.slotDetails as Array<Record<string, unknown>>) : []
  const slotDetails: WeekSlotBlock[] = slotDetailsRaw.map((s) => ({
    id: typeof s.id === 'string' ? s.id : undefined,
    courtId: String(s.courtId ?? ''),
    courtName: String(s.courtName ?? ''),
    date: String(s.date ?? ''),
    start: String(s.slotStart ?? s.start ?? ''),
    end: String(s.slotEnd ?? s.end ?? ''),
    status: String(s.status ?? ''),
  }))
  const chargeLines = Array.isArray(o.chargeLines) ? (o.chargeLines as Array<Record<string, unknown>>) : []
  const open = chargeLines.filter((c) => c.status === 'pending')
  return {
    id: String(o.id ?? ''),
    orderId: typeof o.orderId === 'string' ? o.orderId : null,
    customerName: String(o.customerName ?? ''),
    playerName: String(o.playerName ?? o.customerName ?? ''),
    userPhone: String(o.userPhone ?? ''),
    avatar: typeof o.avatar === 'string' ? o.avatar : null,
    sportName: String(o.sportName ?? ''),
    date: String(o.date ?? ''),
    slotTimes: Array.isArray(o.slotTimes) ? (o.slotTimes as string[]) : [],
    slotDetails,
    slots: typeof o.slots === 'number' ? o.slots : 0,
    status: String(o.status ?? ''),
    mode: String(o.mode ?? ''),
    method: typeof o.method === 'string' ? o.method : null,
    source: String(o.source ?? ''),
    createdAt: String(o.createdAt ?? ''),
    paid: typeof o.paid === 'number' ? o.paid : 0,
    due: typeof o.due === 'number' ? o.due : 0,
    total: typeof o.total === 'number' ? o.total : 0,
    charges: typeof o.charges === 'number' ? o.charges : 0,
    chargesDue: open.reduce((n, c) => n + Number(c.amountPaise ?? 0), 0),
    chargesCount: open.length,
  } as WeekOrder
}

function SlotOrderDetails({ order, copy }: { order: WeekOrder; copy: MoneyBoardCopy }) {
  const status =
    order.status === 'paid' ? copy.slots.orderSettled : order.status === 'pending' ? copy.slots.orderUnpaid : order.status
  return (
    <div className="mt-3 overflow-hidden rounded-2xl bg-white/[0.03] ring-1 ring-white/10">
      <ul className="divide-y divide-dashed divide-white/10 px-4">
        <SlotDetailRow label={copy.slots.orderPlayer} value={order.playerName || order.customerName} />
        <SlotDetailRow label={copy.slots.orderPhone} value={order.userPhone} />
        <SlotDetailRow
          label={copy.slots.orderStatus}
          value={status}
          tone={order.status === 'paid' ? 'text-emerald-200' : 'text-amber-200'}
        />
        {order.orderId && <SlotDetailRow label={copy.slots.orderOrder} value={order.orderId} mono />}
        <SlotDetailRow
          label={copy.slots.orderSlots}
          value={`${order.slots} · ${order.slotTimes.join(', ')}`}
          wrap
        />
        <SlotDetailRow label={copy.slots.orderTotal} value={inr(order.total)} tone="text-white" />
        <SlotDetailRow label={copy.slots.orderPaid} value={inr(order.paid)} />
        <SlotDetailRow
          label={copy.slots.orderDue}
          value={inr(order.due)}
          tone={order.due > 0 ? 'text-amber-200' : 'text-white/70'}
        />
        {order.charges > 0 && <SlotDetailRow label={copy.slots.orderCharges} value={inr(order.charges)} />}
        <SlotDetailRow label={copy.slots.orderMode} value={order.mode === 'advance' ? copy.slots.orderAdvance : copy.slots.orderFull} />
        <SlotDetailRow
          label={copy.slots.orderSource}
          value={order.source === 'counter' ? copy.slots.orderCounter : copy.slots.orderApp}
        />
        {order.createdAt && <SlotDetailRow label={copy.slots.orderCreated} value={bookedAtLabel(order.createdAt)} />}
      </ul>
    </div>
  )
}

const daySlotTone = SLOT_TONES
type DayToneKey = Exclude<SlotToneKey, 'picked'>

const sportChipClass = (on: boolean) =>
  `inline-flex min-h-[40px] items-center rounded-xl px-3.5 text-[12px] font-extrabold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red ${
    on
      ? 'pill-selected shadow-[0_6px_18px_rgba(255,255,255,0.12)]'
      : 'text-white/55 hover:bg-white/[0.05] hover:text-white'
  }`

export { daySlotTone }
export { SlotDetailRow }
export { MethodMark }
export { methodText }

interface SlotPanelState {
  date: string
  courtId: string
  courtName: string
  start: string
  end: string
  loading: boolean
  failed: boolean
  order: WeekOrder | null
}

export function MoneyBoard({
  date,
  today,
  year,
  monthIdx,
  days,
  monthLoading,
  monthFailed,
  onPickDate,
  onMonth,
  onMonthRetry,
  tally,
  lines,
  gaps,
  dayLoading,
  dayFailed,
  slowDown,
  onDayRetry,
  sports,
  pending,
  copy,
  onRefresh,
  exportPanel,
}: {
  date: string
  today: string
  year: number
  monthIdx: number
  days: Record<string, MoneyMonthDay>
  monthLoading: boolean
  monthFailed: boolean
  onPickDate: (iso: string) => void
  onMonth: (year: number, monthIdx: number) => void
  onMonthRetry: () => void
  tally: MoneyTally | null
  lines: MoneyLine[]
  gaps: { under: GapRow[]; over: GapRow[] }
  dayLoading: boolean
  dayFailed: boolean
  slowDown: number
  onDayRetry: () => void
  sports: Array<{ slug: string; name: string }>
  pending: WeekOrder[]
  copy: MoneyBoardCopy
  onRefresh: () => void
  exportPanel?: ReactNode
}) {
  const [view, setView] = useState<'month' | 'pending'>('month')
  const [dayTab, setDayTab] = useState<'orders' | 'slots'>('orders')
  const [sportFilter, setSportFilter] = useState('all')
  const [dayUi, setDayUi] = useState({ date, page: 1 })
  const [pendingPager, setPendingPager] = useState({ key: 'pending', page: 1 })
  const [detail, setDetail] = useState<MoneyCardModel | null>(null)
  const [slotPanel, setSlotPanel] = useState<SlotPanelState | null>(null)
  const [slotBoard, setSlotBoard] = useState<{
    date: string
    sports: DaySport[] | null
    failed: boolean
  } | null>(null)
  const [slotLoading, setSlotLoading] = useState(true)
  const [slotReload, setSlotReload] = useState(0)
  const moneyDialogRef = useRef<HTMLDivElement | null>(null)
  const slotDialogRef = useRef<HTMLDivElement | null>(null)

  // A new selected day starts at page one and never leaves yesterday's
  // popups hanging over today's board (render-time state adjustment).
  if (dayUi.date !== date) {
    setDayUi({ date, page: 1 })
    setDetail(null)
    setSlotPanel(null)
  }

  const monthTitle = MONTH_LONG.format(new Date(Date.UTC(year, monthIdx, 1)))
  const cells = useMemo(() => monthCells(year, monthIdx), [year, monthIdx])
  const heads = useMemo(() => weekdayHeads(), [])
  const cards = useMemo(() => buildMoneyCards(lines), [lines])

  const monthTotals = useMemo(() => {
    let bookings = 0
    let inTotal = 0
    let owed = 0
    let refundsOwed = 0
    for (const d of Object.values(days)) {
      const s = d.summary
      if (!s) continue
      bookings += s.bookings
      inTotal += s.inTotal
      owed += s.owed
      refundsOwed += s.refundsOwed
    }
    return { bookings, inTotal, owed, refundsOwed }
  }, [days])

  const owedTotals = useMemo(
    () =>
      pending.reduce(
        (acc, o) => ({
          orders: acc.orders + 1,
          slots: acc.slots + (o.slots ?? 0),
          collected: acc.collected + (o.paid ?? 0),
          due: acc.due + (o.due ?? 0),
        }),
        { orders: 0, slots: 0, collected: 0, due: 0 },
      ),
    [pending],
  )

  const owedPage = pageOf(pending, pendingPager.page, PENDING_PAGE_SIZE)
  const dayPage = pageOf(cards, dayUi.date === date ? dayUi.page : 1, DAY_PAGE_SIZE)

  const bookedBlocks = useMemo(() => {
    const set = new Set<string>()
    for (const l of lines) {
      const bs = l.bookingStatus ?? l.status
      if (bs !== 'paid' && bs !== 'pending') continue
      for (const piece of slotPieces(l.slot)) {
        const segs = piece.split(' · ').map((s) => s.trim()).filter(Boolean)
        if (segs.length < 3) continue
        const sport = segs[0] ?? ''
        const court = segs[1] ?? ''
        const range = segs[segs.length - 1] ?? ''
        const start = range.split('–')[0]?.trim() ?? ''
        if (start) set.add(`${sport}|${court}|${start}`)
      }
    }
    return set
  }, [lines])
  const dayBookedCount = bookedBlocks.size

  // Live slot board for the selected day, read from the same availability
  // the players book from. A 422 (outside the booking window or past) is
  // simply an empty board, never a failure.
  useEffect(() => {
    if (!date || dayTab !== 'slots' || view !== 'month') return
    let live = true
    const run = async () => {
      setSlotLoading(true)
      try {
        const boards = await Promise.all(
          sports.map(async (s) => {
            const res = await authedFetch(
              `/api/availability?sport=${encodeURIComponent(s.slug)}&date=${date}&allDates=1`,
              { session: true },
            )
            if (res.status === 422) return { slug: s.slug, name: s.name, courts: [] as DayCourt[] }
            if (!res.ok) throw new Error(`availability ${res.status}`)
            const data = await res.json().catch(() => null)
            const courts = (Array.isArray(data?.courts) ? data.courts : []) as DayCourt[]
            return { slug: s.slug, name: s.name, courts }
          }),
        )
        if (!live) return
        setSlotBoard({ date, sports: boards, failed: false })
      } catch {
        if (!live) return
        setSlotBoard({ date, sports: null, failed: true })
      } finally {
        if (live) setSlotLoading(false)
      }
    }
    void run()
    return () => {
      live = false
    }
  }, [sports, date, dayTab, view, slotReload])

  const fetchSlotOrder = useCallback(async (panel: SlotPanelState) => {
    try {
      const res = await authedFetch(
        `/api/super-admin/bookings/slot?date=${encodeURIComponent(panel.date)}&court=${encodeURIComponent(panel.courtId)}&start=${encodeURIComponent(panel.start)}`,
        { session: true },
      )
      const same = (prev: SlotPanelState | null) =>
        prev !== null &&
        prev.date === panel.date &&
        prev.courtId === panel.courtId &&
        prev.start === panel.start
      if (!res.ok) {
        setSlotPanel((prev) => (same(prev) ? { ...prev!, loading: false, failed: true } : prev))
        return
      }
      const data = await res.json().catch(() => null)
      const order = shapeSlotOrder((data?.order ?? null) as Record<string, unknown> | null)
      setSlotPanel((prev) => (same(prev) ? { ...prev!, loading: false, failed: false, order } : prev))
    } catch {
      setSlotPanel((prev) =>
        prev !== null && prev.date === panel.date && prev.courtId === panel.courtId && prev.start === panel.start
          ? { ...prev, loading: false, failed: true }
          : prev,
      )
    }
  }, [])

  const openSlot = (court: DayCourt, slot: DaySlot) => {
    const panel: SlotPanelState = {
      date,
      courtId: court.id,
      courtName: court.name,
      start: slot.start,
      end: slot.end,
      loading: true,
      failed: false,
      order: null,
    }
    setSlotPanel(panel)
    void fetchSlotOrder(panel)
  }

  const closeDetail = useCallback(() => setDetail(null), [])
  const closeSlotPanel = useCallback(() => setSlotPanel(null), [])

  useEffect(() => {
    if (!detail) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDetail(null)
    }
    window.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    moneyDialogRef.current?.focus()
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [detail])

  useEffect(() => {
    if (!slotPanel) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSlotPanel(null)
    }
    window.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    slotDialogRef.current?.focus()
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [slotPanel])

  const scrollTo = (id: string) => {
    try {
      document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    } catch {
      // Scrolling is decoration; the page already moved.
    }
  }

  const board = slotBoard !== null && slotBoard.date === date ? slotBoard : null
  const boardSports = board?.sports ?? []
  const activeSport = sportFilter !== 'all' && sports.some((s) => s.slug === sportFilter) ? sportFilter : 'all'
  const visibleSports = activeSport === 'all' ? boardSports : boardSports.filter((s) => s.slug === activeSport)
  const boardHasSlots = visibleSports.some((s) => s.courts.some((c) => c.slots.length > 0))

  const slotBookingId = useMemo(() => {
    if (!slotPanel?.order) return null
    const match = slotPanel.order.slotDetails.find(
      (b) =>
        b.courtId === slotPanel.courtId &&
        b.start === slotPanel.start &&
        (b.status === 'paid' || b.status === 'pending'),
    )
    return match?.id ?? null
  }, [slotPanel])

  const pickToday = () => {
    const y = Number(today.slice(0, 4))
    const m = Number(today.slice(5, 7)) - 1
    onMonth(y, m)
    onPickDate(today)
  }

  const navBtn =
    'flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-white/55 transition-all hover:bg-white/[0.07] hover:text-white active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red'

  return (
    <div className="mx-auto max-w-[1600px]">
      {/* Gradient hero - the same frame as the Admin weekly calendar. */}
      <div className="rounded-[26px] bg-gradient-to-br from-blue/50 via-white/[0.06] to-red/40 p-[1.5px] shadow-[0_18px_60px_rgba(31,58,147,0.28)] ring-1 ring-white/10">
        <div className="rounded-[24px] bg-elevated/95 p-5 md:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-[0.16em] text-blue-200/70">
                <CalendarDays aria-hidden className="h-3.5 w-3.5" />
                {view === 'month' ? copy.calendarHeading : copy.pendingHeading}
              </p>
              <h1 className="mt-1 text-2xl font-black tracking-tight text-white md:text-3xl">
                {view === 'month' ? copy.calendarTitle : copy.pendingTitle}
              </h1>
              <p className="mt-1 max-w-xl text-[13px] font-semibold leading-relaxed text-white/55">
                {view === 'month' ? copy.calendarBody : copy.pendingBody}
              </p>
              <p className="mt-2 inline-flex items-center gap-2 rounded-full bg-white/[0.05] px-3 py-1 text-[11px] font-extrabold text-white/70 ring-1 ring-white/10">
                {view === 'month' ? `${copy.monthRangeLabel} ${monthTitle}` : copy.pendingRangeLabel}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href="/super-admin/bookings"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-white/[0.05] px-4 text-[13px] font-extrabold text-white/75 ring-1 ring-white/10 transition-all hover:bg-white/[0.09] hover:text-white active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
              >
                {copy.consoleLinkLabel}
              </Link>
              <button
                suppressHydrationWarning
                type="button"
                onClick={onRefresh}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-red px-4 text-[13px] font-extrabold text-white shadow-[0_10px_30px_rgba(220,38,38,0.4)] transition-all hover:brightness-110 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <RefreshCw aria-hidden className="h-4 w-4" />
                {copy.refreshLabel}
              </button>
            </div>
          </div>

          {/* Two views of the same money: the selected month, or every
              order that still owes, on any date. */}
          <div className="mt-5 inline-flex rounded-2xl bg-white/[0.04] p-1 ring-1 ring-white/10" role="tablist">
            {(
              [
                { id: 'month', label: copy.monthViewLabel },
                { id: 'pending', label: `${copy.pendingViewLabel} (${pending.length})` },
              ] as const
            ).map((t) => (
              <button
                suppressHydrationWarning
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
            {view === 'month' ? (
              <>
                <MiniStat
                  value={String(monthTotals.bookings)}
                  label={copy.dayBookingsLabel}
                  tone="bg-white/[0.04] text-white ring-white/10"
                />
                <MiniStat
                  value={inr(monthTotals.inTotal)}
                  label={copy.dayInLabel}
                  tone="bg-emerald-400/[0.07] text-emerald-200 ring-emerald-400/20"
                />
                <MiniStat
                  value={inr(monthTotals.owed)}
                  label={copy.dayOwedLabel}
                  tone="bg-amber-400/[0.07] text-amber-200 ring-amber-400/25"
                />
                <MiniStat
                  value={inr(monthTotals.refundsOwed)}
                  label={copy.refundsOwedTitle}
                  tone="bg-violet-400/[0.07] text-violet-200 ring-violet-400/25"
                />
              </>
            ) : (
              <>
                <MiniStat
                  value={String(owedTotals.orders)}
                  label={copy.pendingOrdersLabel}
                  tone="bg-white/[0.04] text-white ring-white/10"
                />
                <MiniStat
                  value={String(owedTotals.slots)}
                  label={copy.pendingSlotsLabel}
                  tone="bg-white/[0.04] text-white ring-white/10"
                />
                <MiniStat
                  value={inr(owedTotals.collected)}
                  label={copy.pendingCollectedLabel}
                  tone="bg-emerald-400/[0.07] text-emerald-200 ring-emerald-400/20"
                />
                <MiniStat
                  value={inr(owedTotals.due)}
                  label={copy.pendingDueLabel}
                  tone="bg-red/[0.07] text-red-200 ring-red/400/25"
                />
              </>
            )}
          </div>
        </div>
      </div>

      {exportPanel && <div className="mt-4">{exportPanel}</div>}

      {view === 'month' ? (
        <>
          {/* Month grid: every date of the selected month as an Admin-style
              day card carrying its summary and tally state. */}
          <section
            aria-label={copy.monthBoardTitle}
            className="mt-4 overflow-hidden rounded-[30px] border border-white/[0.07] bg-gradient-to-b from-white/[0.04] via-white/[0.02] to-transparent shadow-[0_32px_90px_-58px_rgba(0,0,0,0.98)]"
          >
            <div className="flex flex-wrap items-end justify-between gap-4 px-4 pb-4 pt-5 sm:px-6 sm:pb-5 sm:pt-6">
              <div className="min-w-0">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-blue-200/65">
                  {copy.monthBoardTitle}
                </p>
                <h2 className="mt-1 text-[26px] font-black tracking-[-0.02em] text-white tabular-nums sm:text-[30px]">
                  {monthTitle}
                </h2>
                <p className="mt-1 max-w-xl text-[12px] font-medium leading-relaxed text-white/45 sm:text-[13px]">
                  {copy.monthBoardBody}
                </p>
              </div>
              <div className="flex flex-col items-start gap-2.5 sm:items-end">
                <div
                  className="inline-flex items-center gap-0.5 rounded-2xl border border-white/[0.07] bg-black/20 p-1"
                  role="group"
                  aria-label={copy.monthBoardTitle}
                >
                    <button
                      suppressHydrationWarning
                      type="button"
                      onClick={() => onMonth(year - 1, monthIdx)}
                      aria-label={copy.prevYearLabel}
                      className={navBtn}
                    >
                      <span aria-hidden className="text-base font-black leading-none">«</span>
                    </button>
                    <button
                      suppressHydrationWarning
                      type="button"
                      onClick={() => onMonth(year, monthIdx - 1)}
                      aria-label={copy.prevMonthLabel}
                      className={navBtn}
                    >
                      <span aria-hidden className="text-lg font-black leading-none">‹</span>
                    </button>
                    <button
                      suppressHydrationWarning
                      type="button"
                      onClick={pickToday}
                      className="flex min-h-[44px] items-center justify-center rounded-xl px-3.5 text-[11px] font-extrabold text-white/65 transition-all hover:bg-white/[0.07] hover:text-white active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
                    >
                      {copy.todayLabel}
                    </button>
                    <button
                      suppressHydrationWarning
                      type="button"
                      onClick={() => onMonth(year, monthIdx + 1)}
                      aria-label={copy.nextMonthLabel}
                      className={navBtn}
                    >
                      <span aria-hidden className="text-lg font-black leading-none">›</span>
                    </button>
                    <button
                      suppressHydrationWarning
                      type="button"
                      onClick={() => onMonth(year + 1, monthIdx)}
                      aria-label={copy.nextYearLabel}
                      className={navBtn}
                    >
                      <span aria-hidden className="text-base font-black leading-none">»</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    {(
                      [
                        ['matched', copy.legendMatchedLabel],
                        ['owed', copy.legendOwedLabel],
                        ['gap', copy.legendGapLabel],
                      ] as const
                    ).map(([status, label]) => {
                      const tone = tallyTone(status)
                      return (
                        <span
                          key={status}
                          className="inline-flex items-center gap-1.5 text-[10px] font-bold text-white/40"
                        >
                          <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
                          {label}
                        </span>
                      )
                    })}
                  </div>
                </div>
            </div>

            <div className="border-t border-white/[0.06] bg-black/[0.06]">
              {monthLoading ? (
                <div className="p-2.5 sm:p-5" aria-busy="true" aria-label={copy.monthLoadingLabel}>
                  <p className="rounded-2xl bg-white/[0.02] px-4 py-3 text-center text-[12px] font-bold text-white/50 ring-1 ring-white/10">
                    {copy.monthLoadingLabel}
                  </p>
                  <div className="mt-2 grid grid-cols-7 gap-1.5 sm:gap-2.5">
                    {Array.from({ length: 28 }, (_, i) => (
                      <div
                        key={i}
                        className="min-h-[124px] animate-pulse rounded-2xl bg-white/[0.025] sm:min-h-[144px]"
                      />
                    ))}
                  </div>
                </div>
              ) : monthFailed ? (
                <div className="m-3 rounded-2xl bg-red/[0.07] px-4 py-6 text-center ring-1 ring-red/40 sm:m-4">
                  <p role="alert" className="text-[13px] font-bold text-red-200">
                    {copy.monthFailedLabel}
                  </p>
                  <button
                    suppressHydrationWarning
                    type="button"
                    onClick={onMonthRetry}
                    className="mt-3 inline-flex min-h-[44px] items-center rounded-2xl bg-red px-6 text-[13px] font-extrabold text-white transition-all hover:brightness-110 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  >
                    {copy.retryLabel}
                  </button>
                </div>
              ) : (
                <>
                  <div
                    className="grid grid-cols-7 gap-1.5 px-2.5 pt-3 sm:gap-2.5 sm:px-5 sm:pt-4"
                    aria-hidden
                  >
                    {heads.map((h, i) => (
                      <p
                        key={`${h}-${i}`}
                        className={`pb-1.5 text-center text-[9px] font-extrabold uppercase tracking-[0.18em] sm:text-[10px] ${
                          i >= 5 ? 'text-white/20' : 'text-white/35'
                        }`}
                      >
                        {h}
                      </p>
                    ))}
                  </div>
                  <div
                    className="grid grid-cols-7 gap-1.5 p-2.5 pt-1.5 sm:gap-2.5 sm:p-5 sm:pt-2"
                    role="grid"
                    aria-label={copy.monthBoardTitle}
                  >
                    {cells.map((c, i) => {
                      if (c === null)
                        return (
                          <span key={`x-${i}`} aria-hidden className="min-h-[124px] sm:min-h-[144px]" />
                        )
                      const on = c.iso === date
                      const isToday = c.iso === today
                      const isFuture = c.iso > today
                      const entry = days[c.iso]
                      const summary = entry?.summary
                      const hasBusiness =
                        !!entry &&
                        (entry.status !== null ||
                          (!!summary && (summary.bookings > 0 || summary.inTotal > 0 || summary.outTotal > 0)))
                      const tone = entry?.status ? tallyTone(entry.status) : null
                      const tallyLabel =
                        entry?.status === 'matched'
                          ? copy.legendMatchedLabel
                          : entry?.status === 'owed'
                            ? copy.legendOwedLabel
                            : copy.legendGapLabel
                      return (
                        <button
                          suppressHydrationWarning
                          key={c.iso}
                          type="button"
                          onClick={() => onPickDate(c.iso)}
                          aria-pressed={on}
                          aria-current={on ? 'date' : undefined}
                          className={`group flex min-h-[124px] min-w-0 flex-col rounded-2xl p-2 text-left ring-1 transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red sm:min-h-[144px] sm:p-3.5 ${
                            on
                              ? 'bg-gradient-to-br from-red/[0.3] via-red/[0.12] to-white/[0.025] ring-red/55 shadow-[0_20px_50px_-28px_rgba(220,38,38,0.8)]'
                              : `${
                                  c.weekend ? 'bg-white/[0.012]' : 'bg-white/[0.028]'
                                } ${
                                  isToday ? 'ring-red/35' : 'ring-white/[0.055]'
                                } hover:-translate-y-0.5 hover:bg-white/[0.055] hover:ring-white/[0.16] hover:shadow-[0_16px_36px_-28px_rgba(0,0,0,0.9)]`
                          }`}
                        >
                          <div className="flex items-start justify-between gap-1">
                            <span
                              className={`text-[18px] font-black leading-none tracking-tight tabular-nums transition-colors sm:text-[22px] ${
                                on
                                  ? 'text-white'
                                  : isToday
                                    ? 'text-red-100'
                                    : c.weekend
                                      ? 'text-white/45'
                                      : 'text-white/85'
                              }`}
                            >
                              {c.day}
                            </span>
                            {isToday && (
                              <span
                                className={`shrink-0 rounded-full px-1.5 py-0.5 text-[7px] font-extrabold uppercase tracking-[0.1em] sm:text-[8px] ${
                                  on
                                    ? 'bg-white/15 text-white ring-1 ring-white/25'
                                    : 'bg-red/15 text-red-200 ring-1 ring-red/35'
                                }`}
                              >
                                {copy.todayLabel}
                              </span>
                            )}
                          </div>

                          {!hasBusiness && (
                            <p
                              className={`mt-auto pt-2 text-[8px] font-semibold leading-snug sm:text-[10px] ${
                                isFuture ? 'text-blue-200/50' : 'text-white/25'
                              }`}
                            >
                              {isFuture ? copy.dayFutureLabel : copy.dayEmptyLabel}
                            </p>
                          )}

                          {hasBusiness && (
                            <div className="mt-auto flex min-h-0 flex-col gap-1.5 pt-2">
                              <div className="flex min-w-0 items-center gap-1.5">
                                {tone ? (
                                  <>
                                    <span
                                      aria-hidden
                                      className={`h-1.5 w-1.5 shrink-0 rounded-full ${tone.dot}`}
                                    />
                                    <span
                                      className={`truncate text-[8px] font-extrabold uppercase tracking-[0.09em] sm:text-[9px] ${tone.text}`}
                                    >
                                      {tallyLabel}
                                    </span>
                                  </>
                                ) : isFuture ? (
                                  <span className="truncate text-[8px] font-extrabold uppercase tracking-[0.09em] text-blue-200/65 sm:text-[9px]">
                                    {copy.dayFutureLabel}
                                  </span>
                                ) : null}
                              </div>
                              {summary ? (
                                <div className="space-y-[3px] border-t border-white/[0.07] pt-1.5 sm:space-y-1">
                                  <p className="flex items-baseline justify-between gap-1.5 text-[8px] sm:text-[10px]">
                                    <span className="truncate font-semibold text-white/40">
                                      {copy.dayBookingsLabel}
                                    </span>
                                    <span className="shrink-0 font-bold text-white/90 tabular-nums">
                                      {summary.bookings}
                                    </span>
                                  </p>
                                  <p className="flex items-baseline justify-between gap-1.5 text-[8px] sm:text-[10px]">
                                    <span className="truncate font-semibold text-white/40">
                                      {copy.dayInLabel}
                                    </span>
                                    <span className="shrink-0 font-extrabold text-emerald-200/90 tabular-nums">
                                      {inr(summary.inTotal)}
                                    </span>
                                  </p>
                                  <p className="flex items-baseline justify-between gap-1.5 text-[8px] sm:text-[10px]">
                                    <span className="truncate font-semibold text-white/40">
                                      {copy.dayOwedLabel}
                                    </span>
                                    <span className="shrink-0 font-extrabold text-amber-200/90 tabular-nums">
                                      {inr(summary.owed)}
                                    </span>
                                  </p>
                                </div>
                              ) : null}
                            </div>
                          )}
                        </button>
                      )
                    })}
                  </div>
                </>
              )}
            </div>
          </section>

          {/* Selected day: its money orders and the live slot board, one tab apart. */}
          <div className="mt-4 rounded-[26px] bg-gradient-to-br from-blue/50 via-white/[0.06] to-red/40 p-[1.5px] shadow-[0_18px_60px_rgba(31,58,147,0.28)] ring-1 ring-white/10">
            <div className="rounded-[24px] bg-elevated/95 p-5 md:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-blue-200/70">
                    {longDate(date)}
                  </p>
                  <h2 className="mt-1 text-xl font-black tracking-tight text-white">
                    {tally
                      ? `${cards.length} ${copy.dayOrdersLabel} · ${inr(tally.inTotal)} ${copy.dayInLabel}${
                          tally.owed > 0 ? ` · ${inr(tally.owed)} ${copy.dayOwedLabel}` : ''
                        }`
                      : longDate(date)}
                  </h2>
                  <p className="mt-1 max-w-xl text-[11px] font-semibold leading-relaxed text-white/45">
                    {copy.dayBasisLabel}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/super-admin/bookings?date=${date}`}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl bg-white/[0.05] px-3.5 text-[12px] font-extrabold text-white/75 ring-1 ring-white/10 transition-all hover:bg-white/[0.09] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
                  >
                    {copy.openDayLabel}
                    <ChevronRight aria-hidden className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>

              {tally && tally.gap !== 0 && (
                <div
                  role="alert"
                  className="mt-3 rounded-2xl bg-red/[0.07] px-3.5 py-2.5 text-[12px] font-bold leading-relaxed text-red-100 ring-1 ring-red/35"
                >
                  <p>
                    <span className="font-black">{copy.legendGapLabel} · {inr(tally.gap)}.</span>{' '}
                    {tally.gap > 0 ? copy.gapOverLabel : copy.gapUnderLabel}
                  </p>
                  {(() => {
                    const rows = tally.gap > 0 ? gaps.over : gaps.under
                    if (rows.length === 0) return null
                    return (
                      <ul className="mt-2 flex flex-wrap gap-1.5">
                        {rows.map((g) => (
                          <li key={g.bookingId}>
                            <Link
                              href={`/super-admin/bookings/${g.bookingId}`}
                              className="inline-flex min-h-[34px] max-w-full items-center gap-1.5 rounded-xl bg-black/25 px-2.5 py-1 text-[10px] font-extrabold text-red-50 ring-1 ring-red/30 transition-all hover:bg-black/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                            >
                              <span className="truncate">{g.player}</span>
                              <span className="hidden truncate font-semibold text-red-100/60 sm:inline">
                                {g.slot}
                              </span>
                              <span className="shrink-0 tabular-nums">{inr(g.amount)}</span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )
                  })()}
                </div>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                <div
                  className="inline-flex flex-wrap items-center gap-1 rounded-2xl bg-black/20 p-1 ring-1 ring-white/10"
                  role="group"
                  aria-label={copy.calendarHeading}
                >
                  <button
                    suppressHydrationWarning
                    type="button"
                    aria-pressed={dayTab === 'orders'}
                    onClick={() => {
                      setDayTab('orders')
                      setSlotPanel(null)
                    }}
                    className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-3.5 text-[12px] font-extrabold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red ${
                      dayTab === 'orders'
                        ? 'bg-red text-white shadow-[0_8px_22px_rgba(220,38,38,0.35)]'
                        : 'text-white/55 hover:bg-white/[0.05] hover:text-white'
                    }`}
                  >
                    <span>{copy.dayOrdersLabel}</span>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] font-black tabular-nums ${
                        dayTab === 'orders' ? 'bg-black/25 text-white' : 'bg-white/[0.07] text-white/50'
                      }`}
                    >
                      {cards.length}
                    </span>
                  </button>
                  <button
                    suppressHydrationWarning
                    type="button"
                    aria-pressed={dayTab === 'slots'}
                    onClick={() => {
                      setDayTab('slots')
                      setDetail(null)
                    }}
                    className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl px-3.5 text-[12px] font-extrabold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red ${
                      dayTab === 'slots'
                        ? 'bg-red text-white shadow-[0_8px_22px_rgba(220,38,38,0.35)]'
                        : 'text-white/55 hover:bg-white/[0.05] hover:text-white'
                    }`}
                  >
                    <span>{copy.slotsLabel}</span>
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
                      suppressHydrationWarning
                      type="button"
                      aria-pressed={activeSport === 'all'}
                      onClick={() => setSportFilter('all')}
                      className={sportChipClass(activeSport === 'all')}
                    >
                      {copy.allSportsLabel}
                    </button>
                    {sports.map((s) => (
                      <button
                        suppressHydrationWarning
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

              {dayLoading ? (
                <div
                  className="mt-4 overflow-hidden rounded-3xl bg-white/[0.02] ring-1 ring-white/10"
                  aria-label={copy.loadingLabel}
                >
                  <div className="animate-pulse px-5 py-4">
                    <div className="h-7 w-2/3 rounded-lg bg-white/[0.07]" />
                    <div className="mt-2 h-4 w-1/3 rounded-lg bg-white/[0.05]" />
                  </div>
                  <div className="space-y-2 px-5 pb-4">
                    {[0, 1, 2, 3].map((i) => (
                      <div key={i} className="h-12 animate-pulse rounded-xl bg-white/[0.03]" />
                    ))}
                  </div>
                </div>
              ) : dayFailed || !tally ? (
                <div className="mt-4 rounded-2xl bg-red/[0.07] px-4 py-8 text-center ring-1 ring-red/40">
                  <p role="alert" className="text-[14px] font-bold text-red-200">
                    {slowDown > 0 ? copy.slowDownLabel : copy.failedLabel}
                  </p>
                  <button
                    suppressHydrationWarning
                    type="button"
                    onClick={onDayRetry}
                    disabled={slowDown > 0}
                    aria-disabled={slowDown > 0}
                    className="mt-3 inline-flex min-h-[48px] items-center rounded-2xl bg-red px-7 text-[14px] font-extrabold text-white transition-all hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
                  >
                    {slowDown > 0 ? `${copy.retryLabel} · ${slowDown}s` : copy.retryLabel}
                  </button>
                </div>
              ) : dayTab === 'slots' ? (
                <div className="mt-4 rounded-2xl bg-white/[0.02] p-3.5 ring-1 ring-white/10 sm:p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="text-[14px] font-extrabold text-white">{copy.slots.heading}</h3>
                      <p className="mt-0.5 text-[11px] font-semibold leading-snug text-white/45">
                        {copy.slots.body}
                      </p>
                    </div>
                    {board?.failed && (
                      <button
                        suppressHydrationWarning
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
                    <div
                      role="status"
                      aria-label={copy.slots.loading}
                      className="mt-3 rounded-xl bg-white/[0.02] p-2.5 ring-1 ring-white/[0.07]"
                    >
                      <span className="sr-only">{copy.slots.loading}</span>
                      <div aria-hidden className="animate-pulse space-y-2">
                        <div className="h-3 w-28 rounded bg-white/[0.08]" />
                        <div className="h-4 w-40 rounded bg-white/[0.05]" />
                        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 xl:grid-cols-4">
                          {[0, 1, 2, 3].map((i) => (
                            <div key={i} className="h-14 rounded-lg bg-white/[0.04]" />
                          ))}
                        </div>
                      </div>
                    </div>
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
                                    <p className="min-w-0 truncate text-[12px] font-extrabold text-white">
                                      {court.name}
                                    </p>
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
                                      const booked =
                                        bookedBlocks.has(`${sport.name}|${court.name}|${s.start}`) ||
                                        s.status === 'booked'
                                      const elapsed = isSlotElapsed(date, s.start)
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
                                          ? (s.note ?? copy.slots.closed)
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
                                                  <span className="slot-ink-special ml-1.5 text-[9px] font-extrabold uppercase tracking-wide text-fuchsia-200">
                                                    · {copy.slots.special}
                                                  </span>
                                                )}
                                                {!s.special && s.peak && (
                                                  <span className="slot-ink-peak ml-1.5 text-[9px] font-extrabold uppercase tracking-wide text-violet-200">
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
                  <div id="money-day-orders" className="mt-4 grid gap-2.5 xl:grid-cols-2">
                    {cards.length === 0 ? (
                      <p className="rounded-2xl bg-white/[0.02] px-4 py-8 text-center text-[12px] font-semibold text-white/35 xl:col-span-2">
                        {date > today ? copy.futureLabel : copy.emptyBookingsLabel}
                      </p>
                    ) : (
                      dayPage.rows.map((card) => (
                        <MoneyOrderCard key={card.key} card={card} copy={copy} onOpen={() => setDetail(card)} />
                      ))
                    )}
                  </div>
                  <Pager
                    page={dayPage.page}
                    pages={dayPage.pages}
                    from={dayPage.from}
                    to={dayPage.to}
                    total={dayPage.total}
                    onPage={(n) => {
                      setDayUi({ date, page: n })
                      setDetail(null)
                      scrollTo('money-day-orders')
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
        </>
      ) : (
        /* Every order that still owes money, on any date. Oldest first:
           the debt that has waited longest comes first. */
        <div className="mt-4 rounded-[26px] bg-gradient-to-br from-blue/50 via-white/[0.06] to-red/40 p-[1.5px] shadow-[0_18px_60px_rgba(31,58,147,0.28)] ring-1 ring-white/10">
          <div className="rounded-[24px] bg-elevated/95 p-5 md:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-blue-200/70">
                  {copy.pendingRangeLabel}
                </p>
                <h2 className="mt-1 text-xl font-black tracking-tight text-white">
                  {owedTotals.orders} {copy.pendingOrdersLabel} · {inr(owedTotals.due)} {copy.pendingDueLabel}
                </h2>
              </div>
              <button
                suppressHydrationWarning
                type="button"
                onClick={onRefresh}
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
                owedPage.rows.map((order) => (
                  <WeekOrderCard key={order.id} order={order} copy={copy} />
                ))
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

      {detail !== null && (
        <MoneyDetailPopup dialogRef={moneyDialogRef} card={detail} copy={copy} onClose={closeDetail} />
      )}

      {/* The order behind a booked block: read-only, loaded from the slot lookup. */}
      {slotPanel !== null && (
        <div
          ref={slotDialogRef}
          tabIndex={-1}
          className="fixed inset-0 z-[80] flex items-end justify-center outline-none sm:items-center sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label={copy.slots.orderTitle}
        >
          <span aria-hidden className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={closeSlotPanel} />
          <div className="safe-bottom relative max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-t-[24px] bg-card p-5 ring-1 ring-white/15 sm:rounded-[24px]">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-white/45">
              {copy.slots.orderTitle}
            </p>
            <p className="mt-1 text-xl font-black tracking-tight text-white tabular-nums">
              {slotPanel.courtName} · {slotPanel.start}–{slotPanel.end}
            </p>

            {slotPanel.loading ? (
              <p className="mt-3 rounded-2xl bg-white/[0.03] px-4 py-3 text-sm font-bold text-white/60 ring-1 ring-white/10">
                {copy.slots.orderLoading}
              </p>
            ) : slotPanel.failed ? (
              <div className="mt-3 rounded-2xl bg-red/[0.07] px-4 py-3 ring-1 ring-red/35">
                <p role="alert" className="text-sm font-bold text-red-200">
                  {copy.slots.orderFailed}
                </p>
                <button
                  suppressHydrationWarning
                  type="button"
                  onClick={() => {
                    const panel = { ...slotPanel, loading: true, failed: false, order: null }
                    setSlotPanel(panel)
                    void fetchSlotOrder(panel)
                  }}
                  className="mt-2 inline-flex min-h-[40px] items-center rounded-xl bg-red px-4 text-[12px] font-extrabold text-white transition-all hover:brightness-110 active:scale-[0.99]"
                >
                  {copy.retryLabel}
                </button>
              </div>
            ) : slotPanel.order === null ? (
              <p className="mt-3 rounded-2xl bg-white/[0.03] px-4 py-3 text-sm font-bold text-white/60 ring-1 ring-white/10">
                {copy.slots.orderEmpty}
              </p>
            ) : (
              <SlotOrderDetails order={slotPanel.order} copy={copy} />
            )}

            <div className="mt-4 grid gap-2">
              {slotPanel.order?.orderId && (
                <Link
                  href={`/super-admin/orders/${slotPanel.order.orderId}`}
                  className="flex min-h-[52px] items-center justify-center rounded-2xl bg-red px-5 text-[15px] font-black text-white transition-all hover:brightness-110 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  {copy.slots.orderReceipt}
                </Link>
              )}
              {slotBookingId && (
                <Link
                  href={`/super-admin/bookings/${slotBookingId}`}
                  className="flex min-h-[52px] items-center justify-center rounded-2xl bg-white/[0.06] px-5 text-[15px] font-extrabold text-white ring-1 ring-white/15 transition-all hover:bg-white/[0.1] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
                >
                  {copy.slots.orderBooking}
                </Link>
              )}
              <button
                suppressHydrationWarning
                type="button"
                onClick={closeSlotPanel}
                className="flex min-h-[52px] w-full items-center justify-center rounded-2xl bg-white/[0.06] px-5 text-[15px] font-extrabold text-white ring-1 ring-white/15 transition-all hover:bg-white/[0.1] active:scale-[0.99]"
              >
                {copy.slots.orderClose}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function fmtStamp(iso: string) {
  if (!iso) return { day: '', time: '' }
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return { day: '', time: '' }
  return {
    day: dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: VENUE_TIME_ZONE }),
    time: dt
      .toLocaleTimeString('en-GB', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
        timeZone: VENUE_TIME_ZONE,
      })
      .toUpperCase(),
  }
}

function MoneyOrderCard({
  card,
  copy,
  onOpen,
}: {
  card: MoneyCardModel
  copy: MoneyBoardCopy
  onOpen: () => void
}) {
  const slots = card.slotTimes.slice(0, 4)
  const more = card.slotTimes.length - slots.length
  const href = card.orderId ? `/super-admin/orders/${card.orderId}` : `/super-admin/bookings/${card.bookingId}`
  const linkLabel = card.orderId ? copy.openOrderLabel : copy.openBookingLabel
  return (
    <div className="surface-week-order rounded-2xl border border-white/[0.08] p-3">
      <button
        suppressHydrationWarning
        type="button"
        onClick={onOpen}
        aria-label={`${copy.openDetailLabel}: ${card.player}`}
        className="w-full rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
      >
        <div className="flex items-start gap-2.5">
          {card.avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={card.avatar}
              alt=""
              className="h-8 w-8 shrink-0 rounded-full object-cover ring-1 ring-white/15"
            />
          ) : (
            <span
              aria-hidden
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/[0.07] text-[11px] font-extrabold text-white/70 ring-1 ring-white/10"
            >
              {initials(card.player)}
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-extrabold leading-tight text-white">{card.player}</p>
            <p className="mt-0.5 truncate text-[11px] font-semibold text-white/45">{card.sportName || card.phone}</p>
          </div>
          <StatusPill status={card.status} copy={copy} />
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-1">
          {slots.map((t, i) => (
            <span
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

        {card.openExtras > 0 && (
          <p className="mt-2 rounded-lg bg-violet-400/[0.08] px-2 py-1 text-[10px] font-extrabold text-violet-200/85 ring-1 ring-violet-400/20">
            {copy.extrasLabel} {inr(card.openExtras)}
          </p>
        )}

        {(card.refundDone > 0 || card.refundsOwed > 0 || card.failedTotal > 0) && (
          <div className="mt-2 flex flex-wrap items-center gap-1">
            {card.refundDone > 0 && (
              <span className="rounded-full bg-teal-400/10 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.08em] text-teal-100 ring-1 ring-teal-300/30 tabular-nums">
                {copy.statusRefundDoneLabel} {inr(card.refundDone)}
              </span>
            )}
            {card.refundsOwed > 0 && (
              <span className="rounded-full bg-violet-400/10 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.08em] text-violet-200 ring-1 ring-violet-400/30 tabular-nums">
                {copy.refundsOwedTitle} {inr(card.refundsOwed)}
              </span>
            )}
            {card.failedTotal > 0 && (
              <span className="rounded-full bg-red/10 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.08em] text-red-200 ring-1 ring-red/30 tabular-nums">
                {copy.statusFailedLabel} {inr(card.failedTotal)}
              </span>
            )}
          </div>
        )}
      </button>

      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-white/[0.06] pt-2">
        <span className="min-w-0 truncate text-[11px] font-extrabold tabular-nums text-emerald-200/90">
          {card.status === 'failed' ? (
            <span className="text-red-200">
              {copy.statusFailedLabel} {inr(card.failedTotal)}
            </span>
          ) : (
            <>
              {copy.paidLabel} {inr(card.paid)}
              {card.due > 0 && (
                <span className="ml-2 text-red-200">
                  · {copy.dueLabel} {inr(card.due)}
                </span>
              )}
            </>
          )}
        </span>
        <Link
          href={href}
          className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg bg-white/[0.07] px-2.5 text-[10px] font-extrabold text-white/80 ring-1 ring-white/10 transition-all hover:bg-white/[0.12] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
        >
          {linkLabel}
          <ChevronRight aria-hidden className="h-3 w-3" />
        </Link>
      </div>
    </div>
  )
}

function WeekOrderCard({ order, copy }: { order: WeekOrder; copy: MoneyBoardCopy }) {
  const slots = order.slotTimes.slice(0, 4)
  const more = order.slotTimes.length - slots.length
  const href = order.orderId ? `/super-admin/orders/${order.orderId}` : `/super-admin/bookings/${order.id}`
  const linkLabel = order.orderId ? copy.openOrderLabel : copy.openBookingLabel
  return (
    <div className="surface-week-order rounded-2xl border border-white/[0.08] p-3">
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
        <StatusPill status={order.status} copy={copy} />
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1">
        {slots.map((t, i) => (
          <span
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
        <span className="min-w-0 truncate text-[11px] font-extrabold tabular-nums text-emerald-200/90">
          {copy.paidLabel} {inr(order.paid)}
          {order.due > 0 && (
            <span className="ml-2 text-red-200">
              · {copy.dueLabel} {inr(order.due)}
            </span>
          )}
        </span>
        <Link
          href={href}
          className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg bg-white/[0.07] px-2.5 text-[10px] font-extrabold text-white/80 ring-1 ring-white/10 transition-all hover:bg-white/[0.12] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
        >
          {linkLabel}
          <ChevronRight aria-hidden className="h-3 w-3" />
        </Link>
      </div>
    </div>
  )
}

function MoneyDetailPopup({
  dialogRef,
  card,
  copy,
  onClose,
}: {
  dialogRef: { current: HTMLDivElement | null }
  card: MoneyCardModel
  copy: MoneyBoardCopy
  onClose: () => void
}) {
  const inLines = card.lines.filter((l) => l.section === 'in')
  const outLines = card.lines.filter((l) => l.section === 'out')
  const owedLines = card.lines.filter((l) => l.section === 'owed')
  const refundsOwedLines = card.lines.filter((l) => l.section === 'refundsOwed')
  const failedLines = card.lines.filter((l) => l.section === 'failed')
  const extrasLines = card.extras
  const dPill = statusPillText(card.status, copy)
  const headline =
    card.status === 'failed'
      ? { label: copy.statusFailedLabel, value: card.failedTotal, tone: 'text-red-200' }
      : card.due > 0
        ? { label: copy.dueLabel, value: card.due, tone: 'text-amber-200' }
        : { label: copy.paidLabel, value: card.paid, tone: 'text-emerald-200' }

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      className="fixed inset-0 z-[80] flex items-end justify-center outline-none sm:items-center sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`${copy.openDetailLabel} · ${card.player}`}
    >
      <span aria-hidden className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="safe-bottom relative max-h-[88dvh] w-full max-w-lg overflow-y-auto rounded-t-[24px] bg-card p-5 ring-1 ring-white/15 sm:rounded-[24px]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-white/45">
              {copy.dayOrdersLabel}
              {card.sportName ? ` · ${card.sportName}` : ''}
            </p>
            <p className="mt-0.5 truncate text-xl font-black tracking-tight text-white">{card.player}</p>
            {card.phone && (
              <p className="mt-0.5 font-mono text-[11px] font-semibold text-white/40 tabular-nums">{card.phone}</p>
            )}
            <div className="mt-1 flex flex-wrap gap-1">
              <Pill pill={dPill} />
            </div>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-[9px] font-extrabold uppercase tracking-[0.14em] text-white/35">
              {headline.label}
            </p>
            <p className={`mt-0.5 text-2xl font-black tracking-tight tabular-nums ${headline.tone}`}>
              {inr(headline.value)}
            </p>
            {card.status !== 'failed' && (
              <p className="mt-0.5 text-[10px] font-bold text-white/45 tabular-nums">
                {copy.paidLabel} {inr(card.paid)} · {copy.totalLabel} {inr(card.total)}
              </p>
            )}
          </div>
        </div>

        {card.slotTimes.length > 0 && (
          <div className="mt-3 rounded-2xl bg-white/[0.02] px-3.5 py-2.5 ring-1 ring-white/10">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/35">{copy.slotLabel}</p>
            <ul className="mt-1 flex flex-wrap gap-1.5">
              {card.slotTimes.map((s, i) => (
                <li
                  key={`${s}-${i}`}
                  className="rounded-lg bg-white/[0.05] px-2 py-1 text-[11px] font-bold text-white/70 tabular-nums ring-1 ring-white/[0.06]"
                >
                  {s}
                </li>
              ))}
            </ul>
          </div>
        )}

        <ul className="mt-3 divide-y divide-white/[0.06] rounded-2xl bg-white/[0.02] px-3.5 ring-1 ring-white/10">
          <DetailRow label={copy.balanceLabel} value={inr(card.balance)} />
          {card.openExtras > 0 && <DetailRow label={copy.extrasTitle} value={inr(card.openExtras)} />}
          <DetailRow label={copy.dueLabel} value={inr(card.due)} tone={card.due > 0 ? 'text-amber-200' : undefined} />
          {card.orderId && <DetailRow label={copy.tableOrderLabel} value={card.orderId} mono />}
          <DetailRow label={copy.tableBookingLabel} value={card.bookingIds.join(', ')} mono wrap />
          {card.createdAt && <DetailRow label={copy.bookedOnLabel} value={bookedAtLabel(card.createdAt)} />}
        </ul>

        {inLines.length > 0 && (
          <section className="mt-3 rounded-2xl bg-white/[0.02] px-3.5 py-2.5 ring-1 ring-white/10">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/35">
              {copy.paymentsLabel} · {inLines.length}
            </p>
            <ul className="mt-1 divide-y divide-white/[0.06]">
              {inLines.map((l, i) => {
                const ms = fmtStamp(l.createdAt)
                return (
                  <li key={`${l.bookingId}-${l.createdAt}-${i}`} className="py-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="break-words text-[12px] font-bold text-white/75 tabular-nums">{l.slot}</p>
                        <p className="mt-0.5 text-[10px] font-semibold text-white/45 tabular-nums">
                          {ms.day} {ms.time} · {methodText(l.method, copy)}
                          {l.chargeLabel ? ` · ${copy.settlesLabel} ${l.chargeLabel}` : ''}
                          {l.note ? ` · ${l.note}` : ''}
                        </p>
                      </div>
                      <span className="shrink-0 text-[12px] font-extrabold text-emerald-200 tabular-nums">
                        +{inr(l.amount)}
                      </span>
                    </div>
                    {l.refundAmount > 0 && (
                      <p className="mt-1 rounded-lg bg-teal-400/[0.07] px-2 py-1 text-[10px] font-bold text-teal-100 ring-1 ring-teal-300/25 tabular-nums">
                        {copy.statusRefundDoneLabel} {inr(l.refundAmount)}
                        {l.refundMethod ? ` · ${methodText(l.refundMethod, copy)}` : ''}
                        {l.refundNote ? ` · ${l.refundNote}` : ''}
                        {l.refundRecordedBy ? ` · ${copy.recordedByLabel} ${l.refundRecordedBy}` : ''}
                      </p>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        {owedLines.length > 0 && (
          <section className="mt-3 rounded-2xl bg-white/[0.02] px-3.5 py-2.5 ring-1 ring-white/10">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/35">
              {copy.dueLabel} · {owedLines.length}
            </p>
            <ul className="mt-1 divide-y divide-white/[0.06]">
              {owedLines.map((l, i) => (
                <li key={`${l.bookingId}-${i}`} className="py-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="break-words text-[12px] font-bold text-white/75 tabular-nums">{l.slot}</p>
                      <p className="mt-0.5 text-[10px] font-semibold text-white/45">
                        {l.shut ? copy.statusShutLabel : copy.statusOwedLabel}
                      </p>
                    </div>
                    <span className="shrink-0 text-[12px] font-extrabold text-amber-200 tabular-nums">
                      {inr(l.totalDue)}
                    </span>
                  </div>
                  <p className="mt-1 text-[10px] font-semibold text-white/45 tabular-nums">
                    {copy.balanceLabel} {inr(l.balance)} · {copy.extrasTitle} {inr(l.openExtras)}
                    {l.extrasList.length > 0
                      ? ` (${l.extrasList.map((c) => `${c.label} ${inr(c.amount)}`).join(' · ')})`
                      : ''}
                  </p>
                  <p className="mt-0.5 text-[10px] font-semibold text-white/45 tabular-nums">
                    {copy.totalLabel} {inr(l.total)} · {copy.paidLabel} {inr(l.paid)}
                    {l.note ? ` · ${copy.tableNoteLabel} ${l.note}` : ''}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        )}

        {outLines.length > 0 && (
          <section className="mt-3 rounded-2xl bg-white/[0.02] px-3.5 py-2.5 ring-1 ring-white/10">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/35">
              {copy.outTitle} · {outLines.length}
            </p>
            <ul className="mt-1 divide-y divide-white/[0.06]">
              {outLines.map((l, i) => {
                const ms = fmtStamp(l.createdAt)
                return (
                  <li key={`${l.bookingId}-${l.createdAt}-${i}`} className="py-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="break-words text-[12px] font-bold text-white/75 tabular-nums">{l.slot}</p>
                        <p className="mt-0.5 text-[10px] font-semibold text-white/45 tabular-nums">
                          {copy.refundedAtLabel}: {ms.day} {ms.time} · {copy.paidByLabel}{' '}
                          {methodText(l.firstHand, copy)} · {copy.refundedToLabel} {methodText(l.method, copy)}
                        </p>
                        {(l.note || l.recordedBy) && (
                          <p className="mt-0.5 text-[10px] font-semibold text-white/45">
                            {l.note ? `${copy.refundNoteLabel}: ${l.note}` : ''}
                            {l.note && l.recordedBy ? ' · ' : ''}
                            {l.recordedBy ? `${copy.recordedByLabel} ${l.recordedBy}` : ''}
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 text-[12px] font-extrabold text-teal-200 tabular-nums">
                        −{inr(l.amount)}
                      </span>
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        {refundsOwedLines.length > 0 && (
          <section className="mt-3 rounded-2xl bg-white/[0.02] px-3.5 py-2.5 ring-1 ring-white/10">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/35">
              {copy.refundsOwedTitle} · {refundsOwedLines.length}
            </p>
            <ul className="mt-1 divide-y divide-white/[0.06]">
              {refundsOwedLines.map((l, i) => (
                <li key={`${l.bookingId}-${i}`} className="flex items-start justify-between gap-3 py-2">
                  <div className="min-w-0">
                    <p className="break-words text-[12px] font-bold text-white/75 tabular-nums">{l.slot}</p>
                    <p className="mt-0.5 text-[10px] font-semibold text-white/45">
                      {copy.statusShutLabel} · {copy.paidByLabel} {methodText(l.firstHand, copy)}
                    </p>
                  </div>
                  <span className="shrink-0 text-[12px] font-extrabold text-violet-200 tabular-nums">
                    {inr(l.amount)}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {failedLines.length > 0 && (
          <section className="mt-3 rounded-2xl bg-white/[0.02] px-3.5 py-2.5 ring-1 ring-white/10">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/35">
              {copy.failedTitle} · {failedLines.length}
            </p>
            <ul className="mt-1 divide-y divide-white/[0.06]">
              {failedLines.map((l, i) => {
                const ms = fmtStamp(l.createdAt)
                return (
                  <li key={`${l.bookingId}-${l.createdAt}-${i}`} className="py-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="break-words text-[12px] font-bold text-white/75 tabular-nums">{l.slot}</p>
                        <p className="mt-0.5 text-[10px] font-semibold text-white/45 tabular-nums">
                          {copy.attemptedAtLabel}: {ms.day} {ms.time} · {methodText(l.method, copy)} ·{' '}
                          {l.status === 'failed' ? copy.statusFailedLabel : copy.statusNotPaidLabel}
                        </p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] font-semibold text-white/45">
                          <span>{copy.tableBookingLabel}</span>
                          <Pill pill={statusPillText(l.bookingStatus ?? null, copy)} />
                        </p>
                      </div>
                      <span className="shrink-0 text-[12px] font-extrabold text-red-200 tabular-nums">
                        {inr(l.amount)}
                      </span>
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        {extrasLines.length > 0 && (
          <section className="mt-3 rounded-2xl bg-white/[0.02] px-3.5 py-2.5 ring-1 ring-white/10">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/35">
              {copy.extrasTitle} · {extrasLines.length}
            </p>
            <ul className="mt-1 divide-y divide-white/[0.06]">
              {extrasLines.map((l, i) => {
                const ms = fmtStamp(l.createdAt)
                return (
                  <li key={`${l.bookingId}-${l.amount}-${i}`} className="py-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="break-words text-[12px] font-bold text-white/75">
                          {l.tag || copy.extrasTitle}
                          {l.orderWide ? ` · ${copy.orderWideLabel}` : ''}
                        </p>
                        <p className="mt-0.5 text-[10px] font-semibold text-white/45 tabular-nums">
                          {l.method
                            ? copy.statusPaidLabel
                            : l.chargeLive === false
                              ? copy.slots.closed
                              : copy.statusUnpaidLabel}
                          {l.method ? ` · ${copy.tableMethodLabel} ${methodText(l.method, copy)}` : ''}
                          {ms.day ? ` · ${copy.chargedAtLabel}: ${ms.day} ${ms.time}` : ''}
                          {l.recordedBy ? ` · ${copy.recordedByLabel} ${l.recordedBy}` : ''}
                        </p>
                      </div>
                      <span className="shrink-0 text-[12px] font-extrabold text-sky-200 tabular-nums">
                        {inr(l.amount)}
                      </span>
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          {card.orderId && (
            <Link
              href={`/super-admin/orders/${card.orderId}`}
              className="flex min-h-[50px] items-center justify-center rounded-2xl bg-red px-5 text-[14px] font-black text-white transition-all hover:brightness-110 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              {copy.openOrderLabel}
            </Link>
          )}
          {card.bookingIds.map((id, i) => (
            <Link
              key={`${id}-${i}`}
              href={`/super-admin/bookings/${id}`}
              className="flex min-h-[50px] items-center justify-center rounded-2xl bg-white/[0.06] px-5 text-[14px] font-extrabold text-white ring-1 ring-white/15 transition-all hover:bg-white/[0.1] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
            >
              {copy.openBookingLabel}
              {card.bookingIds.length > 1 ? ` · …${id.slice(-6)}` : ''}
            </Link>
          ))}
        </div>
        <button
          suppressHydrationWarning
          type="button"
          onClick={onClose}
          className="mt-2 flex min-h-[50px] w-full items-center justify-center rounded-2xl bg-white/[0.04] px-5 text-[14px] font-extrabold text-white/80 ring-1 ring-white/15 transition-all hover:bg-white/[0.08] hover:text-white active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
        >
          {copy.closeLabel}
        </button>
      </div>
    </div>
  )
}
