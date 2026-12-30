'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ArrowUpRight, MapPin, Navigation } from 'lucide-react'
import { Reveal } from '@/components/ui/reveal'
import {
  SOCIAL_GLOW_PUBLIC,
  SOCIAL_HOVER_PUBLIC,
  SOCIAL_ICONS,
  type SocialId,
} from '@/components/ui/brand-glyphs'
import { AssetImage } from '@/components/ui/asset-image'
import type { NavLink } from './navbar'

/*
 * Saif Sports footer — single self-contained closing system. One file owns
 * the entire bottom-of-page experience on every route:
 *
 *   1. FooterBrand    — enlarged raw logo mark plus venue-area pin line.
 *   2. FooterExplore  — page links with numerals, active-route highlight,
 *                       and sliding-arrow hover choreography.
 *   3. FooterFindUs   — venue address set as a stacked signboard card
 *                       with a directions pill that deep-links Google
 *                       Maps (URL derived from the mock address).
 *   4. FooterSocials  — labeled network pills (48px targets) with the
 *                       shared platform glyphs, opening in new tabs.
 *   5. FooterChrome   — signature red stroke + ambient stage washes.
 *   6. FooterDivider  — mobile-only hairlines between stacked cells.
 *   7. FooterWatermark — giant aria-hidden brand-name outline anchoring
 *                        the bottom edge.
 *   8. FooterBottom   — copyright year, brand name, rights line.
 *   9. Footer         — dark glass orchestrator with staggered reveals.
 *
 * Every word, address, and URL arrives via props from `data/site.js`
 * (mock today, CMS rows tomorrow). Nothing is hardcoded. All touch
 * targets are >= 44px.
 */

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export interface FooterSocial {
  id: SocialId
  label: string
  href: string
}

