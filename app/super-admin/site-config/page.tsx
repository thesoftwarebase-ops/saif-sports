import Link from 'next/link'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import {
  CalendarDays,
  CalendarRange,
  Clock,
  ExternalLink,
  Globe2,
  Info,
  Mail,
  Settings,
  ShieldCheck,
  TimerReset,
} from 'lucide-react'
import { getSettings, getUi } from '@/data/site'
import { getIntegrationAdminView } from '@/lib/integrations.js'

export const dynamic = 'force-dynamic'

export default async function SiteConfigPage() {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session) redirect('/super-admin/login')
  if (session.role !== 'super-admin') redirect('/super-admin')

  const [ui, settings, integrations] = await Promise.all([
    getUi(),
    getSettings(),
    getIntegrationAdminView(),
  ])
  const copy = ui.staff.siteConfig
  const pages = [
    { href: '/', label: copy.homeLabel, icon: Globe2 },
    { href: '/about', label: copy.aboutLabel, icon: Info },
    { href: '/enquiry', label: copy.enquiryLabel, icon: Mail },
    { href: '/events', label: copy.eventsLabel, icon: CalendarDays },
  ]

  return (
    <div className="space-y-5">
      <section className="relative overflow-hidden rounded-[26px] border border-white/[0.08] bg-gradient-to-br from-white/[0.04] via-white/[0.02] to-emerald-400/[0.05] p-5 ring-1 ring-white/[0.03] md:p-6">
        <span
          aria-hidden
          className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-[radial-gradient(closest-side,rgba(16,185,129,0.16),transparent)] blur-2xl"
        />
        <div className="relative flex items-start gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-400/10 text-emerald-200 ring-1 ring-emerald-400/25">
            <Settings aria-hidden className="h-6 w-6" />
          </span>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white md:text-3xl">{copy.heading}</h1>
            <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-white/55">{copy.body}</p>
          </div>
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-[26px] border border-white/[0.08] bg-white/[0.02] p-5 ring-1 ring-white/[0.03] md:p-6">
          <h2 className="text-lg font-extrabold tracking-tight text-white">{copy.bookingHeading}</h2>
          <p className="mt-1 text-[13px] leading-relaxed text-white/55">{copy.bookingBody}</p>
          <div className="mt-4 grid grid-cols-3 gap-2">
            <div className="rounded-2xl bg-black/20 px-3 py-3 ring-1 ring-white/[0.07]">
              <CalendarRange aria-hidden className="h-4 w-4 text-blue-200/70" />
              <p className="mt-2 text-[9px] font-extrabold uppercase tracking-[0.1em] text-white/35">{copy.windowLabel}</p>
              <p className="mt-0.5 text-lg font-black tabular-nums text-white">
                {settings.bookingWindowDays}
                <span className="ml-1 text-[10px] font-bold text-white/35">{copy.daysLabel}</span>
              </p>
            </div>
            <div className="rounded-2xl bg-black/20 px-3 py-3 ring-1 ring-white/[0.07]">
              <Clock aria-hidden className="h-4 w-4 text-amber-200/70" />
              <p className="mt-2 text-[9px] font-extrabold uppercase tracking-[0.1em] text-white/35">{copy.holdLabel}</p>
              <p className="mt-0.5 text-lg font-black tabular-nums text-white">
                {settings.holdMinutes}
                <span className="ml-1 text-[10px] font-bold text-white/35">{copy.minutesLabel}</span>
              </p>
            </div>
            <div className="rounded-2xl bg-black/20 px-3 py-3 ring-1 ring-white/[0.07]">
              <TimerReset aria-hidden className="h-4 w-4 text-red-200/70" />
              <p className="mt-2 text-[9px] font-extrabold uppercase tracking-[0.1em] text-white/35">{copy.unpaidLabel}</p>
              <p className="mt-0.5 text-lg font-black tabular-nums text-white">
                {settings.unpaidExpiryMinutes ?? 30}
                <span className="ml-1 text-[10px] font-bold text-white/35">{copy.minutesLabel}</span>
              </p>
            </div>
          </div>
          <Link
            href="/super-admin/settings"
            className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-white/[0.04] px-4 text-[12px] font-extrabold text-white/65 ring-1 ring-white/10 transition-all hover:bg-white/[0.07] hover:text-white"
          >
            <Settings aria-hidden className="h-3.5 w-3.5" />
            {copy.editSettingsLabel}
          </Link>
        </section>

        <section className="rounded-[26px] border border-white/[0.08] bg-white/[0.02] p-5 ring-1 ring-white/[0.03] md:p-6">
          <h2 className="text-lg font-extrabold tracking-tight text-white">{copy.integrationsHeading}</h2>
          <p className="mt-1 text-[13px] leading-relaxed text-white/55">{copy.integrationsBody}</p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.1em] ring-1 ${
                integrations.mode === 'live'
                  ? 'bg-emerald-400/10 text-emerald-200 ring-emerald-400/25'
                  : 'bg-amber-400/10 text-amber-200 ring-amber-400/25'
              }`}
            >
              {copy.modeLabel}: {integrations.mode === 'live' ? copy.liveLabel : copy.mockLabel}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.1em] ring-1 ${
                integrations.vaultReady
                  ? 'bg-emerald-400/10 text-emerald-200 ring-emerald-400/25'
                  : 'bg-red/10 text-red-200 ring-red/30'
              }`}
            >
              <ShieldCheck aria-hidden className="h-3 w-3" />
              {copy.vaultLabel}: {integrations.vaultReady ? copy.readyLabel : copy.missingLabel}
            </span>
          </div>
          <Link
            href="/super-admin/settings"
            className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-white/[0.04] px-4 text-[12px] font-extrabold text-white/65 ring-1 ring-white/10 transition-all hover:bg-white/[0.07] hover:text-white"
          >
            <ShieldCheck aria-hidden className="h-3.5 w-3.5" />
            {copy.editIntegrationsLabel}
          </Link>
        </section>
      </div>

      <section className="rounded-[26px] border border-white/[0.08] bg-white/[0.02] p-5 ring-1 ring-white/[0.03] md:p-6">
        <h2 className="text-lg font-extrabold tracking-tight text-white">{copy.publicHeading}</h2>
        <p className="mt-1 text-[13px] leading-relaxed text-white/55">{copy.publicBody}</p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {pages.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              className="group flex min-h-[76px] items-center gap-3 rounded-2xl bg-black/20 px-4 py-3 ring-1 ring-white/[0.07] transition-all hover:bg-white/[0.05] hover:ring-white/15"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/[0.05] text-white/60 ring-1 ring-white/10 transition-colors group-hover:text-white">
                <Icon aria-hidden className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-extrabold text-white">{label}</span>
                <span className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-bold text-white/35 group-hover:text-white/55">
                  {copy.openLabel}
                  <ExternalLink aria-hidden className="h-2.5 w-2.5" />
                </span>
              </span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  )
}
