'use client'

/*
 * About FAQ: five answers, one open at a time. One self-contained component:
 *
 *   1. FaqRow — question button (44px+, numeral, red tick, rotating plus)
 *               over a grid-rows animated answer panel.
 *   2. AboutFaq — centred column, staggered reveal, first item open.
 *
 * Motion is grid-template-rows + opacity only — no height measuring, no
 * layout thrash. `aria-expanded` + `aria-controls` wire each row.
 *
 * Every word arrives via props from `data/site.js` — nothing hardcoded.
 */

import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Reveal } from '@/components/ui/reveal'
import { SectionEyebrow } from '@/components/ui/section-eyebrow'
import { AccentHeading } from '@/components/ui/accent-heading'

export interface AboutFaqItem {
  id: string
  q: string
  a: string
}

export interface AboutFaqSection {
  eyebrow: string
  heading: string
  accent: string
  items: AboutFaqItem[]
}

/* ------------------------------------------------------------------ */
/* FaqRow — one question + collapsing answer                           */
/* ------------------------------------------------------------------ */

function FaqRow({
  item,
  index,
  open,
  onToggle,
}: {
  item: AboutFaqItem
  index: number
  open: boolean
  onToggle: () => void
}) {
  return (
    <div
      className={`overflow-hidden rounded-2xl ring-1 transition-all duration-300 ${
        open ? 'bg-blue-400/[0.08] ring-blue-400/30' : 'bg-panel ring-white/8 hover:ring-blue-400/25'
      }`}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        suppressHydrationWarning
        aria-controls={`faq-panel-${item.id}`}
        className="flex min-h-[60px] w-full items-center gap-3 px-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-blue-400 md:px-5"
      >
        <span
          aria-hidden
          className="w-7 shrink-0 text-xs font-extrabold tabular-nums tracking-widest text-white/25"
        >
          {String(index + 1).padStart(2, '0')}
        </span>
        <span
          aria-hidden
          className={`h-5 w-1 shrink-0 rounded-full transition-all duration-300 ${
            open ? 'bg-blue-400 shadow-[0_0_12px_rgba(37,99,235,0.9)]' : 'bg-white/15'
          }`}
        />
        <span className="flex-1 text-[15px] font-extrabold tracking-tight text-white md:text-base">
          {item.q}
        </span>
        <span
          aria-hidden
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-all duration-300 ${
            open ? 'rotate-45 bg-blue text-white shadow-[0_0_20px_rgba(31,58,147,0.45)]' : 'bg-white/5 text-white/60 ring-1 ring-white/15'
          }`}
        >
          <Plus className="h-4 w-4" />
        </span>
      </button>
      <div
        id={`faq-panel-${item.id}`}
        className={`grid transition-all duration-300 ease-out ${
          open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
        }`}
      >
        <div className="overflow-hidden">
          <p className="px-4 pb-5 pl-[68px] pr-5 text-sm leading-relaxed text-white/65 md:pl-[72px] md:text-[15px]">
            {item.a}
          </p>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* AboutFaq — section orchestrator                                     */
/* ------------------------------------------------------------------ */

export function AboutFaq({ section }: { section: AboutFaqSection }) {
  const [openId, setOpenId] = useState<string | null>(section.items[0]?.id ?? null)

  return (
    <section className="relative overflow-hidden bg-canvas py-16 text-white md:py-24">
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_35%_at_50%_0%,rgba(31,58,147,0.35),transparent_70%)]"
      />
      <div className="relative mx-auto max-w-3xl px-4">
        <Reveal>
          <div className="text-center">
            <span className="inline-flex">
              <SectionEyebrow>{section.eyebrow}</SectionEyebrow>
            </span>
          </div>
        </Reveal>
        <Reveal delayMs={80}>
          <div className="mt-3 text-center">
            <AccentHeading
              text={section.heading}
              accent={section.accent}
              dark
              size="text-3xl md:text-4xl"
            />
          </div>
        </Reveal>
        <div className="mt-8 space-y-2.5">
          {section.items.map((item, i) => (
            <Reveal key={item.id} delayMs={i * 70}>
              <FaqRow
                item={item}
                index={i}
                open={openId === item.id}
                onToggle={() => setOpenId((cur) => (cur === item.id ? null : item.id))}
              />
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  )
}
