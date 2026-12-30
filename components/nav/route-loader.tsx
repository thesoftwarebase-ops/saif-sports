'use client'

/*
 * The app-wide route loader.
 *
 * A calm, on-brand signal for every page transition: a hairline progress
 * bar at the top and - only if the route really takes a moment - a soft
 * branded veil with the venue mark.
 *
 * How it knows a transition is running:
 *  - START: a click on an internal link (every <Link> renders an <a>, so
 *    one listener covers the whole app), or the browser's back/forward
 *    buttons. `isRouteNavigation` decides what counts.
 *  - END: the route commits - usePathname() / useSearchParams() change,
 *    which is how Next documents navigation events.
 *
 * Rules it keeps:
 *  - It never fetches anything. It only listens.
 *  - It stays quiet on fast, prefetched routes: the bar appears after
 *    90ms and the veil after 260ms, so an instant transition shows
 *    nothing at all (a commit before the bar appears goes straight idle).
 *  - Taps that only refresh the current screen (active tabs call
 *    router.refresh() without changing the URL) are marked with
 *    data-route-refresh and never start the loader.
 *  - It can never get stuck: a hard stop clears it, and the veil never
 *    blocks a click.
 *  - Reduced motion is respected.
 */

import { useCallback, useEffect, useRef, useState } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { isRouteNavigation } from '@/lib/navigation-intent.js'

/** idle -> pending -> bar -> veil -> done -> idle */
type Phase = 'idle' | 'pending' | 'bar' | 'veil' | 'done'

const BAR_DELAY_MS = 90
const VEIL_DELAY_MS = 260
const DONE_MS = 320
const HARD_STOP_MS = 8000

// One loader per document (it lives in the root layout), so the gradient
// id is fixed and needs no per-render randomness.
const RING_ID = 'saif-loader-ring'

// Programmatic navigations (router.push after a payment, etc.) are not
// link clicks, so they announce themselves with this event.
const ROUTE_START_EVENT = 'saif:route-start'

const ROUTE_STOP_EVENT = 'saif:route-stop'

export function startRouteLoader() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(ROUTE_START_EVENT))
}

export function stopRouteLoader() {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new Event(ROUTE_STOP_EVENT))
}

