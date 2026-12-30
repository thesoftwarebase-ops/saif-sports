import Link from 'next/link'
import { CalendarDays, MapPin, Trophy, Wallet } from 'lucide-react'
import { Reveal } from '@/components/ui/reveal'
import { AccentHeading } from '@/components/ui/accent-heading'
import { SectionEyebrow } from '@/components/ui/section-eyebrow'

const STEP_ICONS = {
  'step-1': Trophy,
  'step-2': CalendarDays,
  'step-3': Wallet,
} as const

export interface BookingStep {
  id: string
  heading: string
  body: string
}

export interface StepsMeta {
  eyebrow: string
  heading: string
  accent: string
  ctaLabel: string
}

export interface VisitCard {
  heading: string
  body: string
  enquiryCtaLabel: string
}

export function BookingSteps({
  meta,
  steps,
  visit,
  venueArea,
  bookCtaLabel,
}: {
  meta: StepsMeta
  steps: BookingStep[]
  visit: VisitCard
  venueArea: string
  bookCtaLabel: string
}) {
  return (
    <section className="relative overflow-hidden bg-canvas py-16 text-white md:py-24">
      <div aria-hidden className="steps-wash pointer-events-none absolute inset-0" />
      <div className="relative mx-auto max-w-5xl px-4">
        <Reveal>
          <SectionEyebrow>{meta.eyebrow}</SectionEyebrow>
          <div className="mt-3 flex flex-wrap items-end justify-between gap-4">
            <AccentHeading size="text-4xl md:text-5xl" text={meta.heading} accent={meta.accent} />
            <Link
              href="/dashboard"
              className="rounded-full bg-blue px-5 py-2.5 text-sm font-bold text-white transition-transform hover:scale-[1.02] active:scale-[0.98]"
            >
              {meta.ctaLabel}
            </Link>
          </div>
        </Reveal>
        <div className="relative mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-4 md:gap-5">
          <div
            aria-hidden
            className="pointer-events-none absolute left-0 right-0 top-10 hidden h-px bg-gradient-to-r from-transparent via-white/20 to-transparent lg:block"
          />
          {steps.map((step, i) => {
            const Icon = STEP_ICONS[step.id as keyof typeof STEP_ICONS] ?? Trophy
            return (
              <Reveal key={step.id} delayMs={i * 120}>
                <article
                  className="group relative h-full bg-panel p-6 ring-1 ring-blue/15 backdrop-blur transition-all duration-300 hover:-translate-y-1 hover:bg-card hover:ring-blue/35 hover:shadow-[0_16px_48px_rgba(31,58,147,0.25)] md:p-7"
                  style={{ clipPath: 'polygon(0 0, calc(100% - 1.75rem) 0, 100% 1.75rem, 100% 100%, 0 100%)' }}
                >
                  <div className="flex items-start justify-between">
                    <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue ring-1 ring-blue-400/40 shadow-[0_0_24px_rgba(31,58,147,0.6)]">
                      <Icon className="h-6 w-6 text-white" aria-hidden />
                    </span>
                    <span
                      aria-hidden
                      className="mt-1 h-2.5 w-2.5 rounded-full bg-blue-400 shadow-[0_0_16px_rgba(37,99,235,0.9)]"
                    />
                  </div>
                  <h3 className="mt-5 text-xl font-bold">{step.heading}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-white/65">{step.body}</p>
                </article>
              </Reveal>
            )
          })}
          {/* 4th card: Visit — the destination, since the last option is to play */}
          <Reveal delayMs={360}>
            <article
              className="visit-card relative flex h-full flex-col p-6 text-white ring-1 ring-blue/20 md:p-7"
              style={{
                clipPath: 'polygon(0 0, calc(100% - 1.75rem) 0, 100% 1.75rem, 100% 100%, 0 100%)',
              }}
            >
              <div className="flex items-start justify-between">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-400/15 ring-1 ring-blue-400/30">
                  <MapPin className="h-6 w-6 text-white" aria-hidden />
                </span>
                <span
                  aria-hidden
                  className="mt-1 h-2.5 w-2.5 rounded-full bg-blue-400 shadow-[0_0_16px_rgba(37,99,235,0.9)]"
                />
              </div>
              <h3 className="mt-5 text-xl font-bold">{visit.heading}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-white/70">{visit.body}</p>
              <p className="mt-3 text-xs font-bold uppercase tracking-wide text-white/60">
                {venueArea}
              </p>
              <div className="mt-5 flex flex-wrap gap-2.5 pt-1">
                <Link
                  href="/enquiry"
                  className="rounded-full border border-blue-400/50 px-4 py-2 text-xs font-bold text-blue-400 transition-colors hover:bg-blue-400/10"
                >
                  {visit.enquiryCtaLabel}
                </Link>
                <Link
                  href="/dashboard"
                  className="rounded-full bg-white px-4 py-2 text-xs font-bold text-navy shadow-[0_4px_20px_rgba(31,58,147,0.35)] transition-transform hover:scale-[1.03] active:scale-[0.98]"
                >
                  {bookCtaLabel}
                </Link>
              </div>
            </article>
          </Reveal>
        </div>
      </div>
    </section>
  )
}
