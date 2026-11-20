import Link from 'next/link'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getBookingsByPhone, getSports, getUi } from '@/data/site'

// Player dashboard landing: cinematic sport cards (cover, price hero,
// hours/courts/advance chips) plus the pending-payments summary strip.
// Booking flow lives under each card — login gate is Phase 2 done.
export const dynamic = 'force-dynamic'

export default async function DashboardPage() {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session) redirect('/login')
  // Players only — staff use a separate profile/tab.
  if (session.role !== 'player') redirect('/super-admin')
  const [sports, ui, bookings] = await Promise.all([
    getSports(),
    getUi(),
    getBookingsByPhone(session.user.phone),
  ])

  const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`

  const open = bookings.filter((b: { status: string }) => b.status === 'pending')
  const owed = open.reduce((n: number, b: { amountPaise: number; paidPaise: number }) => n + Math.max(0, b.amountPaise - b.paidPaise), 0)

  const d = ui.dashboard
  return (
    <div>
      <section className="mx-auto max-w-5xl px-4 py-6">
        <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-red-300">{d.eyebrow}</p>
        <h1 className="mt-1 text-3xl font-black tracking-tight text-white">{d.heading}</h1>
        <p className="mt-1 text-sm text-white/60">{d.subheading}</p>

        <Link
          href="/pending"
          className="mt-4 flex items-center justify-between gap-3 rounded-2xl bg-white/[0.03] px-4 py-3.5 ring-1 ring-white/10 transition-all hover:ring-red/40 active:scale-[0.99]"
        >
          <div>
            <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-white/45">{d.pendingTitle}</p>
            <p className="mt-0.5 text-[15px] font-extrabold text-white">
              {open.length === 0 ? d.pendingEmptyLabel : `${inr(owed)} · ${open.length}`}
            </p>
          </div>
          <span className="flex min-h-[44px] items-center rounded-full bg-red/15 px-4 text-[13px] font-bold text-red-200 ring-1 ring-red/40">
            {d.pendingViewLabel}
          </span>
        </Link>

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {sports.map((sport: { slug: string; name: string; image: string | null }) => (
            <Link
              key={sport.slug}
              href={`/dashboard/${sport.slug}`}
              aria-label={`${d.bookLabel} ${sport.name}`}
              className="group relative flex min-h-[240px] items-end overflow-hidden rounded-[28px] ring-1 ring-white/10 transition-all hover:ring-red/50 active:scale-[0.99]"
            >
              {sport.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={sport.image}
                  alt=""
                  aria-hidden
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.05]"
                />
              ) : (
                <span aria-hidden className="absolute inset-0 bg-gradient-to-br from-[#1b2f66] via-[#0a1735] to-[#4a0e0e]" />
              )}
              <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-transparent" />
              <span aria-hidden className="absolute inset-x-8 bottom-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-red/80 to-transparent" />
              <span className="relative p-6">
                <span className="block text-3xl font-black tracking-tight text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.8)]">
                  {sport.name}
                </span>
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  )
}
