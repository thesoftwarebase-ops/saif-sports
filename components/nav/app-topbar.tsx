'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { RotateCw } from 'lucide-react'
import { toast } from '@/components/ui/toaster'
import { getMe } from '@/components/lib/me'
import { ThemeToggle } from '@/components/theme/theme-toggle'

/*
 * Mobile app top bar: small-screens only, app routes only. The installed
 * PWA has no browser pull-to-refresh, so this is the visible refresh —
 * mini identity on the left, explicit refresh button on the right.
 * Active bottom-tab taps refresh too; this is the discoverable one.
 * Every word arrives via props — nothing hardcoded.
 */

export interface AppTopBarCopy {
  refreshLabel: string
  doneTitle: string
  doneBody: string
  failedTitle: string
  failedBody: string
}

export function AppTopBar({ copy }: { copy: AppTopBarCopy }) {
  const pathname = usePathname()
  const router = useRouter()
  const [me, setMe] = useState<{ username: string; avatarPath: string | null; avatarBg: string | null } | null>(null)
  const [spinning, setSpinning] = useState(false)
  const inApp =
    pathname === '/dashboard' ||
    pathname.startsWith('/dashboard/') ||
    pathname === '/pending' ||
    pathname.startsWith('/orders/') ||
    pathname === '/profile'

  // Cache paints post-hydration so server + first client render match.
  // Probe only on app routes: the persistent root layout mounted this on
  // the login page, where a mount-only fetch would cache the signed-out
  // state and leave the mobile identity skeleton after login.
  useEffect(() => {
    if (!inApp) return
    let live = true
    const readCache = () => {
      try {
        const raw = window.sessionStorage.getItem('saif-me')
        if (raw) {
          const parsed = JSON.parse(raw)
          if (typeof parsed?.username === 'string') {
            return { username: parsed.username, avatarPath: parsed.avatarPath ?? null, avatarBg: parsed.avatarBg ?? null }
          }
        }
      } catch {
        // Corrupt cache reads as loading; the fetch below recovers.
      }
      return null
    }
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
        const next = { username: me.username, avatarPath: me.avatarPath, avatarBg: me.bgSwatch }
        setMe(next)
        try {
          const tagline = me.tagline
          window.sessionStorage.setItem('saif-me', JSON.stringify({ ...next, tagline }))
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

  if (!inApp) return null

  const onRefresh = () => {
    if (spinning) return
    setSpinning(true)
    window.scrollTo({ top: 0 })
    router.refresh()
    getMe(true)
      .then((me) => {
        if (!me) throw new Error('refresh-failed')
        const next = { username: me.username, avatarPath: me.avatarPath, avatarBg: me.bgSwatch }
        setMe(next)
        try {
          window.sessionStorage.setItem('saif-me', JSON.stringify({ ...next, tagline: me.tagline }))
        } catch {
          // Private mode: nothing to cache.
        }
        toast.show({ title: copy.doneTitle, body: copy.doneBody, tone: 'success' })
      })
      .catch(() => {
        toast.show({ title: copy.failedTitle, body: copy.failedBody, tone: 'error' })
      })
      .finally(() => {
        window.setTimeout(() => setSpinning(false), 600)
      })
  }

  return (
    <div className="sticky top-0 z-40 border-b border-white/10 bg-chrome/95 px-4 py-3 backdrop-blur-xl md:hidden">
      <div className="flex items-center gap-3">
        <Link
          href="/profile"
          aria-label="Profile"
          className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-1 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-[0.99]"
        >
          {me?.avatarPath ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={me.avatarPath}
              alt=""
              aria-hidden
              width={88}
              height={88}
              style={me.avatarBg ? { backgroundColor: me.avatarBg } : undefined}
              className="h-11 w-11 shrink-0 rounded-full object-cover ring-1 ring-white/25"
            />
          ) : me ? (
            <span
              aria-hidden
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-red to-[#a31212] text-base font-extrabold text-white ring-1 ring-white/25"
            >
              {me.username.slice(0, 1).toUpperCase()}
            </span>
          ) : (
            <span aria-hidden className="h-11 w-11 shrink-0 animate-pulse rounded-full bg-white/10 ring-1 ring-white/10" />
          )}
          <span className="min-w-0 flex-1 truncate text-[17px] font-extrabold tracking-tight text-white">
            {me?.username ?? <span aria-hidden className="block h-[18px] w-28 animate-pulse rounded-full bg-white/10" />}
          </span>
        </Link>
        <ThemeToggle />
        <button
          type="button"
          onClick={onRefresh}
          aria-label={copy.refreshLabel}
          title={copy.refreshLabel}
          suppressHydrationWarning
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-white/70 ring-1 ring-white/10 transition-all hover:bg-white/[0.1] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-95"
        >
          <RotateCw aria-hidden className={`h-5 w-5 ${spinning ? 'animate-spin' : ''}`} />
        </button>
      </div>
    </div>
  )
}
