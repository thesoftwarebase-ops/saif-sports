import Link from 'next/link'
import { Reveal } from '@/components/ui/reveal'

export interface CloserCopy {
  heading: string
  body: string
  ctaLabel: string
}

/**
 * Shared closing CTA for every public page except Enquiry.
 * Each page passes its own copy; the design stays identical.
 */
export function CloserCta({ copy, href = '/dashboard' }: { copy: CloserCopy; href?: string }) {
  return (
    <section className="mx-auto max-w-5xl px-4 pb-16 md:pb-24">
      <Reveal>
        <div data-keep-dark className="relative overflow-hidden rounded-3xl bg-navy px-6 py-14 text-center text-white ring-1 ring-white/10 md:py-16">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(60% 90% at 50% 110%, rgba(31,58,147,0.8), transparent 70%)',
            }}
          />
          <span
            aria-hidden
            className="absolute inset-x-16 top-0 h-[3px] rounded-full bg-gradient-to-r from-transparent via-red to-transparent"
          />
          <h2 className="relative text-3xl font-extrabold tracking-tight md:text-5xl">
            {copy.heading}
          </h2>
          <p className="relative mx-auto mt-3 max-w-md text-sm leading-relaxed text-white/70 md:text-base">
            {copy.body}
          </p>
          <Link
            href={href}
            className="relative mt-8 inline-block rounded-full bg-blue px-10 py-4 text-sm font-bold text-white shadow-[0_8px_40px_rgba(31,58,147,0.55)] transition-transform hover:scale-[1.03] active:scale-[0.98]"
          >
            {copy.ctaLabel}
          </Link>
        </div>
      </Reveal>
    </section>
  )
}
