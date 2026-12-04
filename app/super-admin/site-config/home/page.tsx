import { CalendarDays, Globe2, Star } from 'lucide-react'
import { getHomeHero, getTestimonials, getUi } from '@/data/site'
import { HomeConfigEditor } from '@/components/super-admin/home-config-editor'
import { SiteConfigShell } from '@/components/super-admin/site-config-shell'

export const dynamic = 'force-dynamic'

export default async function SiteConfigHomePage() {
  const [ui, home, testimonials] = await Promise.all([getUi(), getHomeHero(), getTestimonials()])
  const copy = ui.staff.siteConfig
  const { hero, sections } = home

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
      <HomeConfigEditor initial={{ hero, sections, testimonials }} copy={copy} />
    </SiteConfigShell>
  )
}
