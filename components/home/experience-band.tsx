import Link from 'next/link'
import { Reveal } from '@/components/ui/reveal'
import { AccentHeading } from '@/components/ui/accent-heading'
import { SectionEyebrow } from '@/components/ui/section-eyebrow'
import { AssetImage } from '@/components/ui/asset-image'

export interface ExperienceSection {
  eyebrow: string
  heading: string
  accent: string
  body: string
  image: string | null
  label: string
  ctaLabel: string
  points: string[]
}

export function ExperienceBand({
  section,
  venueName,
}: {
  section: ExperienceSection
  venueName: string
}) {
  return (
    <section className="relative overflow-hidden bg-canvas py-16 text-white md:py-24">
      <div className="relative mx-auto grid max-w-5xl items-center gap-10 px-4 md:grid-cols-2 md:gap-14">
        <Reveal>
          <div className="group relative">
            {/* Blue offset edge — signature frame behind the photo block */}
            <div
              aria-hidden
              className="absolute -inset-3 translate-x-3 translate-y-3 bg-gradient-to-br from-blue-400/70 via-blue-400/25 to-transparent"
              style={{ clipPath: 'polygon(6% 0, 100% 4%, 94% 100%, 0 96%)' }}
            />
            {/* Angular color block */}
            <div
              aria-hidden
              className="absolute -inset-3 bg-blue transition-transform duration-700 ease-out group-hover:scale-[1.02]"
              style={{ clipPath: 'polygon(6% 0, 100% 4%, 94% 100%, 0 96%)' }}
            />
            <div data-keep-dark className="relative aspect-[4/5] overflow-hidden bg-navy">
              {section.image ? (
                <AssetImage
                  src={section.image}
                  alt={`${section.label} at ${venueName}`}
                  width={800}
                  height={1000}
                  widths={[400, 640, 800]}
                  sizes="(min-width: 768px) 50vw, 100vw"
                  baseWidth={640}
                  quality={75}
                  loading="lazy"
                  decoding="async"
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04]"
                />
              ) : (
                <div
                  aria-hidden
                  className="absolute inset-0"
                  style={{
                    background:
                      'radial-gradient(70% 60% at 30% 20%, rgba(31,58,147,0.95), transparent 70%), radial-gradient(60% 50% at 80% 90%, rgba(37,99,235,0.45), transparent 70%), linear-gradient(180deg, #1F3A93 0%, #0B1F4D 100%)',
                  }}
                />
              )}
              <div
                aria-hidden
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-canvas/70 via-transparent to-transparent"
              />
              <span className="absolute bottom-4 left-4 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.2em] text-white backdrop-blur">
                {section.label}
              </span>
            </div>
          </div>
        </Reveal>
        <Reveal delayMs={120}>
          <SectionEyebrow>{section.eyebrow}</SectionEyebrow>
          <div className="mt-3">
            <AccentHeading
              dark
              size="text-4xl md:text-5xl"
              text={section.heading}
              accent={section.accent}
            />
          </div>
          <p className="mt-4 max-w-md leading-relaxed text-white/70">{section.body}</p>
          <ul className="mt-6 space-y-3">
            {section.points.map((point) => (
              <li key={point} className="flex items-center gap-3 text-sm font-semibold text-white/85">
                <span aria-hidden className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-400/15 text-xs font-extrabold text-blue-400 ring-1 ring-blue-400/40">
                  ✓
                </span>
                {point}
              </li>
            ))}
          </ul>
          <Link
            href="/about"
            className="mt-8 inline-block rounded-full bg-blue px-6 py-3 text-sm font-bold text-white transition-transform hover:scale-[1.02] active:scale-[0.98]"
          >
            {section.ctaLabel}
          </Link>
        </Reveal>
      </div>
    </section>
  )
}
