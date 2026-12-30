interface SectionEyebrowProps {
  children: string
}

/**
 * Theme signature: blue gradient stroke + dot + tracked eyebrow.
 * Used identically on every section, every page. (Public theme.)
 */
export function SectionEyebrow({ children }: SectionEyebrowProps) {
  return (
    <p className="flex items-center gap-3 text-xs font-bold uppercase tracking-[0.24em] text-blue-400">
      <span aria-hidden className="inline-block h-[2px] w-10 bg-gradient-to-r from-blue-400 to-blue-400/10" />
      <span aria-hidden className="inline-block h-1.5 w-1.5 rounded-full bg-blue-400" />
      {children}
    </p>
  )
}
