import { Heart } from 'lucide-react'
import { Reveal } from '@/components/ui/reveal'
import { TestimonialWall } from '@/components/home/testimonial-wall'

export interface WallItem {
  id: string
  quote: string
  name: string
  handle: string
}

export function TestimonialsSection({
  heading,
  mention,
  items,
}: {
  heading: string
  mention: string
  items: WallItem[]
}) {
  return (
    <section className="relative overflow-hidden bg-[#060f28] py-16 text-white md:py-24">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-72"
        style={{
          background:
            'radial-gradient(45% 100% at 50% 0%, rgba(31,58,147,0.45), transparent 70%), radial-gradient(30% 70% at 80% 0%, rgba(220,38,38,0.18), transparent 70%)',
        }}
      />
      <div className="relative mx-auto max-w-5xl px-4">
        <Reveal>
          <h2 className="flex items-center justify-center gap-3 text-center text-3xl font-extrabold tracking-tight text-white md:text-4xl">
            {heading}
            <Heart aria-hidden className="h-8 w-8 fill-red text-red md:h-9 md:w-9" />
          </h2>
        </Reveal>
        <Reveal delayMs={120}>
          <TestimonialWall items={items} mention={mention} />
        </Reveal>
      </div>
    </section>
  )
}
