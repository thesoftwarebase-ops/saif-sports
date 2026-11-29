import Link from 'next/link'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { ArrowRight, ClipboardList, Trophy, Users } from 'lucide-react'
import { getUi } from '@/data/site'

export const dynamic = 'force-dynamic'

export default async function AdminHomePage() {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session) redirect('/admin/login')
  if (session.role === 'super-admin') redirect('/super-admin/money')
  if (session.role !== 'admin') redirect('/dashboard')

  const ui = await getUi()
  const s = ui.staff
  const cards = [
    { href: '/super-admin/bookings', title: s.bookingsHeading, body: s.bookingsBody, icon: ClipboardList },
    { href: '/super-admin/players', title: s.players.heading, body: s.players.body, icon: Users },
    { href: '/super-admin/sports', title: s.sportsHeading, body: s.sportsBody, icon: Trophy },
  ]

  return (
    <section className="mx-auto max-w-5xl px-4 py-6">
      <div className="rounded-[26px] border border-white/[0.08] bg-gradient-to-br from-white/[0.04] via-white/[0.02] to-blue/[0.07] p-5 ring-1 ring-white/[0.03] md:p-6">
        <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-blue-200/70">
          {s.roleAdminLabel}
        </p>
        <h1 className="mt-1 text-3xl font-black tracking-tight text-white">{s.adminHomeHeading}</h1>
        <p className="mt-1 max-w-xl text-sm text-white/55">{s.adminHomeBody}</p>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map(({ href, title, body, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className="group flex min-h-[150px] flex-col rounded-[22px] border border-white/[0.08] bg-white/[0.02] p-5 ring-1 ring-white/[0.03] transition-all hover:-translate-y-0.5 hover:bg-white/[0.04] hover:ring-white/15 active:scale-[0.99]"
          >
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/[0.05] text-white/60 ring-1 ring-white/10 transition-colors group-hover:text-white">
              <Icon aria-hidden className="h-5 w-5" />
            </span>
            <span className="mt-4 block text-[16px] font-extrabold text-white">{title}</span>
            <span className="mt-1 block flex-1 text-[12px] leading-relaxed text-white/45">{body}</span>
            <span className="mt-4 inline-flex items-center gap-1.5 text-[11px] font-extrabold text-red-200/80 group-hover:text-red-100">
              {s.adminHomeOpenLabel}
              <ArrowRight aria-hidden className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
            </span>
          </Link>
        ))}
      </div>
    </section>
  )
}
