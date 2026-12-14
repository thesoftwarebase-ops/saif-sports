import Link from 'next/link'
import { cookies } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { ArrowLeft, Check, X } from 'lucide-react'
import { getClosures, getCourts, getOrderById, getOrderReceipt, getSports, getUi } from '@/data/site'
import { closureForBlock } from '@/lib/closures'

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

// Staff order page: one order id, every slot of that sale, every
// payment — and the booking form for the whole order (one extra-charge
// section, one cancel for the order, the money tools of each slot).
// Manual counter sales and app checkouts land on this same page.
// Shared by both staff roles: `basePath` decides whose console the room
// lives in (/super-admin or /admin) so no Admin ever walks a Super-Admin
// URL and no Super-Admin link points into the Admin console.
export async function OrderRoom({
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

  const [ui, sports, receipt, orderRow] = await Promise.all([
    getUi(),
    getSports(),
    getOrderReceipt(orderId),
    getOrderById(orderId),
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
  const { getPaymentsByBooking, getExtraChargesByBooking, getRefundsByBooking } = await import('@/data/site')
  const [paysByBooking, chargesByBooking, refundsByBooking, closures] = await Promise.all([
    Promise.all(receipt.bookings.map((b: { id: string }) => getPaymentsByBooking(b.id))),
    Promise.all(receipt.bookings.map((b: { id: string }) => getExtraChargesByBooking(b.id))),
    Promise.all(receipt.bookings.map((b: { id: string }) => getRefundsByBooking(b.id))),
    getClosures(),
  ])
  const chargeLines = chargesByBooking.flatMap((list, i) =>
    (list as Array<{ id: string; label: string; amountPaise: number; status: string; orderId?: string }>).map((c) => ({
      ...c,
      bookingId: (receipt.bookings[i] as { id: string }).id,
    })),
  )
  // A slot charge lives with its slot; an order charge lives with the
  // order. So the order's charges = open charges of its live slots +
  // open charges raised on the order itself.
  const liveBookingIds = new Set(
    (receipt.bookings as Array<{ id: string; status: string }>)
      .filter((b) => b.status === 'pending' || b.status === 'paid')
      .map((b) => b.id),
  )
  const chargesDue = chargeLines
    .filter((c) => c.status === 'pending')
    .filter((c) => c.orderId || liveBookingIds.has(c.bookingId))
    .reduce((n: number, c: { amountPaise: number }) => n + c.amountPaise, 0)
  // A pending charge on a closed slot (or a closed order) is a closed
  // record, not money still owed. Name it that way everywhere staff see it.
  const chargeIsClosed = (c: { status: string; bookingId: string; orderId?: string }) =>
    c.status === 'pending' && !(c.orderId ? liveBookingIds.size > 0 : liveBookingIds.has(c.bookingId))
  const closedCharges = chargeLines.filter(chargeIsClosed)
  const refundLines = refundsByBooking.flatMap((list) =>
    (list as Array<{ id: string; bookingId: string; amountPaise: number; method: string; note: string; recordedBy: string; createdAt: string }>).map((r) => ({
      id: r.id,
      bookingId: r.bookingId,
      amountPaise: r.amountPaise,
      status: 'refunded',
      method: r.method === 'gpay' ? 'GPay' : 'Cash',
      note: r.note ?? '',
      recordedBy: r.recordedBy ?? '',
      createdAt: r.createdAt,
    })),
  )
  const timeline = [
    ...paysByBooking.flatMap((pays, i) =>
      (pays as Array<{ id: string; amountPaise: number; status: string; method: string; createdAt: string; chargeId?: string }>).map((p) => ({
        ...p,
        bookingId: (receipt.bookings[i] as { id: string }).id,
        note: '',
        recordedBy: '',
      })),
    ),
    ...refundLines,
  ].sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1))
  // One sale, one payment line: the per-slot payment rows of one order
  // are ONE payment to the reader, so they are grouped by hand here.
  const capturedByHand = new Map<string, { amountPaise: number; method: string; createdAt: string; count: number }>()
  for (const p of timeline) {
    if (p.status !== 'captured') continue
    const chargeId = (p as { chargeId?: string }).chargeId
    const key = `${p.method}|${chargeId ? 'charge' : 'sale'}`
    const at = capturedByHand.get(key)
    if (at) {
      at.amountPaise += p.amountPaise
      at.count += 1
      if (p.createdAt < at.createdAt) at.createdAt = p.createdAt
    } else {
      capturedByHand.set(key, { amountPaise: p.amountPaise, method: p.method, createdAt: p.createdAt, count: 1 })
    }
  }
  const paymentLines = [
    ...[...capturedByHand.values()].map((h) => ({ ...h, status: 'captured', id: `hand-${h.method}-${h.createdAt}` })),
    ...timeline.filter((p) => p.status !== 'captured'),
  ].sort((a, b) => (a.createdAt < b.createdAt ? -1 : 1))

  const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`
  const o = ui.order
  const s = ui.staff
  const total = receipt.bookings.reduce((n: number, b: { amountPaise: number }) => n + b.amountPaise, 0)
  const paid = receipt.bookings.reduce((n: number, b: { paidPaise: number }) => n + b.paidPaise, 0)
  const balance = total - paid
  const dueNow = balance + chargesDue
  const { orderStatus } = await import('@/lib/orders.js')
  const status = orderStatus(
    receipt.bookings as Array<{ status: string; amountPaise: number; paidPaise: number }>,
    chargesDue > 0,
  ) as
    | 'paid'
    | 'pending'
    | 'cancelled'
    | 'refund-done'
    | 'created'
  const shutByBooking = new Map<string, boolean>(
    (receipt.bookings as Array<{ id: string; sportSlug: string; courtId: string; date: string; slotStart: string; status: string }>).map((b) => [
      b.id,
      b.status !== 'refund-done' &&
        closureForBlock(
          (closures as Array<{ date: string; sport: string | null; court: string | null; start: string | null; end: string | null; note: string }>).filter(
            (c) => c.date === b.date,
          ),
          { sportId: courtSport.get(b.courtId) ?? b.sportSlug, courtId: b.courtId, start: b.slotStart },
        ) !== null,
    ]),
  )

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
          <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-red-300">{o.title}</p>
          <h1 className="truncate text-xl font-black tracking-tight text-white">{o.title}</h1>
        </div>
      </div>

      <div className="mt-5 grid items-start gap-4 md:grid-cols-5">
        <div className="md:col-span-2 md:sticky md:top-24">
          <div
            className={`flex items-center gap-4 rounded-[24px] px-5 py-5 ring-1 ${
              status === 'paid'
                ? 'bg-emerald-500/10 ring-emerald-400/40'
                : status === 'refund-done'
                  ? 'bg-teal-400/[0.08] ring-teal-300/40'
                  : status === 'cancelled'
                    ? 'bg-white/[0.03] ring-white/10'
                    : 'bg-red/[0.08] ring-red/30'
            }`}
          >
            <span
              aria-hidden
              className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full ring-1 ${
                status === 'paid'
                  ? 'bg-emerald-400/20 ring-emerald-300/50'
                  : status === 'refund-done'
                    ? 'bg-teal-400/20 ring-teal-300/50'
                    : status === 'cancelled'
                      ? 'bg-white/[0.06] ring-white/15'
                      : 'bg-red/20 ring-red/50 shadow-[0_0_24px_rgba(220,38,38,0.5)]'
              }`}
            >
              {status === 'paid' ? (
                <Check aria-hidden className="h-5 w-5 text-emerald-200" strokeWidth={3} />
              ) : status === 'refund-done' ? (
                <Check aria-hidden className="h-5 w-5 text-teal-100" strokeWidth={3} />
              ) : status === 'cancelled' ? (
                <X aria-hidden className="h-5 w-5 text-white/50" strokeWidth={3} />
              ) : (
                <span aria-hidden className="h-2.5 w-2.5 animate-pulse rounded-full bg-red" />
              )}
            </span>
            <div className="min-w-0">
              <p
                className={`text-2xl font-black tracking-tight ${
                  status === 'paid' ? 'text-emerald-100' : status === 'refund-done' ? 'text-teal-100' : status === 'cancelled' ? 'text-white/60' : 'text-white'
                }`}
              >
                {status === 'paid' ? o.paidLabel : status === 'refund-done' ? o.refundDoneLabel : status === 'cancelled' ? o.cancelledLabel : o.pendingLabel}
              </p>
              {/* Pending shows what is still owed, exactly like the player
                  receipt; the sale total belongs to the money box below. */}
              <p className="mt-0.5 text-4xl font-black tracking-tight text-white tabular-nums">
                {inr(status === 'pending' ? dueNow : total)}
              </p>
            </div>
          </div>

          <div className="mt-3 space-y-1.5 rounded-2xl bg-white/[0.03] px-4 py-3.5 text-[13px] font-bold tabular-nums ring-1 ring-white/10">
            <p className="flex items-center justify-between text-white/70">
              <span>{o.totalLabel}</span>
              <span className="text-white">{inr(total)}</span>
            </p>
            <p className="flex items-center justify-between text-white/70">
              <span>{o.paidRowLabel}</span>
              <span className="text-emerald-200">{inr(paid)}</span>
            </p>
            {chargeLines.length > 0 && (
                <div className="border-t border-dashed border-white/10 pt-1.5">
                  {chargeLines.map((c) => (
                    <p key={c.id} className="flex items-center justify-between gap-2 text-white/70">
                      <span className="truncate">+ {c.label}</span>
                      <span className="shrink-0 text-white">
                        {inr(c.amountPaise)}{' '}
                        <span
                          className={
                            c.status === 'paid'
                              ? 'text-emerald-200'
                              : chargeIsClosed(c)
                                ? 'text-white/40'
                                : 'text-amber-200'
                          }
                        >
                          ·{' '}
                          {c.status === 'paid'
                            ? s.bookingsPaidLabel
                            : chargeIsClosed(c)
                              ? s.chargesClosedLabel
                              : s.bookingsPendingLabel}
                        </span>
                      </span>
                    </p>
                  ))}
                  {liveBookingIds.size === 0 && closedCharges.length > 0 && (
                    <p className="pt-1 text-[11px] font-semibold leading-snug text-white/35">{s.chargesClosedNote}</p>
                  )}
                </div>
              )}
            {balance > 0 && (
              <p className="flex items-center justify-between text-white">
                <span>{o.balanceLabel}</span>
                <span className="text-base font-black">{inr(balance)}</span>
              </p>
            )}
            {chargesDue > 0 && (
              <p className="flex items-center justify-between border-t border-dashed border-white/10 pt-1.5 text-white">
                <span>{o.totalBalanceLabel}</span>
                <span className="text-base font-black">{inr(dueNow)}</span>
              </p>
            )}
          </div>

          <p className="mt-3 rounded-2xl bg-white/[0.03] px-4 py-2.5 text-[13px] font-bold text-white/70 ring-1 ring-white/10">
            {o.orderLabel}: <span className="font-mono">{orderId}</span>
          </p>
          {orderRow && (
            <div className="mt-2 space-y-1.5 rounded-2xl bg-white/[0.03] px-4 py-3 text-[13px] font-bold ring-1 ring-white/10">
              <p className="flex items-center justify-between gap-2 text-white/70">
                <span>{s.bookingsOrderLabel}</span>
                <span className="flex items-center gap-1.5">
                  {orderRow.source === 'counter' && (
                    <span className="rounded-full bg-sky-400/15 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wide text-sky-200 ring-1 ring-sky-400/40">
                      {s.bookingsOrderCounterLabel}
                    </span>
                  )}
                  <span className="text-white">
                    {receipt.bookings.length} {s.bookingsOrderSlotsLabel}
                  </span>
                </span>
              </p>
              {orderRow.method && (
                <p className="flex items-center justify-between gap-2 text-white/70">
                  <span>{s.refundModeLabel}</span>
                  <span className="text-white">
                    {orderRow.method === 'gpay' ? s.refundGPayLabel : s.refundCashLabel}
                  </span>
                </p>
              )}
              <p className="flex items-center justify-between gap-2 text-white/70">
                <span>{s.bookingsCustomerLabel}</span>
                <span className="truncate text-white">{orderRow.customerName}</span>
              </p>
            </div>
          )}
          <Link
            href={`${basePath}/orders/${orderId}/form`}
            className="mt-3 flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-red px-5 text-[14px] font-black text-white transition-all hover:brightness-110 active:scale-[0.99]"
          >
            {s.bookingsOrderFormLabel} <span aria-hidden>›</span>
          </Link>

          {paymentLines.length > 0 && (
            <>
              <h2 className="mt-6 text-lg font-extrabold text-white">{o.paymentsTitle}</h2>
              <ul className="mt-3 space-y-0 rounded-2xl bg-white/[0.02] px-4 ring-1 ring-white/10">
                {paymentLines.map((p, i) => (
                  <li key={p.id} className="relative flex gap-3 py-3.5">
                    {i < timeline.length - 1 && (
                      <span aria-hidden className="absolute bottom-0 left-[7px] top-9 w-px bg-white/10" />
                    )}
                    <span
                      aria-hidden
                      className={`mt-1 h-[15px] w-[15px] shrink-0 rounded-full ring-4 ${
                        p.status === 'captured'
                          ? 'bg-emerald-400 ring-emerald-400/20'
                          : p.status === 'refunded'
                            ? 'bg-teal-300 ring-teal-300/20'
                            : p.status === 'failed'
                              ? 'bg-red ring-red/20'
                              : 'bg-white/25 ring-white/10'
                      }`}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-[14px] font-black text-white tabular-nums">{inr(p.amountPaise)}</p>
                      <p className="mt-0.5 truncate text-[11px] font-semibold capitalize text-white/45 tabular-nums">
                        {p.method} · {p.status === 'refunded' ? o.refundLabel : p.status} · {fmtStamp(p.createdAt)}
                        {'count' in p && (p as { count: number }).count > 1
                          ? ` · ${(p as { count: number }).count} ${s.bookingsOrderSlotsLabel}`
                          : ''}
                      </p>
                      {p.status === 'refunded' && (p as { note?: string }).note && (
                        <p className="mt-1 break-words text-[12px] font-semibold leading-snug text-teal-100/80">
                          {(p as { note?: string }).note}
                          {(p as { recordedBy?: string }).recordedBy ? ` · ${(p as { recordedBy?: string }).recordedBy}` : ''}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        {/* The slots of this order — one row each, read-only. The
            booking form (charges, cancel, payments) lives on its own
            page so nothing here repeats. */}
        <div className="overflow-hidden rounded-2xl bg-white/[0.03] ring-1 ring-white/10 md:col-span-3">
          <div className="border-b border-white/10 px-4 py-3">
            <p className="text-[12px] font-extrabold uppercase tracking-[0.16em] text-white/50">
              {s.bookingsOrderSlotsLabel} · {receipt.bookings.length}
            </p>
            <p className="mt-1 text-[12px] font-semibold leading-relaxed text-white/45">
              {orderRow?.customerName ? `${orderRow.customerName} · ${orderRow.userPhone} · ` : ''}
              {receipt.bookings.length > 0 ? fmtDay(receipt.bookings[0].date) : ''}
            </p>
          </div>
          <ul className="divide-y divide-dashed divide-white/10 px-4">
            {receipt.bookings.map(
              (b: {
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
              }, i: number) => {
                const slotBalance = Math.max(0, b.amountPaise - b.paidPaise)
                return (
                <li key={b.id} className="py-3.5">
                  <Link
                    href={`${basePath}/bookings/${b.id}`}
                    className="flex items-center justify-between gap-3 rounded-xl transition-all active:scale-[0.99]"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-extrabold text-white tabular-nums">
                        {fmtRange(b.slotStart, b.slotEnd)}
                      </span>
                      <span className="mt-0.5 block truncate text-[12px] font-semibold text-white/50">
                        {sportName.get(b.sportSlug) ?? b.sportSlug} · {courtName.get(b.courtId) ?? ''}
                      </span>
                      {shutByBooking.get(b.id) === true && b.status !== 'refund-done' && (
                        <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-amber-400/10 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.12em] text-amber-200 ring-1 ring-amber-400/40">
                          <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-amber-300" />
                          {o.shutLabel}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-[14px] font-black text-white tabular-nums">{inr(b.amountPaise)}</span>
                      {b.paidPaise > 0 && (
                        <span className="mt-0.5 block text-[11px] font-bold text-emerald-200 tabular-nums">
                          {s.bookingsPaidRowLabel} {inr(b.paidPaise)}
                        </span>
                      )}
                      <span
                        className={`mt-1 block text-[10px] font-extrabold uppercase tracking-wide ${
                          b.status === 'paid'
                            ? 'text-emerald-200'
                            : b.status === 'pending'
                              ? 'text-red-200'
                              : b.status === 'refund-done'
                                ? 'text-teal-100'
                                : 'text-white/40'
                        }`}
                      >
                        {b.status === 'paid'
                          ? s.bookingsPaidLabel
                          : b.status === 'pending'
                            ? s.bookingsPendingLabel
                            : b.status === 'refund-done'
                              ? s.bookingsRefundDoneLabel
                              : s.bookingsCancelledLabel}
                      </span>
                    </span>
                  </Link>
                </li>
                )
              })}
          </ul>
        </div>
      </div>
    </section>
  )
}
