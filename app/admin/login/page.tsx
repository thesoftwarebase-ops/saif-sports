import Link from 'next/link'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { ArrowLeft, ArrowRight, ClipboardList, IndianRupee, ShieldCheck, Users } from 'lucide-react'
import { getAdminLoginPage } from '@/data/site'
import { SuperAdminLoginForm } from '@/components/super-admin/super-admin-login-form'
import { SectionEyebrow } from '@/components/ui/section-eyebrow'
import { Reveal } from '@/components/ui/reveal'

// Admin entry: phone + password only. Super-Admins have their own door.
export const revalidate = 3600

const ICONS = [ClipboardList, Users, IndianRupee] as const

export default async function AdminLoginPage() {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (session?.role === 'super-admin') redirect('/super-admin/money')
  if (session?.role === 'admin') redirect('/admin')
  if (session) redirect('/dashboard')

  const page = await getAdminLoginPage()

  return (
    <div className="relative overflow-hidden">
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(55%_35%_at_50%_0%,rgba(31,58,147,0.4),transparent_70%),radial-gradient(30%_25%_at_90%_40%,rgba(220,38,38,0.1),transparent_70%)]"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute -left-28 top-1/3 h-72 w-72 rounded-full bg-[radial-gradient(closest-side,rgba(220,38,38,0.12),transparent)] blur-3xl"
      />
      <div className="relative mx-auto max-w-6xl px-4 py-10 md:py-16">
        <Reveal>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full px-2 text-[13px] font-bold text-white/50 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
          >
            <ArrowLeft aria-hidden className="h-4 w-4" />
            {page.links.homeLabel}
          </Link>
        </Reveal>

        <div className="mt-5 grid gap-10 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-14">
          <div className="max-w-xl">
            <Reveal>
              <SectionEyebrow>{page.eyebrow}</SectionEyebrow>
            </Reveal>
            <Reveal delayMs={80}>
              <h1 className="mt-3 text-4xl font-extrabold leading-[1.05] tracking-tight text-white md:text-6xl">
                {page.heading}
              </h1>
            </Reveal>
            <Reveal delayMs={140}>
              <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-white/60 md:text-lg">{page.subheading}</p>
            </Reveal>
            <Reveal delayMs={200}>
              <span
                aria-hidden
                className="mt-6 block h-[3px] w-28 rounded-full bg-gradient-to-r from-blue via-[#7aa2ff] to-red"
              />
            </Reveal>
            <Reveal delayMs={260}>
              <div className="mt-8">
                <SuperAdminLoginForm
                  form={page.form}
                  outcome={page.outcome}
                  endpoint="/api/admin/login"
                  identifierKind="phone"
                  identifierPrefix="+91"
                  autoFocus
                />
              </div>
            </Reveal>
          </div>

          <Reveal delayMs={320}>
            <aside className="rounded-[26px] bg-gradient-to-br from-blue/50 via-white/10 to-red/50 p-[1.5px] shadow-[0_20px_80px_rgba(31,58,147,0.35)] ring-1 ring-white/10 lg:sticky lg:top-24">
              <div className="relative overflow-hidden rounded-[24px] bg-[#081126]/95 p-5 backdrop-blur md:p-6">
                <span
                  aria-hidden
                  className="pointer-events-none absolute inset-x-8 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-red/60 to-transparent"
                />
                <p className="inline-flex items-center gap-2 rounded-full bg-emerald-400/10 px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.16em] text-emerald-200 ring-1 ring-emerald-400/30">
                  <ShieldCheck aria-hidden className="h-3.5 w-3.5" />
                  {page.aside.badge}
                </p>
                <h2 className="mt-4 text-2xl font-extrabold leading-tight tracking-tight text-white">
                  {page.aside.heading}
                </h2>
                <p className="mt-2 text-[13px] font-semibold leading-relaxed text-white/55">{page.aside.body}</p>

                <ul className="mt-5 space-y-3">
                  {page.aside.items.map((item, index) => {
                    const Icon = ICONS[index] ?? ClipboardList
                    return (
                      <li key={item.title} className="flex gap-3 rounded-2xl bg-white/[0.03] px-3.5 py-3 ring-1 ring-white/[0.07]">
                        <span
                          aria-hidden
                          className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] text-white/65 ring-1 ring-white/10"
                        >
                          <Icon className="h-[17px] w-[17px]" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[13px] font-extrabold text-white">{item.title}</span>
                          <span className="mt-0.5 block text-[12px] font-semibold leading-relaxed text-white/45">{item.body}</span>
                        </span>
                      </li>
                    )
                  })}
                </ul>

                <div className="mt-5 rounded-2xl bg-amber-400/[0.06] px-3.5 py-3 ring-1 ring-amber-300/20">
                  <p className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-amber-200/80">
                    {page.aside.helpLabel}
                  </p>
                  <p className="mt-1 text-[12px] font-semibold leading-relaxed text-amber-100/65">{page.aside.helpBody}</p>
                </div>

                <p className="mt-4 text-[11px] font-semibold leading-relaxed text-white/35">{page.aside.securityLabel}</p>

                <div className="mt-5 space-y-2 border-t border-white/10 pt-4 text-[12px] font-bold">
                  <Link
                    href="/super-admin/login"
                    className="flex min-h-[40px] items-center justify-between gap-2 rounded-xl px-2.5 text-white/55 transition-colors hover:bg-white/[0.05] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
                  >
                    <span>
                      {page.links.superAdminPrompt} <span className="text-white/80">{page.links.superAdminLabel}</span>
                    </span>
                    <ArrowRight aria-hidden className="h-3.5 w-3.5 shrink-0" />
                  </Link>
                  <Link
                    href="/login"
                    className="flex min-h-[40px] items-center justify-between gap-2 rounded-xl px-2.5 text-white/55 transition-colors hover:bg-white/[0.05] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
                  >
                    <span>
                      {page.links.playerPrompt} <span className="text-white/80">{page.links.playerLabel}</span>
                    </span>
                    <ArrowRight aria-hidden className="h-3.5 w-3.5 shrink-0" />
                  </Link>
                </div>
              </div>
            </aside>
          </Reveal>
        </div>
      </div>
    </div>
  )
}
