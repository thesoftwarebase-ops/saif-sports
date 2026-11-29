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
import { probeSession } from '@/components/lib/me'

const PLAYER_ROUTES = ['/dashboard', '/pending', '/profile']
const STAFF_ROUTES = ['/super-admin', '/admin']

function isAppRoute(path: string) {
  if (path === '/super-admin/login' || path === '/admin/login') return false
  if (STAFF_ROUTES.some((p) => path === p || path.startsWith(`${p}/`))) return true
  return PLAYER_ROUTES.some((p) => path === p || path.startsWith(`${p}/`))
}

function loginDoor(path: string) {
  if (path.startsWith('/admin')) return '/admin/login'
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
        // Shared flight with the chrome reads; 'unknown' (offline, 5xx,
        // slow) never logs out — only an authoritative 'dead' does.
        // A hung probe must never look like an infinite load.
        const state = await probeSession()
        if (!live) return
        if (state === 'alive' || state === 'unknown') return
        try {
          window.sessionStorage.removeItem('saif-me')
        } catch {
          // Private mode: nothing cached.
        }
        window.location.href = loginDoor(pathname)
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
