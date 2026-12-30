import { getAboutHero, getUi } from '@/data/site'
import { AboutCarousel } from '@/components/about/about-carousel'
import { AboutVideo } from '@/components/about/about-video'
import { AboutOwner } from '@/components/about/about-owner'
import { AboutFaq } from '@/components/about/about-faq'
import { CloserCta } from '@/components/closer-cta'

// Public About page: brand advertising only. No prices, no slots.
// Rendered per request so DB-backed content and local media URLs stay current.
export const dynamic = 'force-dynamic'

export default async function AboutPage() {
  const [{ hero, video, owner, faq, closer }, ui] = await Promise.all([
    getAboutHero(),
    getUi(),
  ])

  return (
    <div data-public-page>
      <AboutCarousel
        eyebrow={hero.eyebrow}
        pre={hero.pre}
        post={hero.post}
        subheading={hero.subheading}
        slides={hero.slides}
        slideSeconds={hero.slideSeconds}
        carouselLabel={ui.about.carouselLabel}
        slidesLabel={ui.about.slidesLabel}
        showLabel={ui.about.showLabel}
        prevLabel={ui.about.prevLabel}
        nextLabel={ui.about.nextLabel}
      />
      <AboutVideo section={video} />
      <AboutOwner section={owner} />
      <AboutFaq section={faq} />
      <CloserCta copy={closer} href="/dashboard" />
    </div>
  )
}
