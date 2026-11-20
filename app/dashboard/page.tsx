import Link from 'next/link'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getBookingsByPhone, getCourts, getSettings, getSports, getUi } from '@/data/site'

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
  const [sports, ui, settings, bookings] = await Promise.all([
    getSports(),
    getUi(),
    getSettings(),
    getBookingsByPhone(session.user.phone),
  ])

  const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`
  const cards = await Promise.all(
    sports.map(async (sport: { slug: string; name: string; description: string; image: string | null; operatingHours: { open: string; close: string }; slotLengthMinutes: number; basePricePaise: number; advancePercent: number | null }) => {
      const courts = await getCourts(sport.slug)
      return {
        ...sport,
        courtsCount: courts.length,
        advance: sport.advancePercent ?? settings.defaultAdvancePercent,
      }
    }),
  )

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

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {cards.map((sport) => (
            <Link
              key={sport.slug}
              href={`/dashboard/${sport.slug}`}
              aria-label={`${d.bookLabel} ${sport.name}`}
              className="group relative flex min-h-[220px] flex-col justify-end overflow-hidden rounded-[24px] ring-1 ring-white/10 transition-all hover:ring-red/50 active:scale-[0.99]"
            >
              {sport.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={sport.image}
                  alt=""
                  aria-hidden
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />
              ) : (
                <span aria-hidden className="absolute inset-0 bg-gradient-to-br from-[#16295c] via-[#0a1735] to-[#3d0a0a]" />
              )}
              <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
              <span className="relative p-5">
                <span className="flex flex-wrap gap-1.5">
                  <span className="rounded-full bg-black/50 px-2.5 py-1 text-[11px] font-bold text-white ring-1 ring-white/20">
                    {d.hoursLabel} {sport.operatingHours.open}–{sport.operatingHours.close}
                  </span>
                  <span className="rounded-full bg-black/50 px-2.5 py-1 text-[11px] font-bold text-white ring-1 ring-white/20">
                    {sport.courtsCount} {d.courtsLabel}
                  </span>
                  <span className="rounded-full bg-red/25 px-2.5 py-1 text-[11px] font-bold text-red-100 ring-1 ring-red/50">
                    {d.advanceLabel} {sport.advance}%
                  </span>
                </span>
                <span className="mt-2.5 block text-xl font-black tracking-tight text-white">{sport.name}</span>
                <span className="mt-0.5 block truncate text-[13px] font-semibold text-white/65">{sport.description}</span>
                <span className="mt-2 flex items-baseline justify-between gap-2">
                  <span className="text-2xl font-black tracking-tight text-white">
                    {d.fromLabel} {inr(sport.basePricePaise)}{' '}
                    <span className="text-xs font-bold text-white/55">{d.perSlotLabel}</span>
                  </span>
                  <span className="flex min-h-[44px] items-center rounded-full bg-red px-5 text-[13px] font-bold text-white shadow-[0_8px_24px_rgba(220,38,38,0.45)] transition-transform group-hover:scale-[1.04]">
                    {d.bookLabel}
                  </span>
                </span>
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  )
}
