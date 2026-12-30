import { getHomeHero, getTestimonials, getSettings, getUi } from '@/data/site'
import { HeroCarousel } from '@/components/hero/hero-carousel'
import { ExperienceBand } from '@/components/home/experience-band'
import { BookingSteps } from '@/components/home/booking-steps'
import { TestimonialsSection } from '@/components/home/testimonials-section'
import { FirstVisit } from '@/components/home/first-visit'
import { Closer } from '@/components/home/closer'

// Public home: brand advertising only. No prices, no slots —
// those live inside the dashboard after login.
// Thin composer: fetches once via site.js, sections render the data.
// Rendered per request so DB-backed content, admin saves and the one-time
// media URL migration are reflected immediately (no build-time mock HTML).
export const dynamic = 'force-dynamic'

export default async function HomePage() {
  const [{ hero, slideSeconds, sections }, testimonials, settings, ui] = await Promise.all([
    getHomeHero(),
    getTestimonials(),
    getSettings(),
    getUi(),
  ])

  return (
    <div data-public-page>
      <HeroCarousel
        eyebrow={hero.eyebrow}
        pre={hero.pre}
        post={hero.post}
        subheading={hero.subheading}
        ctaLabel={hero.ctaLabel}
        secondaryCtaLabel={ui.hero.secondaryCtaLabel}
        carouselLabel={hero.carouselLabel}
        highlightsLabel={hero.highlightsLabel}
        showLabel={hero.showLabel}
        prevLabel={hero.prevLabel}
        nextLabel={hero.nextLabel}
        installTitle={ui.install.title}
        installCaption={ui.install.caption}
        slides={hero.slides}
        slideSeconds={slideSeconds}
      />
      <ExperienceBand section={sections.experience} venueName={settings.venueName} />
      <BookingSteps
        meta={sections.stepsMeta}
        steps={sections.steps}
        visit={sections.visit}
        venueArea={settings.venueArea}
        bookCtaLabel={hero.ctaLabel}
      />
      <TestimonialsSection
        heading={sections.testimonialsMeta.heading}
        mention={sections.testimonialsMeta.mention}
        items={testimonials}
      />
      <FirstVisit section={sections.firstVisit} />
      <Closer section={sections.closer} />
    </div>
  )
}
