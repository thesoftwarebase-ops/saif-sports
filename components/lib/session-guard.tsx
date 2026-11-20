'use client'

/*
 * Session watchdog. On any signed-in route, asks the server who we are:
 * a dead session (401) or a role that no longer belongs here triggers an
 * immediate sign-out and a redirect to the right login door. Runs on
 * mount, on tab focus, on visibility change, and every 60s while open.
 * Network failures are ignored — only authoritative 401s log you out.
 */

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'

const PLAYER_ROUTES = ['/dashboard', '/pending', '/profile']
const STAFF_ROUTES = ['/super-admin']

function isAppRoute(path: string) {
  if (path === '/super-admin/login') return false
  if (STAFF_ROUTES.some((p) => path === p || path.startsWith(`${p}/`))) return true
  return PLAYER_ROUTES.some((p) => path === p || path.startsWith(`${p}/`))
}

function loginDoor(path: string) {
  return path.startsWith('/super-admin') ? '/super-admin/login' : '/login'
}

export function SessionGuard() {
  const pathname = usePathname()

  useEffect(() => {
    if (!isAppRoute(pathname)) return
    let live = true
    let busy = false

    const check = async () => {
      if (!live || busy || typeof document === 'undefined') return
      busy = true
      try {
        // 10s cap: a hung probe must never look like an infinite load.
        const res = await fetch('/api/me', {
          cache: 'no-store',
          credentials: 'same-origin',
          signal: AbortSignal.timeout(10000),
        })
        if (!live) return
        const data = await res.json().catch(() => null)
        // /api/me answers 200 with ok:false for a dead session; only a
        // server-side failure (5xx) is treated as transient.
        if (res.ok && data?.ok) return
        if (res.status < 500) {
          try {
            window.sessionStorage.removeItem('saif-me')
          } catch {
            // Private mode: nothing cached.
          }
          window.location.href = loginDoor(pathname)
        }
      } catch {
        // Offline / transient — never log out on a network blip.
      } finally {
        busy = false
      }
    }

    void check()
    const timer = window.setInterval(check, 60_000)
    const onFocus = () => void check()
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void check()
    }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      live = false
      window.clearInterval(timer)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [pathname])

  return null
}
