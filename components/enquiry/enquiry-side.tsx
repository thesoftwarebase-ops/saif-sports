'use client'

/*
 * Enquiry side column: socials + venue in one stacked rail. One
 * self-contained component owns the left of the page:
 *
 *   1. SideSocials — labeled network pills (48px targets) sharing the
 *                    footer's glyphs, opening in new tabs.
 *   2. SideVenue   — stacked-signboard address card with a directions
 *                    pill deep-linking Google Maps (URL derived from the
 *                    mock address — never hardcoded).
 *
 * Every word, address, and URL arrives via props from `data/site.js`
 * (the same `ui.footer` rows the footer renders). Nothing is hardcoded.
 */

import { MapPin, Navigation } from 'lucide-react'
import { Reveal } from '@/components/ui/reveal'
import {
  SOCIAL_GLOW_PUBLIC,
  SOCIAL_HOVER_PUBLIC,
  SOCIAL_ICONS,
  type SocialId,
} from '@/components/ui/brand-glyphs'

export interface EnquirySocial {
  id: SocialId
  label: string
  href: string
}

interface EnquirySideProps {
  socialHeading: string
  socials: EnquirySocial[]
  contactHeading: string
  address: string
  directionsLabel: string
}

/**
 * Google Maps search URL derived from the venue address. The address
 * lives in the mock; only the maps endpoint shape lives here.
 */
function mapsUrl(address: string) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`
}

function SideHeading({ children }: { children: string }) {
  return (
    <h2 className="flex items-center gap-2.5 text-xs font-extrabold uppercase tracking-[0.24em] text-white/45">
      <span
        aria-hidden
        className="h-4 w-1 rounded-full bg-blue-400 shadow-[0_0_12px_rgba(37,99,235,0.9)]"
      />
      {children}
    </h2>
  )
}

/* ------------------------------------------------------------------ */
/* SideSocials — labeled network pills                                 */
/* ------------------------------------------------------------------ */

function SideSocials({ heading, socials }: { heading: string; socials: EnquirySocial[] }) {
  return (
    <div>
      <SideHeading>{heading}</SideHeading>
      <ul className="mt-4 space-y-2.5">
        {socials.map(({ id, label, href }) => {
          const Icon = SOCIAL_ICONS[id]
          return (
            <li key={id}>
              <a
                href={href}
                target="_blank"
                rel="me noopener noreferrer"
                aria-label={`${label} (opens in a new tab)`}
                className={`group/social flex min-h-[52px] items-center gap-3 rounded-2xl bg-white/[0.04] py-2 pl-2.5 pr-4 text-[15px] font-bold text-white/80 ring-1 ring-white/10 backdrop-blur transition-all duration-300 hover:-translate-y-0.5 hover:bg-white/[0.08] hover:text-white hover:ring-blue-400/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 active:translate-y-0 active:scale-[0.99] ${SOCIAL_GLOW_PUBLIC[id]}`}
              >
                <span
                  aria-hidden
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/10 transition-colors duration-300 group-hover/social:bg-white/15"
                >
                  <Icon
                    className={`h-5 w-5 transition-colors duration-300 ${SOCIAL_HOVER_PUBLIC[id]}`}
                  />
                </span>
                {label}
                <span
                  aria-hidden
                  className="ml-auto text-lg font-extrabold text-white/20 transition-all duration-300 group-hover/social:translate-x-0.5 group-hover/social:text-blue-400"
                >
                  →
                </span>
              </a>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* SideVenue — address signboard + directions                           */
/* ------------------------------------------------------------------ */

function SideVenue({
  heading,
  address,
  directionsLabel,
}: {
  heading: string
  address: string
  directionsLabel: string
}) {
  const [street, ...locality] = address.split(',').map((part) => part.trim())
  return (
    <div>
      <SideHeading>{heading}</SideHeading>
      <div className="relative mt-4 overflow-hidden rounded-3xl bg-white/[0.04] p-5 ring-1 ring-white/10">
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-8 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-blue-400 to-transparent"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-[radial-gradient(closest-side,rgba(37,99,235,0.22),transparent)] blur-xl"
        />
        <address className="relative flex items-start gap-3 text-sm font-semibold leading-relaxed not-italic">
          <MapPin aria-hidden className="mt-0.5 h-5 w-5 shrink-0 text-blue-400" />
          <span>
            <span className="block text-[15px] font-extrabold tracking-tight text-white">
              {street}
            </span>
            {locality.length > 0 && (
              <span className="mt-0.5 block text-white/55">{locality.join(', ')}</span>
            )}
          </span>
        </address>
        <a
          href={mapsUrl(address)}
          target="_blank"
          rel="noopener noreferrer"
          className="relative mt-4 inline-flex min-h-[48px] items-center gap-2 rounded-full bg-blue px-6 text-sm font-bold text-white shadow-[0_8px_28px_rgba(31,58,147,0.45)] transition-all duration-300 hover:scale-[1.03] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white active:scale-[0.97]"
        >
          <Navigation aria-hidden className="h-4 w-4" />
          {directionsLabel}
        </a>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* EnquirySide — rail orchestrator                                     */
/* ------------------------------------------------------------------ */

export function EnquirySide({
  socialHeading,
  socials,
  contactHeading,
  address,
  directionsLabel,
}: EnquirySideProps) {
  return (
    <div className="space-y-8">
      <Reveal>
        <SideSocials heading={socialHeading} socials={socials} />
      </Reveal>
      <Reveal delayMs={100}>
        <SideVenue heading={contactHeading} address={address} directionsLabel={directionsLabel} />
      </Reveal>
    </div>
  )
}
