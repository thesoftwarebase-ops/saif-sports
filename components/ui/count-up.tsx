'use client'

import { useEffect, useRef, useState } from 'react'
import { usePrefersReducedMotion } from '../ui/media-hooks'

interface CountUpProps {
  value: number
  durationMs?: number
}

/** Animated counter: eases from 0 to `value` once visible. */
export function CountUp({ value, durationMs = 1200 }: CountUpProps) {
  const ref = useRef<HTMLSpanElement | null>(null)
  const [animated, setAnimated] = useState(0)
  const reducedMotion = usePrefersReducedMotion()
  const display = reducedMotion ? value : animated

  useEffect(() => {
    if (reducedMotion) return
    const el = ref.current
    if (!el) return
    let raf = 0
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        io.disconnect()
        const start = performance.now()
        const tick = (now: number) => {
          const t = Math.min((now - start) / durationMs, 1)
          setAnimated(Math.round(value * (1 - Math.pow(1 - t, 3))))
          if (t < 1) raf = requestAnimationFrame(tick)
        }
        raf = requestAnimationFrame(tick)
      },
      { threshold: 0.4 },
    )
    io.observe(el)
    return () => {
      io.disconnect()
      cancelAnimationFrame(raf)
    }
  }, [value, durationMs, reducedMotion])

  return <span ref={ref}>{display}</span>
}
