import type { ComponentType } from 'react'

/*
 * Platform glyphs — hand-drawn in lucide's stroke language.
 *
 * The installed lucide-react version ships no brand icons, so the three
 * network marks live here and are shared by the footer and the enquiry
 * side column: 24px grid, currentColor stroke, round caps. Iconography
 * only — labels always come from the mock.
 */

export type SocialId = 'instagram' | 'youtube' | 'facebook'

export function InstagramGlyph({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  )
}

export function YoutubeGlyph({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d="M22.54 6.42a2.78 2.78 0 0 0-1.94-2C18.88 4 12 4 12 4s-6.88 0-8.6.46a2.78 2.78 0 0 0-1.94 2A29 29 0 0 0 1 11.75a29 29 0 0 0 .46 5.33A2.78 2.78 0 0 0 3.4 19c1.72.46 8.6.46 8.6.46s6.88 0 8.6-.46a2.78 2.78 0 0 0 1.94-1.92 29 29 0 0 0 .46-5.33 29 29 0 0 0-.46-5.33z" />
      <polygon points="9.75 15.02 15.5 11.75 9.75 8.48 9.75 15.02" />
    </svg>
  )
}

export function FacebookGlyph({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
    </svg>
  )
}

export const SOCIAL_ICONS: Record<SocialId, ComponentType<{ className?: string }>> = {
  instagram: InstagramGlyph,
  youtube: YoutubeGlyph,
  facebook: FacebookGlyph,
}

/**
 * Hover accent per network — a whisper of brand colour on an
 * otherwise monochrome row.
 */
export const SOCIAL_HOVER: Record<SocialId, string> = {
  instagram: 'group-hover/social:text-[#f472b6]',
  youtube: 'group-hover/social:text-[#ff5a5a]',
  facebook: 'group-hover/social:text-[#7aa2ff]',
}

export const SOCIAL_GLOW: Record<SocialId, string> = {
  instagram: 'group-hover/social:shadow-[0_0_28px_rgba(244,114,182,0.35)]',
  youtube: 'group-hover/social:shadow-[0_0_28px_rgba(255,90,90,0.4)]',
  facebook: 'group-hover/social:shadow-[0_0_28px_rgba(122,162,255,0.4)]',
}

/**
 * Public-pages variants: strict white + blue, no per-network red/pink
 * accents. Dashboards/consoles keep the maps above untouched.
 */
export const SOCIAL_HOVER_PUBLIC: Record<SocialId, string> = {
  instagram: 'group-hover/social:text-blue-400',
  youtube: 'group-hover/social:text-blue-400',
  facebook: 'group-hover/social:text-blue-400',
}

export const SOCIAL_GLOW_PUBLIC: Record<SocialId, string> = {
  instagram: 'group-hover/social:shadow-[0_0_28px_rgba(37,99,235,0.35)]',
  youtube: 'group-hover/social:shadow-[0_0_28px_rgba(37,99,235,0.35)]',
  facebook: 'group-hover/social:shadow-[0_0_28px_rgba(37,99,235,0.35)]',
}
