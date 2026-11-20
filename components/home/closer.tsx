import { CloserCta, type CloserCopy } from '@/components/closer-cta'

export interface CloserSection {
  heading: string
  body: string
  ctaLabel: string
}

/** Home closer: delegates to the shared public-pages CTA. */
export function Closer({ section }: { section: CloserSection }) {
  const copy: CloserCopy = {
    heading: section.heading,
    body: section.body,
    ctaLabel: section.ctaLabel,
  }
  return <CloserCta copy={copy} href="/dashboard" />
}
