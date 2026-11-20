'use client'

import { useSyncExternalStore } from 'react'

function subscribe(query: string, onChange: () => void) {
  const mq = window.matchMedia(query)
  mq.addEventListener('change', onChange)
  return () => mq.removeEventListener('change', onChange)
}

export function usePrefersReducedMotion() {
  return useSyncExternalStore(
    (onChange) => subscribe('(prefers-reduced-motion: reduce)', onChange),
    () => window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    () => false,
  )
}

export function useCoarsePointer() {
  return useSyncExternalStore(
    (onChange) => subscribe('(hover: none), (pointer: coarse)', onChange),
    () => window.matchMedia('(hover: none), (pointer: coarse)').matches,
    () => false,
  )
}
