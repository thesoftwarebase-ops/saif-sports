import Link from 'next/link'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { CalendarDays, ClipboardList, Users, Wallet } from 'lucide-react'
import { getUi } from '@/data/site'
import { venueToday } from '@/lib/venue-time.js'
import { AdminOrderRow } from '@/components/admin/admin-order-row'

export const dynamic = 'force-dynamic'

const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`

/*
 * Admin console - the brief's entry page (BRIEF 7.1): ongoing orders and
 * pending payments. Everything here is one order (one sale, many slots),
 * never one slot, and every row opens the order room where the extra
 * charges, manual payment, no-show cancel and refund-done tools live.
 */
export default async function AdminConsolePage() {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session) redirect('/admin/login')
  if (session.role === 'super-admin') redirect('/super-admin/money')
  if (session.role !== 'admin') redirect('/dashboard')

  const [ui] = await Promise.all([getUi()])
  const c = ui.staff.adminOps
  const { listOrdersForStaff } = await import('@/lib/order-list.js')
  const { items } = await listOrdersForStaff({})

  const live = items.filter((o) => o.status === 'paid' || o.status === 'pending')
  const pending = live.filter((o) => (o.due ?? 0) > 0)
  const settled = live.filter((o) => (o.due ?? 0) <= 0)
  const today = venueToday()
  const pendingDue = pending.reduce((n, o) => n + (o.due ?? 0), 0)
  const todayCount = live.filter((o) => o.date === today).length

  const rows = (list: typeof items) =>
    list.map((o) => ({
      id: o.id,
      customerName: o.customerName,
      sportName: o.sportName,
      date: o.date,
      slotTimes: o.slotTimes,
      slots: o.slots,
      status: o.status,
      paid: o.paid,
      due: o.due,
      total: o.total,
      chargeLines: o.chargeLines,
    }))

  return (
    <section className="mx-auto max-w-6xl px-4 py-6">
      <div className="rounded-[26px] bg-gradient-to-br from-blue/50 via-white/[0.06] to-red/40 p-[1.5px] shadow-[0_18px_60px_rgba(31,58,147,0.28)] ring-1 ring-white/10">
        <div className="rounded-[24px] bg-[#081126]/95 p-5 md:p-6">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-blue-200/70">
            {ui.staff.roleAdminLabel}
          </p>
          <h1 className="mt-1 text-2xl font-black tracking-tight text-white md:text-3xl">{c.entryHeading}</h1>
          <p className="mt-1.5 max-w-2xl text-[13px] font-semibold leading-relaxed text-white/55">{c.entryBody}</p>

          <div className="mt-5 grid gap-2.5 sm:grid-cols-3">
            <div className="rounded-2xl bg-red/[0.07] px-4 py-3 ring-1 ring-red/25">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-red-200/70">
                {c.dueLabel}
              </p>
              <p className="mt-1 text-2xl font-black tracking-tight text-white tabular-nums">{inr(pendingDue)}</p>
              <p className="mt-0.5 text-[11px] font-bold text-white/45">
                {pending.length} {c.pendingHeading.toLowerCase()}
              </p>
            </div>
            <div className="rounded-2xl bg-white/[0.04] px-4 py-3 ring-1 ring-white/10">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-white/45">
                {c.ongoingHeading}
              </p>
              <p className="mt-1 text-2xl font-black tracking-tight text-white tabular-nums">{live.length}</p>
              <p className="mt-0.5 text-[11px] font-bold text-white/45">{c.dayBookingsLabel}</p>
            </div>
            <div className="rounded-2xl bg-white/[0.04] px-4 py-3 ring-1 ring-white/10">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-white/45">{c.todayLabel}</p>
              <p className="mt-1 text-2xl font-black tracking-tight text-white tabular-nums">{todayCount}</p>
              <p className="mt-0.5 text-[11px] font-bold text-white/45">{c.dayBookingsLabel}</p>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            <Link
              href="/admin/calendar"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-red px-4 text-[13px] font-extrabold text-white shadow-[0_10px_30px_rgba(220,38,38,0.4)] transition-all hover:brightness-110 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <CalendarDays aria-hidden className="h-4 w-4" />
              {c.calendarHeading}
            </Link>
            <Link
              href="/admin/bookings"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-white/[0.05] px-4 text-[13px] font-extrabold text-white/75 ring-1 ring-white/10 transition-all hover:bg-white/[0.09] hover:text-white active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
            >
              <ClipboardList aria-hidden className="h-4 w-4" />
              {c.bookingsHeading}
            </Link>
            <Link
              href="/admin/players"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-white/[0.05] px-4 text-[13px] font-extrabold text-white/75 ring-1 ring-white/10 transition-all hover:bg-white/[0.09] hover:text-white active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
            >
              <Users aria-hidden className="h-4 w-4" />
              {ui.staff.players.heading}
            </Link>
          </div>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <div className="rounded-[24px] bg-white/[0.03] p-4 ring-1 ring-white/10">
          <div className="flex items-center gap-2.5">
            <Wallet aria-hidden className="h-4 w-4 text-red-200" />
            <h2 className="text-lg font-extrabold tracking-tight text-white">{c.pendingHeading}</h2>
            <span className="ml-auto rounded-full bg-red/15 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.14em] text-red-200 ring-1 ring-red/40">
              {pending.length}
            </span>
          </div>
          {pending.length === 0 ? (
            <p className="mt-3 rounded-2xl bg-white/[0.03] px-4 py-4 text-[13px] font-semibold text-white/45 ring-1 ring-white/[0.07]">
              {c.pendingEmpty}
            </p>
          ) : (
            <div className="mt-3 space-y-2">
              {rows(pending).map((o) => (
                <AdminOrderRow key={o.id} order={o} copy={c} showDate />
              ))}
            </div>
          )}
        </div>

        <div className="rounded-[24px] bg-white/[0.03] p-4 ring-1 ring-white/10">
          <div className="flex items-center gap-2.5">
            <ClipboardList aria-hidden className="h-4 w-4 text-emerald-200" />
            <h2 className="text-lg font-extrabold tracking-tight text-white">{c.ongoingHeading}</h2>
            <span className="ml-auto rounded-full bg-emerald-400/10 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-[0.14em] text-emerald-200 ring-1 ring-emerald-400/30">
              {settled.length}
            </span>
          </div>
          {settled.length === 0 ? (
            <p className="mt-3 rounded-2xl bg-white/[0.03] px-4 py-4 text-[13px] font-semibold text-white/45 ring-1 ring-white/[0.07]">
              {c.ongoingEmpty}
            </p>
          ) : (
            <div className="mt-3 space-y-2">
              {rows(settled).map((o) => (
                <AdminOrderRow key={o.id} order={o} copy={c} showDate />
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
