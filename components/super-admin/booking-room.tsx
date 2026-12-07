import Link from 'next/link'
import { cookies } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { ExtraChargeForm } from '@/components/super-admin/extra-charge-form'
import { CancelBookingButton } from '@/components/super-admin/cancel-booking-button'
import { RecordPaymentForm } from '@/components/super-admin/record-payment-form'
import { RestoreBookingButton } from '@/components/super-admin/restore-booking-button'
import {
  getBooking,
  getClosures,
  getCourts,
  getExtraChargesByBooking,
  getPaymentsByBooking,
  getRefundsByBooking,
  getSports,
  getUi,
} from '@/data/site'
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
  if (a.ap === b.ap) return `${a.text} – ${b.text} ${b.ap}`
  return `${a.text} ${a.ap} – ${b.text} ${b.ap}`
}

function fmtStamp(iso: string) {
  const dt = new Date(iso)
  if (Number.isNaN(dt.getTime())) return iso
  return `${dt.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, ${dt
    .toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true })
    .toUpperCase()}`
}

// Staff booking room: one reservation with its player, slot, money,
// payments, and extra charges. Extra-charge adds and cancel actions
// land here next — the room is built for them, not around them.
// Shared by both staff roles; `basePath` keeps the room inside the
// console the staff member actually signed into.
export async function BookingRoom({
  bookingId,
  basePath = '/super-admin',
}: {
  bookingId: string
  basePath?: string
}) {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session || (session.role !== 'admin' && session.role !== 'super-admin')) {
    redirect(session ? '/dashboard' : basePath === '/admin' ? '/admin/login' : '/super-admin/login')
  }

  const id = bookingId
  const [ui, sports, booking] = await Promise.all([getUi(), getSports(), getBooking(id)])
  if (!booking) notFound()
  const [courts, payments, charges, refunds, closures] = await Promise.all([
    getCourts(booking.sportSlug),
    getPaymentsByBooking(booking.id),
    getExtraChargesByBooking(booking.id),
    getRefundsByBooking(booking.id),
    getClosures(),
  ])
  const court = courts.find((c: { id: string }) => c.id === booking.courtId)
  const sport = sports.find((s: { slug: string }) => s.slug === booking.sportSlug)
  const shut =
    booking.status !== 'refund-done' &&
    closureForBlock(
      (closures as Array<{ date: string; sport: string | null; court: string | null; start: string | null; end: string | null; note: string }>).filter(
        (c) => c.date === booking.date,
      ),
      { sportId: (court as { sportId?: string } | undefined)?.sportId ?? booking.sportSlug, courtId: booking.courtId, start: booking.slotStart },
    ) !== null

  const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`
  const s = ui.staff
  // Refund rows name both sides of the money: the hand it left by, and
  // the pocket it came from (first captured payment on this booking).
  const moneyWord = (m: string | null | undefined) =>
    m === 'cash' ? s.refundCashLabel : m === 'gpay' ? s.refundGPayLabel : m ? ui.money.onlineLabel : ''
  const origCaptured = (payments as Array<{ status: string; method: string; createdAt: string }>)
    .filter((x) => x.status === 'captured')
    .sort((x, y) => (x.createdAt < y.createdAt ? -1 : 1))[0]
  const refundMethodText = (() => {
    const rm = (refunds[0] as { method: string } | undefined)?.method ?? null
    const om = origCaptured ? origCaptured.method : null
    if (om && rm && om !== rm) return `${moneyWord(om)} \u2192 ${moneyWord(rm)}`
    return moneyWord(rm)
  })()
  const balance = booking.amountPaise - booking.paidPaise
  const liveSlot = booking.status === 'pending' || booking.status === 'paid'
  const openCharges = !liveSlot
    ? []
    : (
        charges as Array<{ id: string; label: string; amountPaise: number; status: string; paymentMode: string }>
      ).filter((c) => c.status === 'pending' && c.paymentMode === 'pending')
  const chargesDue = openCharges.reduce((n, c) => n + c.amountPaise, 0)
  const dueNow = balance + chargesDue

  return (
    <section className="mx-auto max-w-5xl px-4 py-6">
      <div className="flex items-center gap-3">
        <Link
          href={`${basePath}/bookings`}
          aria-label={s.bookingsBackLabel}
          className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full text-white/70 ring-1 ring-white/15 transition-all hover:bg-white/[0.05] hover:text-white active:scale-[0.99]"
        >
          <ArrowLeft aria-hidden className="h-5 w-5" />
        </Link>
        <div className="min-w-0">
          <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-red-300">{s.bookingsHeading}</p>
          <h1 className="truncate text-xl font-black tracking-tight text-white">
            {booking.customerName} <span className="font-semibold text-white/45 tabular-nums">{booking.userPhone}</span>
          </h1>
        </div>
      </div>

      <div className="mt-5 grid items-start gap-4 md:grid-cols-5">
        <div className="md:col-span-2">
          <div className="rounded-[24px] bg-white/[0.03] px-5 py-5 ring-1 ring-white/10 shadow-[0_18px_50px_rgba(0,0,0,0.4)]">
            <p className="text-[11px] font-extrabold uppercase tracking-[0.18em] text-white/45">
              {sport?.name ?? booking.sportSlug} · {court?.name ?? booking.courtId}
            </p>
            <p className="mt-1 text-[28px] font-black tracking-tight text-white">{fmtDay(booking.date)}</p>
            <p className="mt-0.5 text-[15px] font-bold text-white/60 tabular-nums">
              {fmtRange(booking.slotStart, booking.slotEnd)}
            </p>
            <p
              className={`mt-3 inline-block rounded-full px-3 py-1 text-[12px] font-black ${
                booking.status === 'paid'
                  ? 'bg-emerald-400/15 text-emerald-200 ring-1 ring-emerald-400/40'
                  : booking.status === 'pending'
                    ? 'bg-red/15 text-red-200 ring-1 ring-red/40'
                    : booking.status === 'refund-done'
                      ? 'bg-teal-400/15 text-teal-100 ring-1 ring-teal-300/40'
                      : 'bg-white/[0.06] text-white/50 ring-1 ring-white/15'
              }`}
            >
              {booking.status === 'paid'
                ? s.bookingsPaidLabel
                : booking.status === 'pending'
                  ? s.bookingsPendingLabel
                  : booking.status === 'refund-done'
                    ? s.bookingsRefundDoneLabel
                    : s.bookingsCancelledLabel}
            </p>
            {shut && (
              <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-amber-400/10 px-3 py-1.5 text-[11px] font-extrabold uppercase tracking-[0.12em] text-amber-200 ring-1 ring-amber-400/40">
                <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-amber-300" />
                {s.bookingsShutLabel}
              </p>
            )}
            {typeof booking.cancelReason === 'string' && booking.cancelReason.length > 0 && (
              <p className="mt-2 text-[13px] font-semibold leading-relaxed text-white/60">
                <span className="font-extrabold text-white/40">{ui.order.cancelReasonLabel}: </span>
                {booking.cancelReason}
              </p>
            )}
          </div>

          <div className="mt-3 space-y-1.5 rounded-2xl bg-white/[0.03] px-4 py-3.5 text-[13px] font-bold tabular-nums ring-1 ring-white/10">
            <p className="flex items-center justify-between text-white/70">
              <span>{s.bookingsTotalLabel}</span>
              <span className="text-white">{inr(booking.amountPaise)}</span>
            </p>
            <p className="flex items-center justify-between text-white/70">
              <span>{s.bookingsPaidRowLabel}</span>
              <span className="text-emerald-200">{inr(booking.paidPaise)}</span>
            </p>
            {balance > 0 && liveSlot && openCharges.length === 0 && (
              <p className="flex items-center justify-between text-white">
                <span>{s.bookingsBalanceLabel}</span>
                <span className="text-base font-black">{inr(balance)}</span>
              </p>
            )}
            {openCharges.length > 0 && (
              <div className="border-t border-dashed border-white/10 pt-1.5">
                {openCharges.map((c) => (
                  <p key={c.id} className="flex items-center justify-between gap-2 text-white/70">
                    <span className="truncate">+ {c.label}</span>
                    <span className="shrink-0 text-white">{inr(c.amountPaise)}</span>
                  </p>
                ))}
                <p className="flex items-center justify-between pt-1 text-white">
                  <span>{s.bookingsBalanceLabel}</span>
                  <span className="text-base font-black">{inr(dueNow)}</span>
                </p>
              </div>
            )}
            <p className="flex items-center justify-between text-white/45">
              <span>{s.bookingsOrderLabel}</span>
              {payments[0]?.orderId ? (
                <Link
                  href={`${basePath}/orders/${payments[0].orderId as string}`}
                  className="rounded-lg bg-white/[0.03] px-2.5 py-1.5 font-mono text-[12px] font-bold text-red-300 ring-1 ring-white/10 transition-all hover:border-red-400/40 hover:bg-white/[0.07] hover:text-red-200"
                >
                  {payments[0].orderId as string}
                </Link>
              ) : (
                <span className="font-mono text-[12px]">—</span>
              )}
            </p>
            {booking.status === 'refund-done' && refunds.length > 0 && (
              <div className="flex flex-col gap-1 text-teal-100">
                <p className="flex items-center justify-between gap-2">
                  <span>{s.refundsTitleLabel}</span>
                  <span className="text-base font-black tabular-nums">
                    {inr((refunds[0] as { amountPaise: number }).amountPaise)} · {refundMethodText}
                  </span>
                </p>
                {typeof (refunds[0] as { note?: string }).note === 'string' && ((refunds[0] as { note?: string }).note as string).length > 0 && (
                  <p className="break-words text-[12px] font-semibold leading-snug text-teal-100/75">
                    {(refunds[0] as { note?: string }).note}
                  </p>
                )}
              </div>
            )}
          </div>
          {balance > 0 && (booking.status === 'pending' || booking.status === 'paid') && !shut && (
            <div className="mt-3">
              <RecordPaymentForm
                bookingId={booking.id}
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
            </div>
          )}
          {booking.paidPaise > 0 && (booking.status === 'pending' || booking.status === 'paid') && (
            <CancelBookingButton
              bookingId={booking.id}
              copy={{
                cancelLabel: s.bookingsCancelLabel,
                confirmBody: s.bookingsCancelBody,
                yesLabel: s.bookingsCancelYesLabel,
                noLabel: s.bookingsCancelNoLabel,
                doneTitle: s.bookingsCancelledTitle,
                failedLabel: s.bookingsFailedLabel,
                reasonLabel: s.bookingsCancelReasonLabel,
                reasonPlaceholder: s.bookingsCancelReasonPlaceholder,
              }}
            />
          )}
          {booking.status === 'cancelled' && (
            <RestoreBookingButton
              bookingId={booking.id}
              copy={{
                restoreLabel: s.bookingsRestoreLabel,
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
          )}
        </div>

        <div className="md:col-span-3">
          <h2 className="text-lg font-extrabold text-white">{s.bookingsPaymentsTitle}</h2>
          <ul className="mt-3 space-y-0 rounded-2xl bg-white/[0.02] px-4 ring-1 ring-white/10">
            {payments.map(
              (p: {
                id: string
                amountPaise: number
                status: string
                method: string
                razorpayPaymentId: string
                createdAt: string
              }, i: number, arr: unknown[]) => (
                <li key={p.id} className="relative flex gap-3 py-3.5">
                  {i < arr.length - 1 && (
                    <span aria-hidden className="absolute bottom-0 left-[7px] top-10 w-px bg-white/10" />
                  )}
                  <span
                    aria-hidden
                    className={`mt-1 h-[15px] w-[15px] shrink-0 rounded-full ring-4 ${
                      p.status === 'captured'
                        ? 'bg-emerald-400 ring-emerald-400/20'
                        : p.status === 'failed'
                          ? 'bg-red ring-red/20'
                          : 'bg-white/25 ring-white/10'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-3">
                      <p className="text-[14px] font-black text-white tabular-nums">{inr(p.amountPaise)}</p>
                      <p className="shrink-0 text-[11px] font-bold capitalize text-white/45 tabular-nums">
                        {p.status}
                      </p>
                    </div>
                    <p className="mt-0.5 truncate font-mono text-[11px] text-white/50">{p.razorpayPaymentId}</p>
                    <p className="mt-0.5 text-[11px] font-semibold text-white/40 tabular-nums">
                      {p.method} · {fmtStamp(p.createdAt)}
                    </p>
                  </div>
                </li>
              ),
            )}
          </ul>

          <h2 className="mt-8 text-lg font-extrabold text-white">{s.bookingsChargesTitle}</h2>
          <ExtraChargeForm
            bookingId={booking.id}
            charges={
              (charges as Array<{
                id: string
                label: string
                amountPaise: number
                recordedBy: string
                paymentMode: string
                status: string
                orderId?: string
              }>).filter((c) => !c.orderId).map((c) => ({ ...c, closed: !liveSlot }))
            }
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
          {charges.length === 0 && (
            <p className="mt-3 rounded-2xl bg-white/[0.03] px-4 py-3.5 text-center text-sm font-bold text-white/60 ring-1 ring-white/10">
              {s.bookingsChargesEmptyLabel}
            </p>
          )}
        </div>
      </div>
    </section>
  )
}
