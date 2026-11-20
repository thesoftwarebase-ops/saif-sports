interface SectionEyebrowProps {
  children: string
}

/**
 * Theme signature: red gradient stroke + dot + tracked eyebrow.
 * Used identically on every section, every page. (App theme.)
 */
export function SectionEyebrow({ children }: SectionEyebrowProps) {
  return (
    <p className="flex items-center gap-3 text-xs font-bold uppercase tracking-[0.24em] text-red-300">
      <span aria-hidden className="inline-block h-[2px] w-10 bg-gradient-to-r from-red to-red/10" />
      <span aria-hidden className="inline-block h-1.5 w-1.5 rounded-full bg-red" />
      {children}
    </p>
  )
}
