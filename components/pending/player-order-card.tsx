import Link from 'next/link'
import { ChevronRight, ReceiptText, ShieldCheck, TriangleAlert } from 'lucide-react'
import { PendingPayButton } from '@/components/pending/pending-pay-button'
import type { PaymentCheckoutConfig } from '@/components/lib/razorpay-checkout'

export interface PlayerSlot {
  id: string
  courtName: string
  slotStart: string
  slotEnd: string
  status: string
  amountPaise: number
  paidPaise: number
  cancelReason: string | null
  shut: boolean
}

export interface PlayerCharge {
  id: string
  bookingId: string
  label: string
  amountPaise: number
  status: string
  onOrder: boolean
  slotLive: boolean
}

export interface PlayerOrderRow {
  id: string
  orderId: string | null
  date: string
  sportName: string
  status: string
  slots: number
  liveSlots: number
  slotDetails: PlayerSlot[]
  chargeLines: PlayerCharge[]
  total: number
  paid: number
  due: number
  payableDue: number
  shutDue: number
  paidExtras: number
  totalCollected: number
  hasShutLive?: boolean
  refundTotal: number
}

export interface PlayerOrderCopy {
  slotsLabel: string
  slotLabel: string
  paidLabel: string
  pendingLabel: string
  cancelledLabel: string
  refundDoneLabel: string
  shutLabel: string
  shutChipLabel: string
  slotsPaidLabel: string
  totalCollectedLabel: string
  notChargedLabel: string
  refundLabel: string
  reasonLabel: string
  keptLabel: string
  dueNowLabel: string
  overdueLabel: string
  paidInFullLabel: string
  settledLabel: string
  includesExtrasLabel: string
  viewReceiptLabel: string
  payNowLabel: string
  payOrderLabel: string
  payDoneLabel: string
  payFailedLabel: string
  retryLabel: string
  payPaymentFailedLabel: string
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

function fmtDay(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(y!, m! - 1, d!)
  return {
    day: String(dt.getDate()),
    mon: dt.toLocaleDateString('en-GB', { month: 'short' }),
    wd: dt.toLocaleDateString('en-GB', { weekday: 'short' }),
  }
}

function statusPill(status: string, copy: PlayerOrderCopy, shut = false, compact = false) {
  const base = compact
    ? 'shrink-0 rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-[0.08em] ring-1'
    : 'shrink-0 rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.12em] ring-1'
  if (shut) {
    return <span className={`${base} bg-amber-400/10 text-amber-200 ring-amber-400/30`}>{copy.shutChipLabel}</span>
  }
  if (status === 'paid') {
    return <span className={`${base} bg-emerald-400/10 text-emerald-200 ring-emerald-400/30`}>{copy.paidLabel}</span>
  }
  if (status === 'pending') {
    return <span className={`${base} bg-red/10 text-red-200 ring-red/30`}>{copy.pendingLabel}</span>
  }
  if (status === 'refund-done') {
    return <span className={`${base} bg-teal-400/10 text-teal-100 ring-teal-300/30`}>{copy.refundDoneLabel}</span>
  }
  return <span className={`${base} bg-white/[0.05] text-white/45 ring-white/10`}>{copy.cancelledLabel}</span>
}

function slotChip(s: PlayerSlot, copy: PlayerOrderCopy) {
  if (s.status === 'cancelled') {
    return { cls: 'bg-white/[0.02] text-white/35 ring-white/[0.06]', dot: 'bg-white/25', label: copy.cancelledLabel }
  }
  if (s.status === 'refund-done') {
    return { cls: 'bg-teal-400/[0.06] text-teal-100/80 ring-teal-300/15', dot: 'bg-teal-300', label: copy.refundDoneLabel }
  }
  if (s.shut && (s.status === 'pending' || s.status === 'paid')) {
    return { cls: 'bg-amber-400/[0.07] text-amber-100/85 ring-amber-300/20', dot: 'bg-amber-300', label: copy.shutChipLabel }
  }
  if (s.status === 'pending') {
    return { cls: 'bg-red/[0.05] text-red-100/75 ring-red/15', dot: 'bg-red-300', label: copy.pendingLabel }
  }
  return { cls: 'bg-emerald-400/[0.05] text-emerald-100/75 ring-emerald-300/15', dot: 'bg-emerald-300', label: copy.paidLabel }
}

export function PlayerOrderCard({
  order,
  variant,
  copy,
  dev,
  payment,
  checkoutName,
  player,
  today,
}: {
  order: PlayerOrderRow
  variant: 'owed' | 'paid' | 'shut' | 'history'
  copy: PlayerOrderCopy
  dev: boolean
  payment: PaymentCheckoutConfig
  checkoutName: string
  player?: { name?: string; phone?: string }
  today: string
}) {
  const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`
  const day = fmtDay(order.date)
  const anyOpen = order.slotDetails.some((s) => (s.status === 'pending' || s.status === 'paid') && !s.shut)
  const shutSlotIds = new Set(order.slotDetails.filter((s) => s.shut).map((s) => s.id))
  const chargeClosed = (c: PlayerCharge) =>
    c.status === 'pending' && (c.onOrder ? !anyOpen : !c.slotLive || shutSlotIds.has(c.bookingId))
  const liveSlotDue = order.slotDetails
    .filter((s) => (s.status === 'pending' || s.status === 'paid') && !s.shut)
    .reduce((n, s) => n + Math.max(0, s.amountPaise - s.paidPaise), 0)
  // Same math as `playerTotals`: due now minus live slot balances is
  // exactly the open extras folded into this order.
  const openExtras = Math.max(0, order.payableDue - liveSlotDue)
  const shutCollected = order.slotDetails
    .filter((s) => s.shut)
    .reduce((n, s) => n + Math.max(0, s.paidPaise), 0)
  const paySlot = order.slotDetails.find((s) => (s.status === 'pending' || s.status === 'paid') && !s.shut)
  const slots = [...order.slotDetails].sort(
    (a, b) => a.slotStart.localeCompare(b.slotStart) || a.courtName.localeCompare(b.courtName),
  )
  const slotsShown = slots.slice(0, 6)
  const moreSlots = slots.length - slotsShown.length
  const cancelled = slots.filter((s) => s.status === 'cancelled')
  const overdue = variant === 'owed' && order.date < today
  const receiptHref =
    variant === 'owed' ? `/orders/${order.id}` : `/orders/${order.id}?from=${variant}`
  const historyMoney =
    order.refundTotal > 0
      ? `${copy.refundLabel} ${inr(order.refundTotal)}`
      : order.totalCollected > 0
        ? order.status === 'cancelled'
          ? `${copy.keptLabel} ${inr(order.totalCollected)}`
          : inr(order.totalCollected)
        : null

  if (variant === 'history') {
    return (
      <li className="flex items-center gap-3 rounded-2xl border border-white/[0.07] bg-white/[0.02] px-4 py-3">
        <div className="flex h-12 w-11 shrink-0 flex-col items-center justify-center rounded-xl bg-white/[0.04] ring-1 ring-white/10">
          <span className="text-[8px] font-black uppercase tracking-[0.12em] text-white/35">{day.mon}</span>
          <span className="text-[17px] font-black leading-none text-white tabular-nums">{day.day}</span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13.5px] font-extrabold text-white/85">{order.sportName}</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
            {statusPill(order.status, copy, false, true)}
            <span className="text-[11px] font-bold text-white/45 tabular-nums">
              {order.slots} {order.slots === 1 ? copy.slotLabel : copy.slotsLabel}
              {historyMoney ? ` · ${historyMoney}` : ''}
            </span>
          </div>
        </div>
        <Link
          href={receiptHref}
          aria-label={copy.viewReceiptLabel}
          className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-white/40 ring-1 ring-white/10 transition-all hover:bg-white/[0.05] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.97]"
        >
          <ReceiptText aria-hidden className="h-4 w-4" />
        </Link>
      </li>
    )
  }

  const tone =
    variant === 'owed'
      ? { edge: 'via-red/60', glow: 'bg-red/[0.08]', border: 'border-red/15' }
      : variant === 'shut'
        ? { edge: 'via-amber-300/50', glow: 'bg-amber-300/[0.06]', border: 'border-amber-300/15' }
        : { edge: 'via-emerald-400/50', glow: 'bg-emerald-400/[0.06]', border: 'border-emerald-300/12' }

  return (
    <li
      className={`relative overflow-hidden rounded-[26px] border ${tone.border} bg-[linear-gradient(155deg,rgba(20,37,76,0.78),rgba(7,17,38,0.96))] shadow-[0_24px_60px_-38px_rgba(0,0,0,1)]`}
    >
      <span aria-hidden className={`pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent ${tone.edge} to-transparent`} />
      <span aria-hidden className={`pointer-events-none absolute -right-16 -top-24 h-44 w-44 rounded-full blur-[70px] ${tone.glow}`} />
      <div className="relative p-4 sm:p-5">
        <div className="flex items-start gap-3">
          <div className="flex h-[54px] w-[46px] shrink-0 flex-col items-center justify-center rounded-2xl bg-white/[0.05] ring-1 ring-white/10">
            <span className="text-[9px] font-black uppercase tracking-[0.16em] text-white/40">{day.mon}</span>
            <span className="mt-0.5 text-[22px] font-black leading-none text-white tabular-nums">{day.day}</span>
            <span className="mt-0.5 text-[8px] font-bold uppercase tracking-[0.12em] text-white/25">{day.wd}</span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="truncate text-[17px] font-black tracking-tight text-white">{order.sportName}</p>
                <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] text-white/35">
                  {order.slots} {order.slots === 1 ? copy.slotLabel : copy.slotsLabel}
                </p>
              </div>
              {statusPill(order.status, copy, variant === 'shut')}
            </div>
          </div>
        </div>

        {variant === 'owed' ? (
          <div className="mt-4">
            <div className="flex items-end justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-[9px] font-extrabold uppercase tracking-[0.18em] text-white/35">{copy.dueNowLabel}</p>
                  {overdue && (
                    <span className="rounded-full bg-red/20 px-2 py-0.5 text-[9px] font-black uppercase tracking-[0.1em] text-red-100 ring-1 ring-red/40">
                      {copy.overdueLabel}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[34px] font-black leading-none tracking-tight text-red-200 tabular-nums">
                  {inr(order.payableDue)}
                </p>
                {openExtras > 0 && (
                  <p className="mt-1 text-[10px] font-semibold text-violet-200/70 tabular-nums">
                    {copy.includesExtrasLabel} {inr(openExtras)}
                  </p>
                )}
              </div>
              <div className="text-right">
                <p className="text-[9px] font-extrabold uppercase tracking-[0.14em] text-white/30">{copy.slotsPaidLabel}</p>
                <p className="text-[13px] font-extrabold text-emerald-200/80 tabular-nums">{inr(order.paid)}</p>
              </div>
            </div>
            {order.shutDue > 0 && (
              <p className="mt-2 text-[10px] font-bold text-amber-200/75">{copy.shutLabel}</p>
            )}
          </div>
        ) : variant === 'shut' ? (
          <div className="mt-4 flex items-center gap-3 rounded-2xl bg-amber-400/[0.07] px-3.5 py-3 ring-1 ring-amber-300/25">
            <TriangleAlert aria-hidden className="h-5 w-5 shrink-0 text-amber-200" />
            <div className="min-w-0">
              <p className="text-[13px] font-black text-amber-100">{copy.shutLabel}</p>
              {shutCollected > 0 && (
                <p className="mt-0.5 text-[11px] font-semibold text-amber-100/60 tabular-nums">
                  {copy.paidLabel} {inr(shutCollected)}
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-4 flex items-center gap-3 rounded-2xl bg-emerald-400/[0.06] px-3.5 py-3 ring-1 ring-emerald-300/20">
            <ShieldCheck aria-hidden className="h-5 w-5 shrink-0 text-emerald-200" />
            <div className="min-w-0">
              <p className="text-[13px] font-black text-emerald-100">
                {order.slotDetails.some((s) => s.status === 'cancelled' || s.status === 'refund-done')
                  ? copy.settledLabel
                  : copy.paidInFullLabel}
              </p>
              <p className="mt-0.5 text-[11px] font-semibold text-emerald-100/60 tabular-nums">
                {copy.totalCollectedLabel} · {inr(order.totalCollected)}
              </p>
            </div>
          </div>
        )}

        <div className="mt-3 flex flex-wrap gap-1.5">
          {slotsShown.map((s) => {
            const chip = slotChip(s, copy)
            return (
              <span
                key={s.id}
                className={`inline-flex max-w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-bold ring-1 ${chip.cls}`}
              >
                <span aria-hidden className={`h-1.5 w-1.5 shrink-0 rounded-full ${chip.dot}`} />
                <span className="truncate tabular-nums">{fmtRange(s.slotStart, s.slotEnd)}</span>
                {s.courtName && <span className="truncate text-[9px] font-semibold opacity-60">{s.courtName}</span>}
                <span className="shrink-0 text-[9px] font-black uppercase tracking-[0.06em] opacity-70">
                  {chip.label}
                </span>
              </span>
            )
          })}
          {moreSlots > 0 && (
            <span className="inline-flex items-center rounded-lg bg-white/[0.03] px-2 py-1.5 text-[10px] font-black text-white/35 ring-1 ring-white/[0.06]">
              +{moreSlots}
            </span>
          )}
        </div>

        {cancelled.map((s) => (
          <p key={s.id} className="mt-1.5 text-[10px] font-semibold leading-snug text-white/40">
            <span className="font-extrabold text-white/55">{fmtRange(s.slotStart, s.slotEnd)}</span>
            {' · '}
            {copy.cancelledLabel}
            {s.cancelReason ? ` · ${copy.reasonLabel}: ${s.cancelReason}` : ''}
            {s.paidPaise > 0 ? ` · ${copy.keptLabel} ${inr(s.paidPaise)}` : ''}
          </p>
        ))}

        {order.chargeLines.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {order.chargeLines.map((c) => (
              <span
                key={c.id}
                className={`inline-flex max-w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-[10px] font-bold ring-1 ${
                  c.status === 'paid'
                    ? 'bg-emerald-400/[0.05] text-emerald-100/70 ring-emerald-300/15'
                    : chargeClosed(c)
                      ? 'bg-white/[0.02] text-white/35 ring-white/[0.05]'
                      : 'bg-violet-400/[0.06] text-violet-100/80 ring-violet-300/15'
                }`}
              >
                <span className="truncate">{c.label}</span>
                <span className="shrink-0 tabular-nums">{inr(c.amountPaise)}</span>
                <span className="shrink-0 text-[9px] font-black uppercase tracking-wide opacity-60">
                  {c.status === 'paid' ? copy.paidLabel : chargeClosed(c) ? copy.notChargedLabel : copy.pendingLabel}
                </span>
              </span>
            ))}
          </div>
        )}

        <div className="mt-3 flex flex-col gap-2">
          {variant === 'owed' && order.payableDue > 0 && (
            <PendingPayButton
              orderId={order.orderId ?? undefined}
              bookingId={!order.orderId ? paySlot?.id : undefined}
              amountPaise={order.payableDue}
              dev={dev}
              payment={payment}
              checkoutName={checkoutName}
              player={player}
              copy={{
                payNowLabel: copy.payNowLabel,
                payOrderLabel: copy.payOrderLabel,
                payDoneLabel: copy.payDoneLabel,
                payFailedLabel: copy.payFailedLabel,
                retryLabel: copy.retryLabel,
                payPaymentFailedLabel: copy.payPaymentFailedLabel,
              }}
            />
          )}
          <Link
            href={receiptHref}
            className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-white/[0.04] px-4 text-[12px] font-extrabold text-white/70 ring-1 ring-white/10 transition-all hover:bg-white/[0.07] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99]"
          >
            <ReceiptText aria-hidden className="h-4 w-4" />
            {copy.viewReceiptLabel}
            <ChevronRight aria-hidden className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </li>
  )
}