export function RouteLoader({ label, brandName }: { label: string; brandName: string }) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const query = searchParams.toString()
  const url = `${pathname}?${query}`

  const [phase, setPhase] = useState<Phase>('idle')
  const [lastUrl, setLastUrl] = useState(url)
  const timers = useRef<number[]>([])
  const renderedLocation = useRef<{ pathname: string; search: string } | null>(null)

  const clearTimers = useCallback(() => {
    for (const t of timers.current) window.clearTimeout(t)
    timers.current = []
  }, [])

  // The route committed: the loader is done. React's documented way to
  // adjust state when an input changes - no effect, no extra render pass.
  // A commit before the bar has even appeared means the route was fast:
  // go straight back to idle so no bar flashes on an instant transition.
  if (url !== lastUrl) {
    setLastUrl(url)
    if (phase === 'pending') setPhase('idle')
    else if (phase !== 'idle') setPhase('done')
  }

  // Start: an internal link was clicked (or the history moved).
  const begin = useCallback(() => {
    clearTimers()
    setPhase('pending')
    timers.current.push(
      window.setTimeout(() => {
        setPhase((p) => (p === 'pending' ? 'bar' : p))
      }, BAR_DELAY_MS),
    )
    timers.current.push(
      window.setTimeout(() => {
        setPhase((p) => (p === 'pending' || p === 'bar' ? 'veil' : p))
      }, VEIL_DELAY_MS),
    )
    // The safety net: a navigation that never lands must not keep the
    // loader on screen.
    timers.current.push(
      window.setTimeout(() => {
        setPhase((p) => (p === 'idle' ? 'idle' : 'done'))
      }, HARD_STOP_MS),
    )
  }, [clearTimers])

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null
      const anchor = target?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!anchor) return
      let resolved: { origin: string; pathname: string; search: string } | null = null
      try {
        const url2 = new URL(anchor.href, window.location.href)
        resolved = { origin: url2.origin, pathname: url2.pathname, search: url2.search }
      } catch {
        resolved = null
      }
      const navigation = isRouteNavigation({
        href: anchor.getAttribute('href'),
        refreshOnly: anchor.hasAttribute('data-route-refresh'),
        target: anchor.getAttribute('target'),
        hasDownload: anchor.hasAttribute('download'),
        button: event.button,
        defaultPrevented: event.defaultPrevented,
        metaKey: event.metaKey,
        ctrlKey: event.ctrlKey,
        shiftKey: event.shiftKey,
        altKey: event.altKey,
        resolved,
        current: {
          origin: window.location.origin,
          pathname: window.location.pathname,
          search: window.location.search,
        },
      })
      if (navigation) begin()
    }
    const onPop = () => {
      // Back/forward can also step between hash entries on the same page.
      // Only a real pathname/search change is a route transition.
      const last = renderedLocation.current
      if (
        last &&
        last.pathname === window.location.pathname &&
        last.search === window.location.search
      ) {
        return
      }
      begin()
    }
    const onStart = () => begin()
    const onStop = () => {
      clearTimers()
      setPhase((p) => (p === 'idle' ? 'idle' : 'done'))
    }
    document.addEventListener('click', onClick, true)
    window.addEventListener('popstate', onPop)
    window.addEventListener(ROUTE_START_EVENT, onStart)
    window.addEventListener(ROUTE_STOP_EVENT, onStop)
    return () => {
      document.removeEventListener('click', onClick, true)
      window.removeEventListener('popstate', onPop)
      window.removeEventListener(ROUTE_START_EVENT, onStart)
      window.removeEventListener(ROUTE_STOP_EVENT, onStop)
    }
  }, [begin])

  useEffect(() => {
    renderedLocation.current = { pathname: window.location.pathname, search: window.location.search }
  }, [url])

  // The fade-out, then the loader is gone.
  useEffect(() => {
    if (phase !== 'done') return
    const t = window.setTimeout(() => setPhase('idle'), DONE_MS)
    return () => window.clearTimeout(t)
  }, [phase])

  useEffect(() => clearTimers, [clearTimers])

  const barVisible = phase === 'bar' || phase === 'veil'
  const veilVisible = phase === 'veil'

  return (
    <>
      {/* The hairline progress bar. */}
      <div
        aria-hidden
        className={`pointer-events-none fixed inset-x-0 top-0 z-[80] h-[3px] overflow-hidden transition-opacity duration-200 ${
          barVisible || phase === 'done' ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div className={`h-full w-full ${phase === 'done' ? 'route-bar-done' : 'route-bar-run'}`} />
      </div>

      {/* The branded veil - only for a route that really takes a moment. */}
      <div
        aria-hidden
        className={`pointer-events-none fixed inset-0 z-[75] transition-opacity duration-300 motion-reduce:transition-none ${
          veilVisible ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div className="absolute inset-0 bg-veil/70 backdrop-blur-[6px]" />
        <div className="absolute inset-x-0 top-0 h-[42vh] bg-[radial-gradient(70%_100%_at_50%_0%,rgba(31,58,147,0.5),transparent_72%)]" />
        <div className="route-veil-accent absolute inset-x-0 top-0 h-[42vh] bg-[radial-gradient(45%_85%_at_16%_0%,rgba(220,38,38,0.3),transparent_70%)]" />
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 px-6">
          <div className="relative">
            <span className="absolute inset-3 rounded-full bg-red/25 blur-2xl motion-reduce:animate-none route-loader-halo" />
            <svg viewBox="0 0 100 100" className="relative h-24 w-24 motion-reduce:animate-none route-loader-ring">
              <defs>
                <linearGradient id={RING_ID} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#dc2626" className="route-loader-stop" />
                  <stop offset="55%" stopColor="#1f3a93" />
                  <stop offset="100%" stopColor="#dc2626" className="route-loader-stop" />
                </linearGradient>
              </defs>
              <circle className="route-loader-frame-1" cx="50" cy="50" r="40" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="7" />
              <circle cx="50" cy="50" r="40" fill="none" stroke={`url(#${RING_ID})`} strokeWidth="7" strokeLinecap="round" strokeDasharray="82 170" />
              <circle className="route-loader-frame-2" cx="50" cy="50" r="29" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth="1.5" strokeDasharray="3 9" />
              <circle className="route-loader-frame-3" cx="50" cy="50" r="21" fill="none" stroke="rgba(255,255,255,0.09)" strokeWidth="1.5" />
            </svg>
          </div>
          <div className="text-center">
            <p className="text-[12px] font-extrabold uppercase tracking-[0.38em] text-white/90">{brandName}</p>
            <p className="mt-2.5 text-[13px] font-semibold text-white/50">{label}</p>
          </div>
        </div>
      </div>

      {/* For screen readers, without announcing anything on a fast route. */}
      <div role="status" aria-live="polite" className="sr-only">
        {phase === 'veil' ? label : ''}
      </div>
    </>
  )
}
