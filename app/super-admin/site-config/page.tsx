import Link from 'next/link'
import type { LucideIcon } from 'lucide-react'
import {
  ArrowUpRight,
  CalendarDays,
  Globe2,
  Info,
  LayoutDashboard,
  LayoutPanelTop,
  Mail,
  PanelBottom,
} from 'lucide-react'
import {
  getAboutHero,
  getEnquiryPage,
  getEventsPage,
  getHomeHero,
  getSettings,
  getTestimonials,
  getUi,
} from '@/data/site'

export const dynamic = 'force-dynamic'

interface SiteCard {
  href: string
  label: string
  body: string
  type: string
  meta: string
  icon: LucideIcon
  tone: string
  iconTone: string
  accent: string
}

export default async function SiteConfigPage() {
  const [ui, settings, home, about, enquiry, events, testimonials] = await Promise.all([
    getUi(),
    getSettings(),
    getHomeHero(),
    getAboutHero(),
    getEnquiryPage(),
    getEventsPage(),
    getTestimonials(),
  ])
  const copy = ui.staff.siteConfig

  const cards: SiteCard[] = [
    {
      href: '/super-admin/site-config/home',
      label: copy.homeLabel,
      body: copy.homeBody,
      type: copy.publicPageTypeLabel,
      meta: `${home.hero.slides.length} ${copy.slidesLabel} · ${testimonials.length} ${copy.testimonialsLabel}`,
      icon: Globe2,
      tone: 'from-blue/20 via-blue/[0.05] to-transparent',
      iconTone: 'bg-blue/15 text-blue-100 ring-blue/30',
      accent: 'from-blue via-cyan-300 to-transparent',
    },
    {
      href: '/super-admin/site-config/about',
      label: copy.aboutLabel,
      body: copy.aboutBody,
      type: copy.publicPageTypeLabel,
      meta: `${about.hero.slides.length} ${copy.slidesLabel} · ${about.faq.items.length} ${copy.faqsLabel}`,
      icon: Info,
      tone: 'from-amber-400/20 via-amber-400/[0.05] to-transparent',
      iconTone: 'bg-amber-400/15 text-amber-100 ring-amber-400/30',
      accent: 'from-amber-400 via-yellow-200 to-transparent',
    },
    {
      href: '/super-admin/site-config/enquiry',
      label: copy.enquiryLabel,
      body: copy.enquiryBody,
      type: copy.publicPageTypeLabel,
      meta: `4 ${copy.fieldsLabel} · ${ui.footer.socials.length} ${copy.socialsLabel}`,
      icon: Mail,
      tone: 'from-red/20 via-red/[0.05] to-transparent',
      iconTone: 'bg-red/15 text-red-100 ring-red/30',
      accent: 'from-red via-orange-300 to-transparent',
    },
    {
      href: '/super-admin/site-config/events',
      label: copy.eventsLabel,
      body: copy.eventsBody,
      type: copy.publicPageTypeLabel,
      meta: `${events.sections.length} ${copy.collectionsLabel}`,
      icon: CalendarDays,
      tone: 'from-violet-500/20 via-violet-500/[0.05] to-transparent',
      iconTone: 'bg-violet-500/15 text-violet-100 ring-violet-400/30',
      accent: 'from-violet-400 via-fuchsia-300 to-transparent',
    },
    {
      href: '/super-admin/site-config/navbar',
      label: copy.navbarLabel,
      body: copy.navbarBody,
      type: copy.chromeTypeLabel,
      meta: `${ui.navigation.links.length} ${copy.linksLabel} · ${settings.venueName}`,
      icon: LayoutPanelTop,
      tone: 'from-emerald-400/20 via-emerald-400/[0.05] to-transparent',
      iconTone: 'bg-emerald-400/15 text-emerald-100 ring-emerald-400/30',
      accent: 'from-emerald-400 via-teal-300 to-transparent',
    },
    {
      href: '/super-admin/site-config/footer',
      label: copy.footerLabel,
      body: copy.footerBody,
      type: copy.chromeTypeLabel,
      meta: `${ui.footer.socials.length} ${copy.socialsLabel} · ${ui.navigation.links.length} ${copy.linksLabel}`,
      icon: PanelBottom,
      tone: 'from-sky-400/20 via-sky-400/[0.05] to-transparent',
      iconTone: 'bg-sky-400/15 text-sky-100 ring-sky-400/30',
      accent: 'from-sky-400 via-indigo-300 to-transparent',
    },
  ]

  return (
    <div className="space-y-5">
      <section className="relative overflow-hidden rounded-[30px] border border-white/[0.08] bg-gradient-to-br from-white/[0.06] via-white/[0.02] to-blue/[0.09] p-5 ring-1 ring-white/[0.03] md:p-8">
        <span
          aria-hidden
          className="pointer-events-none absolute -right-24 -top-28 h-80 w-80 rounded-full bg-[radial-gradient(closest-side,rgba(31,58,147,0.4),transparent)] blur-2xl"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute -bottom-28 -left-24 h-72 w-72 rounded-full bg-[radial-gradient(closest-side,rgba(220,38,38,0.16),transparent)] blur-2xl"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent"
        />
        <div className="relative flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-4">
            <span className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-blue/15 text-blue-100 ring-1 ring-blue/30">
              <LayoutDashboard aria-hidden className="h-7 w-7" />
              <span aria-hidden className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full bg-emerald-400 ring-2 ring-avatar-ring" />
            </span>
            <div className="min-w-0">
              <p className="text-[9px] font-extrabold uppercase tracking-[0.2em] text-blue-200/60">
                {ui.staffTabs.find((tab) => tab.href === '/super-admin/site-config')?.label ?? copy.heading}
              </p>
              <h1 className="mt-1 text-3xl font-black tracking-tight text-white md:text-4xl">{copy.heading}</h1>
              <p className="mt-2 max-w-2xl text-[13px] leading-relaxed text-white/55 md:text-[14px]">{copy.hubBody}</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.05] px-3 py-1 text-[9px] font-extrabold uppercase tracking-[0.12em] text-white/50 ring-1 ring-white/10">
                  6 {copy.areasLabel}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/[0.08] px-3 py-1 text-[9px] font-extrabold uppercase tracking-[0.12em] text-emerald-200/70 ring-1 ring-emerald-400/20">
                  <span aria-hidden className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
                  {copy.snapshotLabel}
                </span>
              </div>
            </div>
          </div>
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-white/[0.05] px-4 text-[11px] font-extrabold text-white/65 ring-1 ring-white/10 transition-all hover:bg-white/[0.08] hover:text-white"
          >
            {copy.livePageLabel}
            <ArrowUpRight aria-hidden className="h-3.5 w-3.5" />
          </a>
        </div>
      </section>

      <section className="rounded-[26px] border border-white/[0.08] bg-white/[0.02] p-4 ring-1 ring-white/[0.03] md:p-5">
        <div className="mb-4 px-1">
          <h2 className="text-xl font-extrabold tracking-tight text-white">{copy.cardsHeading}</h2>
          <p className="mt-1 text-[13px] leading-relaxed text-white/50">{copy.cardsBody}</p>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {cards.map((card, index) => {
            const Icon = card.icon
            return (
              <Link
                key={card.href}
                href={card.href}
                className={`group relative flex min-h-[250px] flex-col overflow-hidden rounded-[24px] border border-white/[0.08] bg-gradient-to-br ${card.tone} p-5 ring-1 ring-white/[0.02] transition-all duration-300 hover:-translate-y-1 hover:border-white/15 hover:ring-white/10`}
              >
                <span
                  aria-hidden
                  className={`absolute inset-x-5 top-0 h-[2px] rounded-full bg-gradient-to-r ${card.accent} opacity-60 transition-opacity duration-300 group-hover:opacity-100`}
                />
                <span
                  aria-hidden
                  className="pointer-events-none absolute -right-14 -top-16 h-40 w-40 rounded-full bg-white/[0.06] blur-2xl transition-all duration-300 group-hover:bg-white/[0.1]"
                />
                <div className="relative flex items-start justify-between gap-3">
                  <span className={`flex h-12 w-12 items-center justify-center rounded-2xl ring-1 ${card.iconTone}`}>
                    <Icon aria-hidden className="h-6 w-6" />
                  </span>
                  <span className="text-[10px] font-extrabold tabular-nums tracking-[0.16em] text-white/20">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                </div>
                <p className="relative mt-4 text-[9px] font-extrabold uppercase tracking-[0.16em] text-white/35">
                  {card.type}
                </p>
                <h3 className="relative mt-1 text-xl font-black tracking-tight text-white">{card.label}</h3>
                <p className="relative mt-1.5 text-[12px] font-semibold leading-relaxed text-white/50">{card.body}</p>
                <div className="relative mt-auto flex items-center justify-between gap-3 border-t border-white/[0.08] pt-3">
                  <span className="truncate text-[10px] font-bold text-white/35">{card.meta}</span>
                  <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-extrabold uppercase tracking-[0.1em] text-white/45 transition-colors group-hover:text-white">
                    {copy.openCardLabel}
                    <ArrowUpRight
                      aria-hidden
                      className="h-3.5 w-3.5 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    />
                  </span>
                </div>
              </Link>
            )
          })}
        </div>
      </section>
    </div>
  )
}
