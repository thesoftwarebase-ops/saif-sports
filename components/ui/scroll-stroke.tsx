'use client'

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'

/**
 * Scroll-stroke: the signature gradient line, pinned to the top of the
 * viewport, filling with scroll progress. The stroke finally has a job —
 * it shows reading position on every page. rAF-throttled, passive listener.
 */
export function ScrollStroke() {
  const ref = useRef<HTMLDivElement | null>(null)
  const pathname = usePathname()
  const inApp =
    pathname === '/dashboard' ||
    pathname.startsWith('/dashboard/') ||
    pathname === '/pending' ||
    pathname.startsWith('/orders/') ||
    pathname === '/profile'
  // Staff console owns its chrome too — no public progress line there.
  const inStaff = pathname === '/super-admin' || pathname.startsWith('/super-admin/')

  useEffect(() => {
    let ticking = false
    const update = () => {
      ticking = false
      const el = ref.current
      if (!el) return
      const max = document.documentElement.scrollHeight - window.innerHeight
      el.style.transform = `scaleX(${max > 0 ? Math.min(window.scrollY / max, 1) : 0})`
    }
    const onScroll = () => {
      if (!ticking) {
        ticking = true
        requestAnimationFrame(update)
      }
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  if (inApp || inStaff) return null

  return (
    <div aria-hidden className="fixed inset-x-0 top-32 z-50 h-[3px] bg-white/10">
      <div
        ref={ref}
        className="h-full w-full origin-left bg-gradient-to-r from-[#a8c0ff] via-[#ff4545] to-red will-change-transform"
        style={{ transform: 'scaleX(0)' }}
      />
    </div>
  )
}
