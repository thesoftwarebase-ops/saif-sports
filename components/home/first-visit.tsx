import Link from 'next/link'
import { Reveal } from '@/components/ui/reveal'
import { AccentHeading } from '@/components/ui/accent-heading'
import { SectionEyebrow } from '@/components/ui/section-eyebrow'
import { AssetImage } from '@/components/ui/asset-image'

export interface FirstVisitPoint {
  id: string
  heading: string
  accent: string
  body: string
  image: string | null
}

export interface FirstVisitSection {
  eyebrow: string
  heading: string
  accent: string
  body: string
  points: FirstVisitPoint[]
  ctaLabel: string
}

// Flat block colors cycle per row — turftown discipline, our palette.
const BLOCK_COLORS = ['#1F3A93', '#DC2626', '#0D9488']

/**
 * First visit as alternating rows: image panel one side, heading +
 * two-line copy on the other, flipping every row. One accent word per
 * heading, no buttons inside rows — a single CTA closes the section.
 */
export function FirstVisit({ section }: { section: FirstVisitSection }) {
  return (
    <section className="bg-[#060f28] py-16 text-white md:py-24">
      <div className="mx-auto max-w-5xl px-4">
        <Reveal>
          <SectionEyebrow>{section.eyebrow}</SectionEyebrow>
          <div className="mt-3 max-w-2xl">
            <AccentHeading size="text-4xl md:text-5xl" text={section.heading} accent={section.accent} />
          </div>
          <p className="mt-4 max-w-md leading-relaxed text-white/70">{section.body}</p>
        </Reveal>
        <div className="mt-12 space-y-14 md:space-y-20">
          {section.points.map((point, i) => {
            const flip = i % 2 === 1
            const finish = i % 3
            return (
              <div
                key={point.id}
                className="grid items-center gap-8 border-t border-white/10 pt-10 md:grid-cols-2 md:gap-14 md:pt-14"
              >
                <Reveal className={flip ? 'md:order-2' : ''}>
                  <div className="group relative">
                    {/* Back slab: folded sheet, darker, offset */}
                    <div
                      aria-hidden
                      className="absolute inset-0 translate-x-3 translate-y-3 bg-[#040b1e]"
                      style={{ clipPath: 'polygon(24% 0, 100% 4%, 84% 100%, 0 96%)' }}
                    />
                    {/* Front slab: the blade — long diagonal cut, deep-navy gradient,
                        three finishes by row, frosted cut edge, corner pulse */}
                    <div
                      aria-hidden
                      className="absolute inset-0 transition-transform duration-700 ease-out group-hover:-rotate-1"
                      style={{
                        clipPath: 'polygon(0 6%, 78% 0, 100% 92%, 20% 100%)',
                        background: 'linear-gradient(150deg, #16295e 0%, #0B1F4D 55%, #040b1e 100%)',
                        filter: 'drop-shadow(0 0 1px rgba(255,255,255,0.3))',
                      }}
                    >
                      {finish === 1 && (
                        <div
                          aria-hidden
                          className="slab-sheen absolute inset-0"
                          style={{
                            background:
                              'conic-gradient(from 200deg at 70% 20%, transparent 0deg, rgba(255,255,255,0.14) 20deg, transparent 40deg)',
                          }}
                        />
                      )}
                      {finish === 2 && (
                        <div
                          aria-hidden
                          className="absolute inset-0 opacity-40"
                          style={{
                            backgroundImage:
                              'repeating-linear-gradient(115deg, rgba(255,255,255,0.06) 0 1px, transparent 1px 9px)',
                          }}
                        />
                      )}
                    </div>
                    <div
                      className="relative aspect-[4/5] overflow-hidden bg-transparent">
                      {point.image ? (
                        <AssetImage
                          src={point.image}
                          alt={`${point.heading} at Saif Sports`}
                          width={800}
                          height={1000}
                          widths={[400, 640, 800]}
                          sizes="(min-width: 768px) 50vw, 100vw"
                          baseWidth={640}
                          quality={75}
                          loading="lazy"
                          decoding="async"
                          className="absolute inset-0 h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.05]"
                        />
                      ) : (
                        <div
                          aria-hidden
                          className="absolute inset-0"
                          style={{ background: 'linear-gradient(150deg, #16295e 0%, #040b1e 100%)' }}
                        />
                      )}
                    </div>
                  </div>
                </Reveal>
                <Reveal delayMs={120} className={flip ? 'md:order-1' : ''}>
                  <AccentHeading size="text-4xl md:text-5xl" text={point.heading} accent={point.accent} />
                  <p className="mt-6 max-w-md text-[17px] font-normal leading-[1.8] text-white/75">
                    {point.body}
                  </p>
                </Reveal>
              </div>
            )
          })}
        </div>
        <Reveal>
          <div className="mt-16 text-center md:mt-20">
            <Link
              href="/dashboard"
              className="inline-block rounded-full bg-blue px-10 py-4 text-sm font-bold text-white shadow-[0_8px_40px_rgba(31,58,147,0.55)] transition-transform hover:scale-[1.03] active:scale-[0.98]"
            >
              {section.ctaLabel}
            </Link>
          </div>
        </Reveal>
      </div>
    </section>
  )
}