interface FooterProps {
  /** Brand name from settings (venueName) — logo alt, watermark, copyright. */
  brandName: string
  /** Logo URL from settings. */
  brandLogo: string
  /** Brand area from settings (venueArea) — brand-cell pin line. */
  area: string
  /** Destination links from ui.navigation — Explore cell. */
  links: NavLink[]
  /** Section headings from ui.footer — Explore / Find us / social row. */
  linksHeading: string
  contactHeading: string
  socialHeading: string
  /** Directions pill label from ui.footer. */
  directionsLabel: string
  /** Rights line from ui.footer — bottom-bar legal microcopy. */
  rightsLabel: string
  /** Full venue address from ui.footer — display + maps deep-link. */
  address: string
  /** Network rows from ui.footer — id, label, canonical href. */
  socials: FooterSocial[]
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

/**
 * Google Maps search URL derived from the venue address. The address
 * lives in the mock; only the maps endpoint shape lives here.
 */
function mapsUrl(address: string) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`
}

/* ------------------------------------------------------------------ */
/* Section heading — red tick + tight label                            */
/* ------------------------------------------------------------------ */

function FooterHeading({ children }: { children: string }) {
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
/* FooterBrand — enlarged mark + venue area                            */
/*                                                                     */
/* The raw lockup at display size (no chip, no crop) with the venue    */
/* area pinned beneath. No motto here — it already lives inside the    */
/* mark itself, so repeating it would be noise.                        */
/* ------------------------------------------------------------------ */

function FooterBrand({
  brandName,
  brandLogo,
  area,
}: {
  brandName: string
  brandLogo: string
  area: string
}) {
  return (
    <div className="min-w-0">
      <Link
        href="/"
        aria-label={`${brandName} home`}
        className="group inline-block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
      >
        {/* The circular clip lives on the wrapper: clipping the padded
            <img> itself shaves the right edge of the "Be Healthy" line. */}
        <span className="inline-flex h-36 w-36 items-center justify-center overflow-hidden rounded-full bg-white p-4 ring-2 ring-blue-400/80 shadow-[0_0_28px_rgba(37,99,235,0.4)] transition-transform duration-300 group-hover:scale-[1.03] group-active:scale-95 md:h-40 md:w-40 md:p-5">
          <AssetImage
            src={brandLogo}
            alt={`${brandName} logo`}
            width={192}
            height={192}
            baseWidth={320}
            quality={85}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-contain"
          />
        </span>
      </Link>
      <p className="mt-4 flex items-center gap-1.5 text-[13px] font-bold tracking-wide text-white/45">
        <MapPin aria-hidden className="h-3.5 w-3.5 text-blue-400" />
        {area}
      </p>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* FooterSocials — labeled network pills                               */
/*                                                                     */
/* Icon + platform name (both from the mock row) so every supporter,   */
/* however unfamiliar with glyphs, recognises the destination.         */
/* New-tab links carry rel="me" as an identity hint plus the usual     */
/* opener hardening.                                                   */
/* ------------------------------------------------------------------ */

function FooterSocials({
  heading,
  socials,
}: {
  heading: string
  socials: FooterSocial[]
}) {
  return (
    <div className="mt-7">
      <h2 className="text-[11px] font-extrabold uppercase tracking-[0.24em] text-white/40">
        {heading}
      </h2>
      <ul className="mt-3 flex flex-wrap items-center gap-2.5">
        {socials.map((social) => (
          <SocialPill key={social.id} social={social} />
        ))}
      </ul>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* SocialPill — one labeled network destination                        */
/*                                                                     */
/* Glyph medallion + platform name in a 48px pill: recognisable at a   */
/* glance, lift-and-glow on hover in a whisper of the network's own    */
/* colour, pressed-in active state for touch feedback.                 */
/* ------------------------------------------------------------------ */

function SocialPill({ social }: { social: FooterSocial }) {
  const { id, label, href } = social
  const Icon = SOCIAL_ICONS[id]
  return (
    <li>
      <a
        href={href}
        target="_blank"
        rel="me noopener noreferrer"
        aria-label={`${label} (opens in a new tab)`}
        className={`group/social flex min-h-[48px] items-center gap-2.5 rounded-full bg-white/5 py-2 pl-2.5 pr-5 text-sm font-bold text-white/80 ring-1 ring-white/15 backdrop-blur transition-all duration-300 hover:-translate-y-0.5 hover:bg-white/10 hover:text-white hover:ring-blue-400/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 active:translate-y-0 active:scale-[0.98] ${SOCIAL_GLOW_PUBLIC[id]}`}
      >
        <span
          aria-hidden
          className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 ring-1 ring-white/10 transition-colors duration-300 group-hover/social:bg-white/15"
        >
          <Icon
            className={`h-[18px] w-[18px] transition-colors duration-300 ${SOCIAL_HOVER_PUBLIC[id]}`}
          />
        </span>
        {label}
      </a>
    </li>
  )
}

/* ------------------------------------------------------------------ */
/* FooterExplore — page links with numerals + sliding arrows           */
/*                                                                     */
/* Client-rendered so the current route reads active (aria-current,    */
/* solid red bar, bright text) — the drawer's numbering language,      */
/* echoed at the bottom of the page.                                   */
/* ------------------------------------------------------------------ */

function FooterExplore({ heading, links }: { heading: string; links: NavLink[] }) {
  const activeHref = usePathname()
  return (
    <nav aria-label={heading} className="min-w-0">
      <FooterHeading>{heading}</FooterHeading>
      <ul className="mt-4 space-y-1">
        {links.map(({ href, label }, index) => (
          <ExploreLink
            key={href}
            href={href}
            label={label}
            index={index}
            active={href === activeHref}
          />
        ))}
      </ul>
    </nav>
  )
}

/* ------------------------------------------------------------------ */
/* ExploreLink — one destination row                                   */
/*                                                                     */
/* Numeral, red tick, label, corner arrow: four elements that wake in  */
/* sequence on hover (tick ignites, arrow slides in). The active route */
/* rests lit — solid bar, bright text, arrow docked.                   */
/* ------------------------------------------------------------------ */

function ExploreLink({
  href,
  label,
  index,
  active,
}: {
  href: string
  label: string
  index: number
  active: boolean
}) {
  return (
    <li>
      <Link
        href={href}
        aria-current={active ? 'page' : undefined}
        className={`group/explore flex min-h-[44px] items-center justify-between gap-3 rounded-xl px-3 text-[15px] font-bold transition-all duration-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 active:scale-[0.98] ${
          active
            ? 'bg-white/10 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.1)]'
            : 'text-white/65 hover:bg-white/5 hover:text-white'
        }`}
      >
        <span className="flex items-center gap-2.5">
          <span
            aria-hidden
            className="w-6 shrink-0 text-[11px] font-extrabold tabular-nums tracking-widest text-white/25"
          >
            {String(index + 1).padStart(2, '0')}
          </span>
          <span
            aria-hidden
            className={`h-4 w-[3px] rounded-full transition-all duration-300 ${
              active
                ? 'bg-blue-400 shadow-[0_0_10px_rgba(37,99,235,0.9)]'
                : 'bg-white/10 group-hover/explore:bg-blue-400 group-hover/explore:shadow-[0_0_10px_rgba(37,99,235,0.9)]'
            }`}
          />
          {label}
        </span>
        <ArrowUpRight
          aria-hidden
          className={`h-4 w-4 shrink-0 transition-all duration-300 ${
            active
              ? 'translate-x-0 translate-y-0 text-blue-400 opacity-100'
              : '-translate-x-1 translate-y-1 text-white/20 opacity-0 group-hover/explore:translate-x-0 group-hover/explore:translate-y-0 group-hover/explore:text-blue-400 group-hover/explore:opacity-100'
          }`}
        />
      </Link>
    </li>
  )
}

/* ------------------------------------------------------------------ */
/* FooterFindUs — address card + directions pill                       */
/*                                                                     */
/* The mock address is a single comma-separated line; it is set here   */
/* as a stacked block — street line in bright white, the remaining     */
/* locality lines muted — so the card scans top-down like a signboard. */
/* ------------------------------------------------------------------ */

function FooterFindUs({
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
    <div className="min-w-0">
      <FooterHeading>{heading}</FooterHeading>
      <div className="relative mt-4 overflow-hidden rounded-3xl bg-white/[0.04] p-5 ring-1 ring-white/10 transition-colors duration-300 focus-within:ring-blue-400/30 hover:ring-blue-400/25">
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
          className="group/directions relative mt-4 inline-flex min-h-[48px] items-center gap-2 rounded-full bg-blue px-6 text-sm font-bold text-white shadow-[0_8px_28px_rgba(31,58,147,0.45)] transition-all duration-300 hover:scale-[1.03] hover:shadow-[0_8px_36px_rgba(37,99,235,0.55)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white active:scale-[0.97]"
        >
          <Navigation aria-hidden className="h-4 w-4" />
          {directionsLabel}
          <span
            aria-hidden
            className="absolute inset-0 rounded-full bg-white/0 transition-colors duration-300 group-hover/directions:bg-white/10"
          />
        </a>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* FooterChrome — signature stroke + ambient stage                     */
/*                                                                     */
/* Extracted so the orchestrator reads as composition, not markup:     */
/* a 3px brand-gradient stroke up top, then two soft radial washes      */
/* (court blue upper-left, brand red upper-right) over the base.       */
/* ------------------------------------------------------------------ */

function FooterChrome() {
  return (
    <>
      <span
        aria-hidden
        className="block h-[3px] w-full bg-gradient-to-r from-blue via-[#7aa2ff] to-blue-400"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(55%_40%_at_15%_0%,rgba(31,58,147,0.35),transparent_70%),radial-gradient(40%_35%_at_90%_20%,rgba(37,99,235,0.12),transparent_70%)]"
      />
    </>
  )
}

/* ------------------------------------------------------------------ */
/* FooterDivider — mobile-only hairline between stacked cells          */
/*                                                                     */
/* The desktop grid breathes on its own; on phones the three cells     */
/* stack, and a faint gradient hairline keeps them distinct.           */
/* ------------------------------------------------------------------ */

function FooterDivider() {
  return (
    <span
      aria-hidden
      className="block h-px w-full bg-gradient-to-r from-transparent via-white/15 to-transparent md:hidden"
    />
  )
}

/* ------------------------------------------------------------------ */
/* FooterWatermark — giant brand-name outline                          */
/*                                                                     */
/* The brand name set at display size, near-invisible, fading into     */
/* the base at the bottom edge — weight without noise.                 */
/* ------------------------------------------------------------------ */

function FooterWatermark({ brandName }: { brandName: string }) {
  return (
    <div aria-hidden className="pointer-events-none relative select-none overflow-hidden">
      <p className="whitespace-nowrap text-center text-[19vw] font-extrabold uppercase leading-[0.85] tracking-tighter text-white/[0.04] md:text-[10rem]">
        {brandName}
      </p>
      <span className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-chrome to-transparent" />
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* FooterBottom — copyright + tagline                                  */
/* ------------------------------------------------------------------ */

function FooterBottom({ brandName, rights }: { brandName: string; rights: string }) {
  const year = new Date().getFullYear()
  return (
    <div className="border-t border-white/10">
      <div className="mx-auto max-w-5xl px-4 py-6 text-center">
        <p className="text-[13px] font-semibold text-white/45">
          © {year} {brandName} · {rights}
        </p>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Footer — orchestrator                                               */
/* ------------------------------------------------------------------ */

export function Footer({
  brandName,
  brandLogo,
  area,
  links,
  linksHeading,
  contactHeading,
  socialHeading,
  directionsLabel,
  rightsLabel,
  address,
  socials,
}: FooterProps) {
  // App screens hide the public footer — client-side, same rule as the
  // navbar, so client navigations swap chrome instantly.
  const pathname = usePathname()
  const inApp =
    pathname === '/dashboard' ||
    pathname.startsWith('/dashboard/') ||
    pathname === '/pending' ||
    pathname.startsWith('/orders/') ||
    pathname === '/profile'
  const inStaff =
    pathname === '/super-admin' ||
    pathname.startsWith('/super-admin/') ||
    pathname === '/admin' ||
    pathname.startsWith('/admin/')
  // The player doors (login, register) are clean form screens - no public footer under them.
  const inDoor = pathname === '/login' || pathname === '/register'
  if (inApp || inStaff || inDoor) return null
  return (
    <footer
      id="contact"
      className="safe-bottom relative overflow-hidden bg-chrome text-white print:hidden"
    >
      <FooterChrome />

      <div className="relative mx-auto max-w-5xl px-4 pb-10 pt-12 md:pt-16">
        <div className="grid gap-10 md:grid-cols-12 md:gap-8">
          {/* Brand + socials */}
          <Reveal className="md:col-span-5">
            <FooterBrand brandName={brandName} brandLogo={brandLogo} area={area} />
            <FooterSocials heading={socialHeading} socials={socials} />
          </Reveal>

          <FooterDivider />

          {/* Page links */}
          <Reveal delayMs={100} className="md:col-span-3">
            <FooterExplore heading={linksHeading} links={links} />
          </Reveal>

          <FooterDivider />

          {/* Venue */}
          <Reveal delayMs={200} className="md:col-span-4">
            <FooterFindUs
              heading={contactHeading}
              address={address}
              directionsLabel={directionsLabel}
            />
          </Reveal>
        </div>
      </div>

      <Reveal>
        <FooterWatermark brandName={brandName} />
      </Reveal>

      <div className="relative">
        <FooterBottom brandName={brandName} rights={rightsLabel} />
      </div>
    </footer>
  )
}
