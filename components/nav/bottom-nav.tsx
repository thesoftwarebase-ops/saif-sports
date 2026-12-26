'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { CalendarDays, Clock3, UserRound } from 'lucide-react'

const ICONS = {
  book: CalendarDays,
  pending: Clock3,
  profile: UserRound,
} as const

export interface NavTab {
  href: string
  label: string
  icon: keyof typeof ICONS
}

export function BottomNav({ tabs, label }: { tabs: NavTab[]; label: string }) {
  const pathname = usePathname()
  const router = useRouter()

  // Functionality options are visible only inside the player dashboard.
  // Public pages (logged-out gateway) show no navigation chrome.
  const inDashboard =
    pathname === '/dashboard' ||
    pathname.startsWith('/dashboard/') ||
    pathname === '/pending' ||
    pathname.startsWith('/orders/') ||
    pathname === '/profile'
  if (!inDashboard) return null

  return (
    <nav
      aria-label={label}
      className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-chrome/95 backdrop-blur-xl md:hidden"
    >
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-8 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-red/70 to-transparent"
      />
      <div className="mx-auto grid max-w-md grid-cols-3">
        {tabs.map(({ href, label, icon }) => {
          const Icon = ICONS[icon]
          const active =
            pathname === href ||
            pathname.startsWith(`${href}/`) ||
            (href === '/pending' && pathname.startsWith('/orders/'))
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? 'page' : undefined}
              data-route-refresh={active ? '' : undefined}
              onClick={(e) => {
                if (!active) return
                e.preventDefault()
                window.scrollTo({ top: 0 })
                router.refresh()
              }}
              className={`relative flex min-h-[60px] flex-col items-center justify-center gap-1 text-[11px] font-extrabold tracking-wide transition-colors ${
                active ? 'text-white' : 'text-white/45 hover:text-white/80'
              }`}
            >
              <span
                aria-hidden
                className={`absolute inset-x-10 top-0 h-[2.5px] rounded-full transition-all ${
                  active
                    ? 'bg-gradient-to-r from-transparent via-red to-transparent shadow-[0_0_12px_rgba(220,38,38,0.9)]'
                    : 'bg-transparent'
                }`}
              />
              <Icon
                aria-hidden
                className={`h-[22px] w-[22px] transition-all ${
                  active ? 'text-red drop-shadow-[0_0_10px_rgba(220,38,38,0.8)]' : ''
                }`}
              />
              {label}
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
