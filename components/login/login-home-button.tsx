import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'

/**
 * Shared "Back to home" control for all three login doors. The label is
 * supplied by the page document, never hardcoded here.
 */
export function LoginHomeButton({ label }: { label: string }) {
  return (
    <Link
      href="/"
      className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-white/[0.04] px-4 text-[13px] font-extrabold text-white/65 ring-1 ring-white/10 transition-all hover:bg-white/[0.08] hover:text-white active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
    >
      <ArrowLeft aria-hidden className="h-4 w-4 shrink-0" />
      {label}
    </Link>
  )
}
