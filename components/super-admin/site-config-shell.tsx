import Link from 'next/link'
import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { ArrowLeft, ArrowUpRight, Sparkles } from 'lucide-react'

export interface SiteConfigStat {
  label: string
  value: string
  icon: LucideIcon
}

export function SiteConfigShell({
  icon: Icon,
  eyebrow,
  title,
  body,
  backLabel,
  liveHref,
  liveLabel,
  snapshotLabel,
  stats,
  children,
}: {
  icon: LucideIcon
  eyebrow: string
  title: string
  body: string
  backLabel: string
  liveHref?: string
  liveLabel: string
  snapshotLabel: string
  stats: SiteConfigStat[]
  children: ReactNode
}) {
  return (
    <div className="space-y-5">
      <Link
        href="/super-admin/site-config"
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-2 text-[12px] font-extrabold text-white/45 transition-colors hover:text-white"
      >
        <ArrowLeft aria-hidden className="h-4 w-4" />
        {backLabel}
      </Link>

      <section className="relative overflow-hidden rounded-[28px] border border-white/[0.08] bg-gradient-to-br from-white/[0.05] via-white/[0.02] to-blue/[0.08] p-5 ring-1 ring-white/[0.03] md:p-7">
        <span
          aria-hidden
          className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-[radial-gradient(closest-side,rgba(31,58,147,0.28),transparent)] blur-2xl"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute -bottom-24 -left-20 h-56 w-56 rounded-full bg-[radial-gradient(closest-side,rgba(220,38,38,0.12),transparent)] blur-2xl"
        />
        <div className="relative flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue/15 text-blue-100 ring-1 ring-blue/30">
              <Icon aria-hidden className="h-6 w-6" />
            </span>
            <div className="min-w-0">
              <p className="text-[9px] font-extrabold uppercase tracking-[0.18em] text-blue-200/60">{eyebrow}</p>
              <h1 className="mt-0.5 text-2xl font-black tracking-tight text-white md:text-3xl">{title}</h1>
              <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-white/55">{body}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {liveHref && (
              <a
                href={liveHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-white/[0.05] px-3.5 text-[11px] font-extrabold text-white/65 ring-1 ring-white/10 transition-all hover:bg-white/[0.08] hover:text-white"
              >
                {liveLabel}
                <ArrowUpRight aria-hidden className="h-3.5 w-3.5" />
              </a>
            )}
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-400/[0.08] px-3 py-1.5 text-[9px] font-extrabold uppercase tracking-[0.12em] text-emerald-200/75 ring-1 ring-emerald-400/20">
              <Sparkles aria-hidden className="h-3 w-3" />
              {snapshotLabel}
            </span>
          </div>
        </div>

        <div className={`relative mt-5 grid gap-2 ${stats.length > 2 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
          {stats.map(({ label, value, icon: StatIcon }) => (
            <div key={label} className="rounded-2xl bg-black/20 px-3 py-3 ring-1 ring-white/[0.07]">
              <StatIcon aria-hidden className="h-4 w-4 text-white/25" />
              <p className="mt-2 text-[9px] font-extrabold uppercase tracking-[0.1em] text-white/35">{label}</p>
              <p className="mt-0.5 text-lg font-black tabular-nums text-white">{value}</p>
            </div>
          ))}
        </div>
      </section>

      {children}
    </div>
  )
}

export function SiteConfigSection({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children: ReactNode
}) {
  return (
    <section className="rounded-[26px] border border-white/[0.08] bg-white/[0.02] p-5 ring-1 ring-white/[0.03] md:p-6">
      <h2 className="text-lg font-extrabold tracking-tight text-white">{title}</h2>
      {description && <p className="mt-1 text-[13px] leading-relaxed text-white/50">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  )
}

export function SiteConfigRows({ items }: { items: Array<[string, string]> }) {
  return (
    <dl className="grid gap-2.5 text-[13px]">
      {items.map(([term, value]) => (
        <div
          key={term}
          className="grid grid-cols-[120px_minmax(0,1fr)] items-baseline gap-2 border-b border-white/[0.05] pb-2 last:border-0 last:pb-0"
        >
          <dt className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-white/30">{term}</dt>
          <dd className="break-words font-bold text-white/70">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

export function SiteConfigPills({ items }: { items: string[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((item) => (
        <span
          key={item}
          className="rounded-full bg-white/[0.05] px-2.5 py-1 text-[10px] font-bold text-white/55 ring-1 ring-white/10"
        >
          {item}
        </span>
      ))}
    </div>
  )
}

export function SiteConfigProse({ children }: { children: ReactNode }) {
  return <div className="space-y-2 text-[13px] font-semibold leading-relaxed text-white/60">{children}</div>
}
