'use client'

/*
 * About owner spotlight: image left, the owner's own words right.
 * Deliberately quiet — one framed portrait, one oversized quote, one
 * name. The portrait file is small, so it sits compact instead of
 * fighting upscale blur.
 *
 * The quote is the owner's voice (placeholder until he dictates the
 * final words) — everything arrives via props from `data/site.js`.
 */

import { Reveal } from '@/components/ui/reveal'
import { SectionEyebrow } from '@/components/ui/section-eyebrow'
import { AssetImage } from '@/components/ui/asset-image'

export interface AboutOwnerSection {
  eyebrow: string
  quote: string
  name: string
  image: string
  imageAlt: string
}

/* ------------------------------------------------------------------ */
/* OwnerPortrait — compact framed portrait + caption                    */
/* ------------------------------------------------------------------ */

function OwnerPortrait({ image, alt }: { image: string; alt: string }) {
  return (
    <Reveal>
      <figure className="mx-auto w-full max-w-[210px]">
        <span className="relative block overflow-hidden rounded-[20px] ring-1 ring-white/15 shadow-[0_24px_70px_rgba(0,0,0,0.55)]">
          <AssetImage
            src={image}
            alt={alt}
            width={420}
            height={560}
            widths={[210, 420, 630]}
            sizes="210px"
            baseWidth={420}
            quality={78}
            loading="lazy"
            decoding="async"
            className="aspect-[3/4] w-full object-cover object-top"
          />
          <span
            aria-hidden
            className="absolute inset-x-10 top-0 h-[3px] rounded-full bg-gradient-to-r from-transparent via-blue-400 to-transparent"
          />
          <span
            aria-hidden
            className="absolute inset-0 bg-gradient-to-t from-canvas/30 via-transparent to-transparent"
          />
        </span>
      </figure>
    </Reveal>
  )
}

/* ------------------------------------------------------------------ */
/* AboutOwner — section orchestrator                                    */
/* ------------------------------------------------------------------ */

export function AboutOwner({ section }: { section: AboutOwnerSection }) {
  return (
    <section className="relative overflow-hidden bg-canvas py-16 text-white md:py-24">
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_45%_at_80%_40%,rgba(31,58,147,0.35),transparent_70%)]"
      />
      <div className="relative mx-auto grid max-w-5xl items-center gap-10 px-4 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-14">
        <OwnerPortrait image={section.image} alt={section.imageAlt} />
        <figure>
          <Reveal>
            <SectionEyebrow>{section.eyebrow}</SectionEyebrow>
          </Reveal>
          <Reveal delayMs={80}>
            <blockquote className="mt-4">
              <p className="text-2xl font-extrabold leading-snug tracking-tight md:text-[2rem]">
                <span aria-hidden className="mr-1 text-blue-400">
                  &ldquo;
                </span>
                {section.quote}
                <span aria-hidden className="text-blue-400">
                  &rdquo;
                </span>
              </p>
            </blockquote>
          </Reveal>
          <Reveal delayMs={140}>
            <figcaption className="mt-5 flex items-center gap-3">
              <span
                aria-hidden
                className="h-6 w-1 rounded-full bg-blue-400 shadow-[0_0_12px_rgba(37,99,235,0.9)]"
              />
              <span className="text-lg font-extrabold tracking-tight">{section.name}</span>
            </figcaption>
          </Reveal>
        </figure>
      </div>
    </section>
  )
}
