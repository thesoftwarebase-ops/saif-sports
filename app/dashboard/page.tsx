import Link from 'next/link'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getSports, getUi } from '@/data/site'

// Player dashboard landing: slot booking lives here, not on public pages.
// Login gate lands in Phase 2; until then this renders from mocks.
export const dynamic = 'force-dynamic'

interface SportCard {
  slug: string
  name: string
  description: string
  operatingHours: { open: string; close: string }
  slotLengthMinutes: number
}

export default async function DashboardPage() {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session) redirect('/login')
  // Players only — staff use a separate profile/tab.
  if (session.role !== 'player') redirect('/super-admin')
  const [sports, ui] = await Promise.all([getSports(), getUi()])

  return (
    <div>
      <section className="mx-auto max-w-5xl px-4 py-6">
        <p className="text-xs font-bold uppercase tracking-wide text-red-300">{ui.dashboard.eyebrow}</p>
        <h1 className="mt-1 text-2xl font-extrabold">{ui.dashboard.heading}</h1>
        <p className="mt-1 text-sm text-white/60">{ui.dashboard.subheading}</p>

        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {sports.map((sport: SportCard) => (
            <Link
              key={sport.slug}
              href={`/dashboard/${sport.slug}`}
              className="rounded-2xl bg-white p-5 text-text shadow-[var(--shadow-card)] transition-transform active:scale-[0.99]"
            >
              <h2 className="text-lg font-bold">{sport.name}</h2>
              <p className="mt-1 text-sm text-slate-600">{sport.description}</p>
              <p className="mt-2 text-xs font-semibold text-slate-500">
                {sport.operatingHours.open} – {sport.operatingHours.close} · {sport.slotLengthMinutes}-min slots
              </p>
            </Link>
          ))}
        </div>
      </section>
    </div>
  )
}
