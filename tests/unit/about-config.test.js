import { describe, expect, it } from 'vitest'
import { aboutConfigInputSchema, aboutHeroSchema } from '@/data/schemas'
import { aboutCloser, aboutFaq, aboutHero, aboutOwner, aboutVideo } from '@/data/mock/pages/about.js'

const labels = {
  carouselLabel: 'About images',
  slidesLabel: 'Ground images',
  showLabel: 'Show',
  prevLabel: 'Previous image',
  nextLabel: 'Next image',
}

const base = () => ({
  hero: structuredClone(aboutHero),
  video: structuredClone(aboutVideo),
  owner: structuredClone(aboutOwner),
  faq: structuredClone(aboutFaq),
  closer: structuredClone(aboutCloser),
  labels: { ...labels },
})

describe('about config input', () => {
  it('accepts the live mock content and defaults slide timing', () => {
    const hero = aboutHeroSchema.parse(aboutHero)
    expect(hero.slideSeconds).toBe(7)
    expect(aboutConfigInputSchema.safeParse(base()).success).toBe(true)
  })

  it('allows relative image paths used by the public page', () => {
    const input = base()
    input.hero.slides[0].image = '/about-images/landscape-2.jpeg'
    input.owner.image = '/about-images/owner.png'
    expect(aboutConfigInputSchema.safeParse(input).success).toBe(true)
  })

  it('rejects duplicate slide and FAQ ids', () => {
    const input = base()
    input.hero.slides[1].id = input.hero.slides[0].id
    expect(aboutConfigInputSchema.safeParse(input).success).toBe(false)

    const faq = base()
    faq.faq.items[1].id = faq.faq.items[0].id
    expect(aboutConfigInputSchema.safeParse(faq).success).toBe(false)
  })
})
