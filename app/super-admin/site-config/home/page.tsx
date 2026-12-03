import { CalendarDays, Globe2, Star } from 'lucide-react'
import { getHomeHero, getTestimonials, getUi } from '@/data/site'
import {
  SiteConfigPills,
  SiteConfigProse,
  SiteConfigSection,
  SiteConfigShell,
} from '@/components/super-admin/site-config-shell'

export const dynamic = 'force-dynamic'

export default async function SiteConfigHomePage() {
  const [ui, home, testimonials] = await Promise.all([getUi(), getHomeHero(), getTestimonials()])
  const copy = ui.staff.siteConfig
  const { hero, sections, slideSeconds } = home

  return (
    <SiteConfigShell
      icon={Globe2}
      eyebrow={copy.publicPageTypeLabel}
      title={copy.homeLabel}
      body={copy.homeBody}
      backLabel={copy.backLabel}
      liveHref="/"
      liveLabel={copy.livePageLabel}
      snapshotLabel={copy.snapshotLabel}
      stats={[
        { label: copy.slidesLabel, value: String(hero.slides.length), icon: Globe2 },
        { label: copy.stepsLabel, value: String(sections.steps.length), icon: CalendarDays },
        { label: copy.testimonialsLabel, value: String(testimonials.length), icon: Star },
      ]}
    >
      <div className="grid gap-5 lg:grid-cols-2">
        <SiteConfigSection title={copy.heroLabel}>
          <SiteConfigProse>
            <p className="text-2xl font-black tracking-tight text-white">
              {hero.pre} <span className="text-blue-200">{hero.post}</span>
            </p>
            <p>{hero.subheading}</p>
          </SiteConfigProse>
          <div className="mt-4">
            <SiteConfigPills
              items={[hero.ctaLabel, ...hero.slides.map((slide) => slide.caption), `${slideSeconds}s`]}
            />
          </div>
        </SiteConfigSection>

        <SiteConfigSection title={copy.testimonialsLabel}>
          <ul className="max-h-[420px] space-y-3 overflow-y-auto pr-1">
            {testimonials.map((testimonial: { id: string; quote: string; name: string; handle: string }) => (
              <li key={testimonial.id} className="rounded-2xl bg-black/20 px-3.5 py-3 ring-1 ring-white/[0.06]">
                <p className="text-[12px] font-semibold leading-relaxed text-white/65">“{testimonial.quote}”</p>
                <p className="mt-1.5 text-[10px] font-extrabold uppercase tracking-[0.08em] text-white/30">
                  {testimonial.name} · {testimonial.handle}
                </p>
              </li>
            ))}
          </ul>
        </SiteConfigSection>
      </div>

      <SiteConfigSection title={copy.experienceLabel}>
        <div className="rounded-2xl bg-black/20 p-4 ring-1 ring-white/[0.06]">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.12em] text-blue-200/60">
            {sections.experience.eyebrow}
          </p>
          <p className="mt-1 text-xl font-black tracking-tight text-white">{sections.experience.heading}</p>
          <p className="mt-2 text-[13px] font-semibold leading-relaxed text-white/55">
            {sections.experience.body}
          </p>
          <div className="mt-3">
            <SiteConfigPills items={sections.experience.points} />
          </div>
        </div>
      </SiteConfigSection>

      <div className="grid gap-5 lg:grid-cols-2">
        <SiteConfigSection title={copy.bookingStepsLabel}>
          <ol className="grid gap-2">
            {sections.steps.map((step, index) => (
              <li key={step.id} className="flex gap-3 rounded-2xl bg-black/20 p-3 ring-1 ring-white/[0.06]">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-red/15 text-[11px] font-black text-red-100 ring-1 ring-red/30">
                  {index + 1}
                </span>
                <div>
                  <p className="text-[13px] font-extrabold text-white/80">{step.heading}</p>
                  <p className="mt-0.5 text-[11px] font-semibold leading-relaxed text-white/45">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </SiteConfigSection>

        <SiteConfigSection title={copy.firstVisitLabel}>
          <p className="text-[13px] font-semibold leading-relaxed text-white/55">{sections.firstVisit.body}</p>
          <ul className="mt-3 grid gap-2">
            {sections.firstVisit.points.map((point) => (
              <li key={point.id} className="rounded-2xl bg-black/20 p-3 ring-1 ring-white/[0.06]">
                <p className="text-[13px] font-extrabold text-white/80">{point.heading}</p>
                <p className="mt-0.5 text-[11px] font-semibold leading-relaxed text-white/45">{point.body}</p>
              </li>
            ))}
          </ul>
        </SiteConfigSection>
      </div>

      <SiteConfigSection title={copy.closerLabel}>
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-blue/15 via-white/[0.03] to-red/10 p-4 ring-1 ring-white/[0.08]">
          <div>
            <p className="text-xl font-black tracking-tight text-white">{sections.closer.heading}</p>
            <p className="mt-1 text-[13px] font-semibold text-white/50">{sections.closer.body}</p>
          </div>
          <SiteConfigPills items={[sections.closer.ctaLabel]} />
        </div>
      </SiteConfigSection>
    </SiteConfigShell>
  )
}
