import Link from 'next/link'
import { cookies } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft, CircleCheck, Clock, Undo2, X } from 'lucide-react'
import { ExtraChargeForm } from '@/components/super-admin/extra-charge-form'
import { RecordPaymentForm } from '@/components/super-admin/record-payment-form'
import { CancelOrderButton } from '@/components/super-admin/cancel-order-button'
import { RestoreOrderButton } from '@/components/super-admin/restore-order-button'
import { getClosures, getCourts, getExtraChargesByBooking, getOrderById, getOrderReceipt, getPaymentsByBooking, getSports, getUi } from '@/data/site'
import { closureForBlock } from '@/lib/closures'

export const dynamic = 'force-dynamic'

function fmtDay(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(y!, m! - 1, d!)
  return `${dt.toLocaleDateString('en-GB', { weekday: 'short' })} ${dt.getDate()} ${dt.toLocaleDateString('en-GB', { month: 'short' })}`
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
  if (a.ap === b.ap) return `${a.text} – ${b.text} ${a.ap}`
  return `${a.text} ${a.ap} – ${b.text} ${b.ap}`
}

function fmtStamp(iso: string) {
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return iso
  return `${dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, ${dt
    .toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true })
    .toUpperCase()}`
}

// The booking form of ONE order — the same form the single-booking room
// uses, for the whole sale. A counter booking of four slots is one
// order, so it gets ONE form: one customer, one set of totals, one
// extra-charges section, one cancel for the order, and one payment for
// the whole balance. Each slot stays one tap away in its own room.
// Shared by both staff roles; `basePath` keeps the room inside the
// console the staff member actually signed into.
export async function OrderForm({
  orderId,
  basePath = '/super-admin',
}: {
  orderId: string
  basePath?: string
}) {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session || (session.role !== 'admin' && session.role !== 'super-admin')) {
    redirect(session ? '/dashboard' : basePath === '/admin' ? '/admin/login' : '/super-admin/login')
  }

  const [ui, sports, receipt, orderRow, closures] = await Promise.all([
    getUi(),
    getSports(),
    getOrderReceipt(orderId),
    getOrderById(orderId),
    getClosures(),
  ])
  if (!receipt || receipt.bookings.length === 0) notFound()

  const courtsBySport = await Promise.all(sports.map((s: { slug: string }) => getCourts(s.slug)))
  const courtName = new Map<string, string>()
  const courtSport = new Map<string, string>()
  const sportName = new Map<string, string>()
  sports.forEach((s: { slug: string; name: string }, i: number) => {
    sportName.set(s.slug, s.name)
    for (const c of courtsBySport[i] as Array<{ id: string; name: string; sportId?: string }>) {
      courtName.set(c.id, c.name)
      courtSport.set(c.id, c.sportId ?? s.slug)
    }
  })

  const bookings = receipt.bookings as Array<{
    id: string
    userPhone: string
    customerName: string
    sportSlug: string
    courtId: string
    date: string
    slotStart: string
    slotEnd: string
    amountPaise: number
    paidPaise: number
    status: string
    cancelReason?: string
  }>
  const [paysByBooking, chargesByBooking] = await Promise.all([
    Promise.all(bookings.map((b) => getPaymentsByBooking(b.id))),
    Promise.all(bookings.map((b) => getExtraChargesByBooking(b.id))),
  ])

  const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`
  const s = ui.staff
  const o = ui.order

  const total = bookings.reduce((n, b) => n + b.amountPaise, 0)
  const paid = bookings.reduce((n, b) => n + b.paidPaise, 0)
  const chargeLines = chargesByBooking.flatMap((list, i) =>
    (list as Array<{ id: string; label: string; amountPaise: number; status: string; paymentMode: string; recordedBy: string; orderId?: string }>).map((c) => ({
      ...c,
      bookingId: bookings[i]!.id,
    })),
  )
  const open = bookings.filter((b) => b.status === 'pending' || b.status === 'paid')
  const openIds = new Set(open.map((b) => b.id))
  const chargeIsClosed = (c: { status: string; bookingId: string; orderId?: string }) =>
    c.status !== 'paid' && !(c.orderId ? openIds.size > 0 : openIds.has(c.bookingId))
  // A slot charge lives with its slot; an order charge lives with the
  // order. So the order's charges = open charges of its live slots +
  // open charges raised on the order itself.
  const chargesDue = chargeLines
    .filter((c) => c.status === 'pending')
    .filter((c) => (c as { orderId?: string }).orderId || openIds.has(c.bookingId))
    .reduce((n, c) => n + c.amountPaise, 0)
  const balance = open.reduce((n, b) => n + Math.max(0, b.amountPaise - b.paidPaise), 0)
  const dueNow = balance + chargesDue
  const { orderStatus } = await import('@/lib/orders.js')
  const status = orderStatus(bookings, chargesDue > 0) as 'paid' | 'pending' | 'cancelled' | 'refund-done' | 'created'
  // A reason belongs to the slots it was given to. It is shown as the
  // ORDER's reason only when every closed slot carries that same reason
  // (a whole-order cancel); a single cancelled slot shows it on its row.
  const closedBookings = bookings.filter((b) => b.status === 'cancelled' || b.status === 'refund-done')
  const closedReasons = [...new Set(closedBookings.map((b) => b.cancelReason).filter((r): r is string => typeof r === 'string' && r.length > 0))]
  const orderReason = closedBookings.length > 0 && closedReasons.length === 1 ? closedReasons[0]! : null
  const customer = orderRow?.customerName ?? bookings[0]!.customerName
  const phone = orderRow?.userPhone ?? bookings[0]!.userPhone
  const first = bookings[0]!
  const liveSlots = open.length

  // One sale, one payment line: the per-slot payment rows of an order
  // are one payment to the reader.
  const byHand = new Map<string, { amountPaise: number; method: string; createdAt: string; count: number }>()
  for (const list of paysByBooking) {
    for (const p of list as Array<{ amountPaise: number; status: string; method: string; createdAt: string }>) {
      if (p.status !== 'captured') continue
      const at = byHand.get(p.method)
      if (at) {
        at.amountPaise += p.amountPaise
        at.count += 1
        if (p.createdAt < at.createdAt) at.createdAt = p.createdAt
      } else {
        byHand.set(p.method, { amountPaise: p.amountPaise, method: p.method, createdAt: p.createdAt, count: 1 })
      }
    }
  }
  const paymentLines = [...byHand.values()].sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1))
  const dayParts = fmtDay(first.date).split(' ')
  const statusPill =
    status === 'paid'
      ? 'bg-emerald-400/15 text-emerald-200 ring-emerald-400/40'
      : status === 'pending'
        ? 'bg-red/15 text-red-200 ring-red/40'
        : status === 'refund-done'
          ? 'bg-teal-400/15 text-teal-100 ring-teal-300/40'
          : 'bg-white/[0.06] text-white/50 ring-white/15'
  const statusText =
    status === 'paid'
      ? s.bookingsPaidLabel
      : status === 'pending'
        ? s.bookingsPendingLabel
        : status === 'refund-done'
          ? s.bookingsRefundDoneLabel
          : s.bookingsCancelledLabel

  return (
    <section className="mx-auto max-w-5xl px-4 py-6">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-3">
        <Link
          href={`${basePath}/orders/${orderId}`}
          aria-label={s.bookingsBackLabel}
          className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-white/70 ring-1 ring-white/15 transition-all hover:bg-white/[0.05] hover:text-white active:scale-[0.99]"
        >
          <ArrowLeft aria-hidden className="h-5 w-5" />
        </Link>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-red-300/80">{s.bookingsHeading}</p>
          <h1 className="mt-0.5 truncate text-2xl font-black tracking-tight text-white">
            {customer} <span className="text-base font-semibold text-white/40 tabular-nums">{phone}</span>
          </h1>
        </div>
        <span className={`shrink-0 rounded-full px-3.5 py-1.5 text-[11px] font-black uppercase tracking-wide ring-1 ${statusPill}`}>
          {statusText}
        </span>
      </div>

      {/* Hero: the sale in one look */}
      <div className="relative mt-4 overflow-hidden rounded-3xl bg-gradient-to-b from-white/[0.06] to-white/[0.015] ring-1 ring-white/10">
        <span aria-hidden className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-white/25 to-transparent" />
        <div className="flex flex-wrap items-start gap-4 p-5">
          <div
            aria-hidden
            className={`flex w-[68px] shrink-0 flex-col items-center justify-center rounded-2xl py-3 ring-1 ${
              status === 'paid'
                ? 'bg-emerald-400/10 ring-emerald-400/30'
                : status === 'pending'
                  ? 'bg-red/[0.12] ring-red/30'
                  : 'bg-white/[0.04] ring-white/10'
            }`}
          >
            <span className="text-[26px] font-black leading-none text-white tabular-nums">{dayParts[1]}</span>
            <span className="mt-1 text-[10px] font-extrabold uppercase tracking-[0.12em] text-white/45">{dayParts[2]}</span>
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-extrabold uppercase tracking-[0.14em] text-white/45">
              {sportName.get(first.sportSlug) ?? first.sportSlug}
            </p>
            <p className="mt-1 text-[17px] font-black text-white">{fmtDay(first.date)}</p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="rounded-full bg-white/[0.05] px-2.5 py-1 text-[11px] font-extrabold text-white/65 ring-1 ring-white/10 tabular-nums">
                {bookings.length} {s.bookingsOrderSlotsLabel}
              </span>
              <span className="rounded-full bg-white/[0.05] px-2.5 py-1 text-[11px] font-extrabold text-white/65 ring-1 ring-white/10">
                {first.courtId ? (courtName.get(first.courtId) ?? first.courtId) : ''}
                {bookings.length > 1 ? ` +${bookings.length - 1}` : ''}
              </span>
              {orderRow?.source === 'counter' && (
                <span className="rounded-full bg-sky-400/15 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide text-sky-200 ring-1 ring-sky-400/40">
                  {s.bookingsOrderCounterLabel}
                </span>
              )}
            </div>
            {orderReason && (
              <p className="mt-2 text-[12px] font-semibold leading-relaxed text-white/55">
                <span className="font-extrabold uppercase tracking-wide text-white/35">{ui.order.cancelReasonLabel}: </span>
                {orderReason}
              </p>
            )}
            <p className="mt-2 truncate font-mono text-[10px] font-semibold text-white/30">
              {o.orderLabel}: {orderId}
            </p>
          </div>
          {/* Money strip */}
          <div className="grid w-full shrink-0 grid-cols-2 gap-1.5 sm:w-[300px]">
            {(
              [
                [s.bookingsTotalLabel, inr(total), 'text-white'],
                [s.bookingsPaidRowLabel, inr(paid), 'text-emerald-200'],
                [s.bookingsBalanceLabel, inr(balance), balance > 0 ? 'text-red-200' : 'text-white/50'],
                [o.totalBalanceLabel, inr(dueNow), dueNow > 0 ? 'text-red-100' : 'text-emerald-100'],
              ] as const
            ).map(([label, value, tone]) => (
              <div key={label} className="rounded-xl bg-white/[0.04] px-3 py-2 ring-1 ring-white/[0.07]">
                <p className="text-[9px] font-extrabold uppercase tracking-[0.12em] text-white/40">{label}</p>
                <p className={`mt-0.5 truncate text-[14px] font-black tabular-nums ${tone}`}>{value}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="mt-4 grid items-start gap-4 md:grid-cols-5">
        {/* Actions — one of each for the whole order */}
        <div className="space-y-3 md:col-span-2">
          <div className="overflow-hidden rounded-2xl bg-white/[0.03] ring-1 ring-white/10">
            <div className="border-b border-white/10 px-4 py-3">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-white/45">{s.bookingsHeading}</p>
            </div>
            <div className="space-y-3 p-4">
              {balance > 0 && (status === 'paid' || status === 'pending') && (
                <RecordPaymentForm
                  bookingId={first.id}
                  orderId={orderId}
                  balancePaise={balance}
                  copy={{
                    openLabel: s.recordOpenLabel,
                    amountLabel: s.recordAmountLabel,
                    amountHint: s.recordAmountHint,
                    currentLabel: s.recordCurrentLabel,
                    modeLabel: s.recordModeLabel,
                    cashLabel: s.refundCashLabel,
                    gpayLabel: s.refundGPayLabel,
                    confirmLabel: s.recordConfirmLabel,
                    cancelLabel: s.recordCancelLabel,
                    doneTitle: s.recordDoneTitle,
                    errLabel: s.recordFailedLabel,
                    errAmountLabel: s.recordErrAmountLabel,
                  }}
                />
              )}
              {(status === 'paid' || status === 'pending') && paid > 0 && liveSlots > 0 && (
                <div>
                  <p className="mb-1.5 text-[11px] font-extrabold uppercase tracking-[0.14em] text-white/40">{s.bookingsOrderCancelLabel}</p>
                  <CancelOrderButton
                    orderId={orderId}
                    count={liveSlots}
                    copy={{
                      cancelLabel: s.bookingsOrderCancelLabel,
                      confirmBody: s.bookingsOrderCancelBody,
                      yesLabel: s.bookingsCancelYesLabel,
                      noLabel: s.bookingsCancelNoLabel,
                      doneTitle: s.bookingsOrderCancelledTitle,
                      failedLabel: s.bookingsFailedLabel,
                      reasonLabel: s.bookingsCancelReasonLabel,
                      reasonPlaceholder: s.bookingsCancelReasonPlaceholder,
                    }}
                  />
                </div>
              )}
              {balance <= 0 && status !== 'paid' && status !== 'pending' && (
                <p className="text-[13px] font-semibold text-white/45">—</p>
              )}
              {closedBookings.some((b) => b.status === 'cancelled') && (
                <div>
                  <p className="mb-1.5 text-[11px] font-extrabold uppercase tracking-[0.14em] text-white/40">
                    {s.bookingsOrderRestoreLabel}
                  </p>
                  <RestoreOrderButton
                    orderId={orderId}
                    count={closedBookings.filter((b) => b.status === 'cancelled').length}
                    copy={{
                      restoreLabel: s.bookingsOrderRestoreLabel,
                      confirmBody: s.bookingsRestoreBody,
                      yesLabel: s.bookingsRestoreYesLabel,
                      noLabel: s.bookingsCancelNoLabel,
                      doneTitle: s.bookingsRestoredTitle,
                      takenLabel: s.bookingsRestoreTakenLabel,
                      closedLabel: s.bookingsRestoreClosedLabel,
                      elapsedLabel: s.bookingsRestoreElapsedLabel,
                      goneLabel: s.bookingsRestoreGoneLabel,
                    }}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Payments */}
          <div className="overflow-hidden rounded-2xl bg-white/[0.03] ring-1 ring-white/10">
            <div className="border-b border-white/10 px-4 py-3">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-white/45">{o.paymentsTitle}</p>
            </div>
            <ul className="divide-y divide-white/[0.06] px-4">
              {paymentLines.map((p) => (
                <li key={`${p.method}-${p.createdAt}`} className="flex items-center justify-between gap-3 py-3">
                  <span className="min-w-0">
                    <span className="block text-[14px] font-black text-white tabular-nums">{inr(p.amountPaise)}</span>
                    <span className="mt-0.5 block truncate text-[11px] font-semibold capitalize text-white/45 tabular-nums">
                      {p.method} · captured · {fmtStamp(p.createdAt)}
                    </span>
                  </span>
                  <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_10px_rgba(52,211,153,0.8)]" />
                </li>
              ))}
              {paymentLines.length === 0 && <li className="py-3 text-[13px] font-semibold text-white/45">—</li>}
            </ul>
          </div>
        </div>

        <div className="space-y-3 md:col-span-3">
          {/* Extra charges — ONE section for the whole order */}
          <div className="overflow-hidden rounded-2xl bg-white/[0.03] ring-1 ring-white/10">
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-white/45">{s.bookingsChargesTitle}</p>
              <span className="rounded-full bg-white/[0.05] px-2 py-0.5 text-[10px] font-extrabold text-white/50 ring-1 ring-white/10 tabular-nums">
                {chargeLines.length}
              </span>
            </div>
            <div className="p-4">
              <ExtraChargeForm
                bookingId={first.id}
                orderId={orderId}
                charges={chargeLines.map((c) => ({
                  id: c.id,
                  label: c.label,
                  amountPaise: c.amountPaise,
                  recordedBy: c.recordedBy ?? '',
                  paymentMode: c.paymentMode ?? 'pending',
                  status: c.status,
                  closed: chargeIsClosed(c),
                }))}
                copy={{
                  addTitle: s.chargesAddTitle,
                  labelLabel: s.chargesLabelLabel,
                  labelPlaceholder: s.chargesLabelPlaceholder,
                  amountLabel: s.chargesAmountLabel,
                  modeLabel: s.chargesModeLabel,
                  modePendingLabel: s.chargesModePendingLabel,
                  modeCashLabel: s.chargesModeCashLabel,
                  modeOnlineLabel: s.chargesModeOnlineLabel,
                  saveLabel: s.chargesSaveLabel,
                  editLabel: s.chargesEditLabel,
                  savedTitle: s.chargesSavedTitle,
                  errLabel: s.chargesErrLabel,
                  errAmountLabel: s.chargesErrAmountLabel,
                  cancelLabel: s.chargesCancelLabel,
                  cancelConfirmBody: s.chargesCancelConfirmBody,
                  keepLabel: s.chargesKeepLabel,
                  recordedByLabel: ui.money.recordedByLabel,
                  closedLabel: s.chargesClosedLabel,
                }}
              />
            </div>
          </div>

          {/* Slots — one row each, opened on demand */}
          <div className="overflow-hidden rounded-2xl bg-white/[0.03] ring-1 ring-white/10">
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
              <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-white/45">{s.bookingsOrderSlotsLabel}</p>
              <span className="rounded-full bg-white/[0.05] px-2 py-0.5 text-[10px] font-extrabold text-white/50 ring-1 ring-white/10 tabular-nums">
                {bookings.length}
              </span>
            </div>
            <ul className="divide-y divide-white/[0.06]">
              {bookings.map((b) => {
                const shut =
                  b.status !== 'refund-done' &&
                  closureForBlock(
                    (closures as Array<{ date: string; sport: string | null; court: string | null; start: string | null; end: string | null }>).filter(
                      (c) => c.date === b.date,
                    ),
                    { sportId: courtSport.get(b.courtId) ?? b.sportSlug, courtId: b.courtId, start: b.slotStart },
                  ) !== null
                const tone =
                  b.status === 'paid'
                    ? 'bg-emerald-400'
                    : b.status === 'pending'
                      ? 'bg-red'
                      : b.status === 'refund-done'
                        ? 'bg-teal-300'
                        : 'bg-white/25'
                const rowTint =
                  b.status === 'paid'
                    ? 'bg-emerald-500/[0.03]'
                    : b.status === 'pending'
                      ? 'bg-red/[0.04]'
                      : b.status === 'refund-done'
                        ? 'bg-teal-400/[0.03]'
                        : 'bg-white/[0.015]'
                const pill =
                  b.status === 'paid'
                    ? 'bg-emerald-400/10 text-emerald-200 ring-emerald-400/30'
                    : b.status === 'pending'
                      ? 'bg-red/10 text-red-200 ring-red/30'
                      : b.status === 'refund-done'
                        ? 'bg-teal-400/10 text-teal-100 ring-teal-300/40'
                        : 'bg-white/[0.05] text-white/50 ring-white/10'
                const Icon = b.status === 'paid' ? CircleCheck : b.status === 'pending' ? Clock : b.status === 'refund-done' ? Undo2 : X
                const label =
                  b.status === 'paid'
                    ? s.bookingsPaidLabel
                    : b.status === 'pending'
                      ? s.bookingsPendingLabel
                      : b.status === 'refund-done'
                        ? s.bookingsRefundDoneLabel
                        : s.bookingsCancelledLabel
                return (
                  <li key={b.id} className={`flex items-center gap-3 px-4 py-3 transition-colors ${rowTint}`}>
                    <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${tone}`} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-extrabold text-white tabular-nums">
                        {fmtRange(b.slotStart, b.slotEnd)}
                      </span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-white/45">{courtName.get(b.courtId) ?? b.courtId}</span>
                        <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide ring-1 ${pill}`}>
                          <Icon aria-hidden className="h-2.5 w-2.5" />
                          {label}
                        </span>
                        {shut && (
                          <span className="rounded-full bg-amber-400/10 px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wide text-amber-200 ring-1 ring-amber-400/40">
                            {s.bookingsShutLabel}
                          </span>
                        )}
                      </span>
                      {b.cancelReason && (
                        <span className="mt-1 block truncate text-[11px] font-semibold italic text-white/40">
                          {ui.order.cancelReasonLabel}: “{b.cancelReason}”
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-[13px] font-black text-white tabular-nums">{inr(b.amountPaise)}</span>
                      {b.paidPaise > 0 && (
                        <span className="mt-0.5 block text-[10px] font-bold text-emerald-200/80 tabular-nums">
                          {s.bookingsPaidRowLabel} {inr(b.paidPaise)}
                        </span>
                      )}
                    </span>
                    <Link
                      href={`${basePath}/bookings/${b.id}`}
                      aria-label={`${s.bookingsOrderOpenSlotLabel} ${fmtRange(b.slotStart, b.slotEnd)}`}
                      className="flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl px-2.5 text-[12px] font-extrabold text-white/60 ring-1 ring-white/10 transition-all hover:bg-white/[0.05] hover:text-white active:scale-[0.98]"
                    >
                      {s.bookingsOrderOpenSlotLabel} <span aria-hidden>›</span>
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        </div>
      </div>
    </section>
  )
}
