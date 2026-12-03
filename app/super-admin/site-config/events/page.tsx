import { CalendarDays, Image, Sparkles } from 'lucide-react'
import { getEventsPage, getUi } from '@/data/site'
import {
  SiteConfigPills,
  SiteConfigProse,
  SiteConfigSection,
  SiteConfigShell,
} from '@/components/super-admin/site-config-shell'

export const dynamic = 'force-dynamic'

export default async function SiteConfigEventsPage() {
  const [ui, page] = await Promise.all([getUi(), getEventsPage()])
  const copy = ui.staff.siteConfig
  const eventCount = page.sections.reduce((count, section) => count + section.items.length, 0)
  const photoCount = page.sections.reduce(
    (count, section) => count + section.items.reduce((inner, item) => inner + item.photos.length, 0),
    0,
  )

  return (
    <SiteConfigShell
      icon={CalendarDays}
      eyebrow={copy.publicPageTypeLabel}
      title={copy.eventsLabel}
      body={copy.eventsBody}
      backLabel={copy.backLabel}
      liveHref="/events"
      liveLabel={copy.livePageLabel}
      snapshotLabel={copy.snapshotLabel}
      stats={[
        { label: copy.collectionsLabel, value: String(page.sections.length), icon: Sparkles },
        { label: copy.eventsLabel, value: String(eventCount), icon: CalendarDays },
        { label: copy.photosLabel, value: String(photoCount), icon: Image },
      ]}
    >
      <div className="grid gap-5 lg:grid-cols-2">
        <SiteConfigSection title={copy.heroLabel}>
          <SiteConfigProse>
            <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-violet-200/60">{page.eyebrow}</p>
            <p className="text-2xl font-black tracking-tight text-white">{page.heading}</p>
            <p>{page.subheading}</p>
          </SiteConfigProse>
        </SiteConfigSection>

        <SiteConfigSection title={copy.hireLabel}>
          <p className="text-xl font-black tracking-tight text-white">{page.hire.heading}</p>
          <p className="mt-1 text-[13px] font-semibold leading-relaxed text-white/55">{page.hire.body}</p>
          <div className="mt-3">
            <SiteConfigPills items={[page.hire.ctaLabel]} />
          </div>
        </SiteConfigSection>
      </div>

      <SiteConfigSection title={copy.collectionsLabel}>
        <div className="grid gap-3 lg:grid-cols-3">
          {page.sections.map((section) => (
            <div key={section.id} className="rounded-2xl bg-black/20 p-3.5 ring-1 ring-white/[0.06]">
              <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-violet-200/60">{section.heading}</p>
              <ul className="mt-2 space-y-2">
                {section.items.map((item) => (
                  <li key={item.id} className="rounded-xl bg-white/[0.03] p-2.5 ring-1 ring-white/[0.05]">
                    <p className="text-[12px] font-extrabold text-white/75">{item.name}</p>
                    <p className="mt-0.5 text-[10px] font-bold text-white/35">{item.date}</p>
                    <p className="mt-1 line-clamp-2 text-[10px] font-semibold leading-relaxed text-white/40">
                      {item.details}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </SiteConfigSection>

      <SiteConfigSection title={copy.closerLabel}>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-violet-500/15 via-white/[0.03] to-blue/10 p-4 ring-1 ring-white/[0.08]">
          <div>
            <p className="text-xl font-black tracking-tight text-white">{page.closer.heading}</p>
            <p className="mt-1 text-[13px] font-semibold text-white/50">{page.closer.body}</p>
          </div>
          <SiteConfigPills items={[page.closer.ctaLabel]} />
        </div>
      </SiteConfigSection>
    </SiteConfigShell>
  )
}
