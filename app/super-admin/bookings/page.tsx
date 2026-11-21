import Link from 'next/link'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getCourts, getRecentBookings, getSports, getUi } from '@/data/site'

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

// Staff bookings home: every reservation, newest first, each row into
// its detail room. Admin + Super-Admin (the Phase 6 stakeholder and the
// Phase 7 console share this gate from day one).
export default async function SuperAdminBookingsPage() {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session || (session.role !== 'admin' && session.role !== 'super-admin')) {
    redirect(session ? '/dashboard' : '/super-admin/login')
  }

  const [ui, sports, bookings] = await Promise.all([getUi(), getSports(), getRecentBookings(100)])
  const courtsBySport = await Promise.all(sports.map((s: { slug: string }) => getCourts(s.slug)))
  const courtName = new Map<string, string>()
  const sportName = new Map<string, string>()
  sports.forEach((s: { slug: string; name: string }, i: number) => {
    sportName.set(s.slug, s.name)
    for (const c of courtsBySport[i] as Array<{ id: string; name: string }>) courtName.set(c.id, c.name)
  })

  const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`
  const s = ui.staff
  const pill = (status: string) =>
    status === 'paid'
      ? s.bookingsPaidLabel
      : status === 'cancelled' || status === 'refund-done'
        ? s.bookingsCancelledLabel
        : s.bookingsPendingLabel

  return (
    <section className="mx-auto max-w-5xl px-4 py-6">
      <h1 className="text-3xl font-black tracking-tight text-white">{s.bookingsHeading}</h1>
      <p className="mt-1 text-sm text-white/60">{s.bookingsBody}</p>

      {bookings.length === 0 ? (
        <p className="mt-5 rounded-2xl bg-white/[0.03] px-4 py-3.5 text-center text-sm font-bold text-white/60 ring-1 ring-white/10">
          {s.bookingsEmptyLabel}
        </p>
      ) : (
        <ul className="mt-5 space-y-3">
          {bookings.map(
            (b: {
              id: string
              userPhone: string
              customerName: string
              sportSlug: string
              courtId: string
              date: string
              slotStart: string
              slotEnd: string
              status: string
              amountPaise: number
              paidPaise: number
            }) => (
              <li key={b.id} className="overflow-hidden rounded-2xl bg-white/[0.03] ring-1 ring-white/10 transition-all hover:ring-white/25 active:scale-[0.99]">
                <Link href={`/super-admin/bookings/${b.id}`} className="block px-4 py-3.5">
                  <div className="flex items-center justify-between gap-3">
                    <p className="truncate text-[10px] font-extrabold uppercase tracking-[0.18em] text-white/40">
                      {sportName.get(b.sportSlug) ?? b.sportSlug} · {courtName.get(b.courtId) ?? ''} · {fmtDay(b.date)} ·{' '}
                      {fmtRange(b.slotStart, b.slotEnd)}
                    </p>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-black ${
                        b.status === 'paid'
                          ? 'bg-emerald-400/15 text-emerald-200 ring-1 ring-emerald-400/40'
                          : b.status === 'pending'
                            ? 'bg-red/15 text-red-200 ring-1 ring-red/40'
                            : 'bg-white/[0.06] text-white/50 ring-1 ring-white/15'
                      }`}
                    >
                      {pill(b.status)}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-baseline justify-between gap-3">
                    <p className="truncate text-[14px] font-extrabold text-white">
                      {b.customerName} <span className="font-semibold text-white/45 tabular-nums">{b.userPhone}</span>
                    </p>
                    <p className="shrink-0 text-[15px] font-black text-white tabular-nums">
                      {inr(b.amountPaise - b.paidPaise > 0 ? b.amountPaise - b.paidPaise : b.amountPaise)}
                    </p>
                  </div>
                </Link>
              </li>
            ),
          )}
        </ul>
      )}
    </section>
  )
}
