'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { CalendarDays, ChevronRight, Clock3, LogOut, UserRound } from 'lucide-react'
import { toast } from '@/components/ui/toaster'
import { authedFetch } from '@/components/lib/authed-fetch'
import { getMe } from '@/components/lib/me'
import type { NavTab } from './bottom-nav'
import { ThemeToggle } from '@/components/theme/theme-toggle'

const ICONS = {
  book: CalendarDays,
  pending: Clock3,
  profile: UserRound,
} as const

/*
 * Dashboard sidebar: the desktop menu for player app screens.
 * Mobile keeps the bottom tab bar; this renders md+ only, on app routes
 * only (the layout mounts it behind the middleware flag). Tabs and brand
 * come from the mock — nothing hardcoded.
 */

export function DashboardSidebar({ tabs, logoutLabel, logoutToastTitle, logoutToastBody }: { tabs: NavTab[]; logoutLabel: string; logoutToastTitle: string; logoutToastBody: string }) {
  const pathname = usePathname()
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  const [me, setMe] = useState<{ username: string; tagline: string; avatarPath: string | null; avatarBg: string | null } | null>(null)
  const inApp =
    pathname === '/dashboard' ||
    pathname.startsWith('/dashboard/') ||
    pathname === '/pending' ||
    pathname.startsWith('/orders/') ||
    pathname === '/profile'

  // Identity comes from the session probe. App routes are gated, so a
  // missing identity here only ever means "still loading" — never logged out.
  // Probe only while an app route is active: the login page mounts this
  // same persistent layout, and a mount-only fetch would keep the signed-out
  // identity after a client-side login until the next full reload.
  // Cache paints inside the effect (never in the initializer) so the first
  // client render matches the server skeleton — no hydration mismatch.
  useEffect(() => {
    if (!inApp) return
    let live = true
    const readCache = () => {
      try {
        const raw = window.sessionStorage.getItem('saif-me')
        if (raw) {
          const parsed = JSON.parse(raw)
          if (typeof parsed?.username === 'string') {
            return {
              username: parsed.username,
              tagline: typeof parsed.tagline === 'string' ? parsed.tagline : '',
              avatarPath: parsed.avatarPath ?? null,
              avatarBg: parsed.avatarBg ?? null,
            }
          }
        }
      } catch {
        // Corrupt cache reads as loading; the fetch below recovers.
      }
      return null
    }
    // Cache paints post-hydration so server + first client render match.
    const cached = readCache()
    if (cached) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setMe(cached)
    }
    // Same-tab profile saves repaint chrome instantly, no reload.
    const onChanged = () => {
      if (!live) return
      const next = readCache()
      if (next) setMe(next)
    }
    window.addEventListener('saif-me-changed', onChanged)
    // Force the probe when an app route becomes active: login just set new
    // cookies, and the 30s cache may still hold the signed-out state.
    getMe(true)
      .then((me) => {
        if (!live || !me) return
        const next = {
          username: me.username,
          tagline: me.tagline,
          avatarPath: me.avatarPath,
          avatarBg: me.bgSwatch,
        }
        setMe(next)
        try {
          window.sessionStorage.setItem('saif-me', JSON.stringify(next))
        } catch {
          // Private mode: fresh fetch every mount still works.
        }
      })
      .catch(() => {})
    return () => {
      live = false
      window.removeEventListener('saif-me-changed', onChanged)
    }
  }, [inApp])

  // Mounted by the layout on app routes only; self-hides everywhere else
  // so client navigations never leak the sidebar onto public pages.
  if (!inApp) return null

  // Tap-active-tab refresh: same-href taps revalidate + scroll to top
  // (the installed PWA has no browser pull-to-refresh).
  const onTabClick = (e: React.MouseEvent, active: boolean) => {
    if (!active) return
    e.preventDefault()
    window.scrollTo({ top: 0, behavior: 'smooth' })
    router.refresh()
    getMe(true)
      .then((me) => {
        if (!me) return
        const next = {
          username: me.username,
          tagline: me.tagline,
          avatarPath: me.avatarPath,
          avatarBg: me.bgSwatch,
        }
        setMe(next)
        try {
          window.sessionStorage.setItem('saif-me', JSON.stringify(next))
        } catch {
          // Private mode: fresh fetch every mount still works.
        }
      })
      .catch(() => {})
  }

  const onLogout = async () => {
    if (busy) return
    setBusy(true)
    try {
      await authedFetch('/api/logout', { method: 'POST', session: true })
    } catch {
      // Cookies clear server-side regardless — the browser signs out anyway.
    }
    try {
      window.sessionStorage.removeItem('saif-me')
    } catch {
      // Nothing cached — nothing to clear.
    }
    toast.show({ title: logoutToastTitle, body: logoutToastBody, tone: 'success' })
    router.push('/login')
  }

  return (
    <aside className="sticky top-0 hidden h-dvh w-72 shrink-0 flex-col overflow-hidden border-r border-white/10 bg-gradient-to-b from-sidebar-top via-chrome to-sidebar-bottom px-4 py-6 md:flex">
      <span
        aria-hidden
        className="pointer-events-none absolute -top-24 left-1/2 h-56 w-72 -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(220,38,38,0.16),transparent)] blur-2xl"
      />
      <span
        aria-hidden
        className="pointer-events-none absolute -bottom-28 left-1/2 h-56 w-72 -translate-x-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(31,58,147,0.22),transparent)] blur-2xl"
      />
      <Link
        href="/profile"
        // Form-filler extensions stamp junk attributes pre-hydration; silence it.
        suppressHydrationWarning
        className="group relative rounded-[20px] bg-gradient-to-br from-white/20 via-white/[0.06] to-red/40 p-px shadow-[0_16px_48px_rgba(0,0,0,0.5)] transition-all hover:shadow-[0_16px_56px_rgba(220,38,38,0.25)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99]"
      >
        <span className="relative flex items-center gap-4 overflow-hidden rounded-[19px] bg-panel/95 px-4 py-4 backdrop-blur">
          <span
            aria-hidden
            className="pointer-events-none absolute -left-12 top-1/2 h-36 w-36 -translate-y-1/2 rounded-full bg-[radial-gradient(closest-side,rgba(220,38,38,0.25),transparent)] blur-2xl"
          />
          {me ? (
            <>
              <span className="relative shrink-0">
                <span
                  aria-hidden
                  className="absolute -inset-1.5 rounded-full bg-[conic-gradient(from_180deg,rgba(220,38,38,0.75),rgba(31,58,147,0.75),rgba(245,158,11,0.5),rgba(220,38,38,0.75))] blur-[7px] opacity-80 transition-opacity group-hover:opacity-100"
                />
                {me.avatarPath ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={me.avatarPath}
                    alt=""
                    aria-hidden
                    width={160}
                    height={160}
                    style={me.avatarBg ? { backgroundColor: me.avatarBg } : undefined}
                    className="relative h-16 w-16 rounded-full object-cover shadow-[0_10px_32px_rgba(0,0,0,0.55)] ring-1 ring-white/30"
                  />
                ) : (
                  <span
                    aria-hidden
                    className="relative flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-red to-[#a31212] text-2xl font-extrabold text-white shadow-[0_10px_32px_rgba(220,38,38,0.5)] ring-1 ring-white/30"
                  >
                    {me.username.slice(0, 1).toUpperCase()}
                  </span>
                )}
                <span
                  aria-hidden
                  className="absolute -bottom-0.5 -right-0.5 h-4 w-4 rounded-full border-[3px] border-panel bg-[#22c55e] shadow-[0_0_12px_rgba(34,197,94,0.9)]"
                />
              </span>
              <span className="relative min-w-0 flex-1">
                <span className="block truncate text-[17px] font-extrabold tracking-tight text-white">
                  {me.username}
                </span>
                {me.tagline ? (
                  <span className="mt-0.5 block truncate text-xs font-medium text-white/50">{me.tagline}</span>
                ) : null}
              </span>
              <ChevronRight
                aria-hidden
                className="relative h-5 w-5 shrink-0 text-white/25 transition-all group-hover:translate-x-0.5 group-hover:text-white/70"
              />
            </>
          ) : (
            <>
              <span aria-hidden className="h-16 w-16 shrink-0 animate-pulse rounded-full bg-white/10 ring-1 ring-white/10" />
              <span className="min-w-0 flex-1">
                <span aria-hidden className="block h-4 w-28 animate-pulse rounded-full bg-white/10" />
                <span aria-hidden className="mt-2 block h-3 w-20 animate-pulse rounded-full bg-white/[0.07]" />
                <span aria-hidden className="mt-2 block h-3 w-16 animate-pulse rounded-full bg-white/[0.07]" />
              </span>
            </>
          )}
        </span>
      </Link>
      <span aria-hidden className="mx-2 mb-4 mt-5 block h-px bg-gradient-to-r from-transparent via-white/15 to-transparent" />
      <nav
        aria-label="Dashboard"
        className="relative -mr-1 flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto overscroll-contain pr-1"
      >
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
              onClick={(e) => onTabClick(e, active)}
              suppressHydrationWarning
              className={`group flex min-h-[54px] items-center gap-3 rounded-2xl px-3 text-[15px] font-bold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99] ${
                active
                  ? 'bg-gradient-to-r from-red to-[#a31212] text-white shadow-[0_10px_32px_rgba(220,38,38,0.5)]'
                  : 'text-white/60 ring-1 ring-transparent hover:bg-white/[0.06] hover:text-white hover:ring-white/10 hover:shadow-[0_8px_24px_rgba(0,0,0,0.35)]'
              }`}
            >
              <span
                aria-hidden
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${
                  active ? 'bg-white/20 shadow-inner' : 'bg-white/[0.06] ring-1 ring-white/10 group-hover:bg-white/[0.1]'
                }`}
              >
                <Icon aria-hidden className="h-[18px] w-[18px]" />
              </span>
              {label}
            </Link>
          )
        })}
      </nav>
      <span aria-hidden className="mx-2 mb-4 mt-4 block h-px bg-gradient-to-r from-transparent via-white/15 to-transparent" />
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onLogout}
          disabled={busy}
          suppressHydrationWarning
          className="relative flex min-h-[54px] min-w-0 flex-1 items-center gap-3 rounded-2xl px-3 text-[15px] font-bold text-white/60 ring-1 ring-transparent transition-all hover:bg-red-500/10 hover:text-red-200 hover:ring-red/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99] disabled:opacity-70"
        >
          <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/[0.06] ring-1 ring-white/10">
            <LogOut aria-hidden className="h-[18px] w-[18px]" />
          </span>
          {logoutLabel}
        </button>
        <ThemeToggle />
      </div>
      <span
        aria-hidden
        className="pointer-events-none absolute inset-x-8 bottom-0 h-px bg-gradient-to-r from-transparent via-red/60 to-transparent"
      />
    </aside>
  )
}
