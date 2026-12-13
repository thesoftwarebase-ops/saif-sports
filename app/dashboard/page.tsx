import Link from 'next/link'
import { ChevronRight, Wallet } from 'lucide-react'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { venueToday } from '@/lib/venue-time.js'
import { getSports, getUi } from '@/data/site'
import { AssetImage } from '@/components/ui/asset-image'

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
  const [sports, ui] = await Promise.all([
    getSports(),
    getUi(),
  ])

  const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`

  // One source of truth with /pending: order-level payable (live,
  // non-shut slot balances + open extras), counted by ORDER, not slot.
  const { listOrdersForStaff } = await import('@/lib/order-list.js')
  const { playerOrderView } = await import('@/lib/player-orders.js')
  // Last 10 digits so old 10-digit and +91 booking rows both match.
  const phoneTerm = session.user.phone.replace(/\D/g, '').slice(-10)
  const orders = await listOrdersForStaff({ term: phoneTerm, player: true })
  const todayStr = venueToday()
  const view = playerOrderView(orders.items, todayStr)
  const owed = view.owedTotal
  const owedCount = view.owed.length

  const d = ui.dashboard
  return (
    <div>
      <section className="mx-auto max-w-5xl px-4 py-6">
        <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-red-300">{d.eyebrow}</p>
        <h1 className="mt-1 text-3xl font-black tracking-tight text-white">{d.heading}</h1>
        <p className="mt-1 text-sm text-white/60">{d.subheading}</p>

        {owedCount > 0 && (
          <Link
            href="/pending"
            className="relative mt-4 block overflow-hidden rounded-[26px] border border-red/25 bg-[linear-gradient(135deg,rgba(92,12,24,0.62),rgba(10,23,53,0.95))] p-4 shadow-[0_20px_55px_-28px_rgba(220,38,38,0.45)] transition-all hover:border-red/40 active:scale-[0.99] sm:p-5"
          >
            <span aria-hidden className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-red/70 to-transparent" />
            <span aria-hidden className="pointer-events-none absolute -right-12 -top-16 h-40 w-40 rounded-full bg-red/15 blur-[60px]" />
            <div className="relative flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-white/45">{d.pendingTitle}</p>
                <p className="mt-1 text-3xl font-black leading-none tracking-tight text-white tabular-nums">{inr(owed)}</p>
                <p className="mt-1.5 text-[11px] font-bold text-white/50 tabular-nums">
                  {owedCount} {owedCount === 1 ? ui.stubs.pending.orderSingularLabel : d.pendingOrdersLabel}
                </p>
              </div>
              <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-white/[0.07] px-3 py-2 text-[11px] font-extrabold text-white/75 ring-1 ring-white/15">
                <Wallet aria-hidden className="h-4 w-4 text-red-100" />
                {d.pendingViewLabel}
                <ChevronRight aria-hidden className="h-3.5 w-3.5" />
              </span>
            </div>
          </Link>
        )}

        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {sports.map((sport: { slug: string; name: string; image: string | null }, index: number) => (
            <Link
              key={sport.slug}
              href={`/dashboard/${sport.slug}`}
              aria-label={`${d.bookLabel} ${sport.name}`}
              className="group relative flex min-h-[340px] items-end overflow-hidden rounded-[28px] ring-1 ring-white/10 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_24px_70px_rgba(0,0,0,0.55)] hover:ring-white/25 active:scale-[0.99]"
            >
              {sport.image ? (
                <AssetImage
                  src={sport.image}
                  alt=""
                  aria-hidden
                  widths={[480, 640, 800, 1200]}
                  sizes="(min-width: 640px) 50vw, 100vw"
                  loading={index === 0 ? 'eager' : 'lazy'}
                  fetchPriority={index === 0 ? 'high' : undefined}
                  decoding="async"
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 group-hover:scale-[1.05]"
                />
              ) : (
                <span aria-hidden className="absolute inset-0 bg-gradient-to-br from-[#1b2f66] via-[#0a1735] to-[#4a0e0e]" />
              )}
              <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/30 to-transparent" />
              <span className="relative w-full p-6 sm:p-7">
                <span className="block text-[32px] font-extrabold leading-[1.05] tracking-tight text-white drop-shadow-[0_2px_14px_rgba(0,0,0,0.9)]">
                  {sport.name}
                </span>
                <span className="mt-3 flex items-center gap-2">
                  <span className="h-[3px] w-10 rounded-full bg-red transition-all duration-300 group-hover:w-16" />
                  <span className="h-[3px] w-3 rounded-full bg-white/30" />
                </span>
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  )
}
