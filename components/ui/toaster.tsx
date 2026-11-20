'use client'

/*
 * Toaster: one global stacked notification rail. A tiny pub/sub store —
 * no context, no dependency — with a single <Toaster/> mounted in the
 * root layout:
 *
 *   toast.show({ title, body, tone }) → slides a dark glass pill up
 *   over the bottom edge (clear of the dashboard tab bar), auto-leaves
 *   after 4.5s, tap to dismiss early, respects reduced motion.
 *
 * Titles/bodies always arrive from the mock via the caller — the
 * toaster itself holds zero copy.
 */

import { useEffect, useState } from 'react'
import { CheckCircle2, XCircle } from 'lucide-react'

export type ToastTone = 'success' | 'error'

export interface ToastInput {
  title: string
  body: string
  tone: ToastTone
}

interface ToastItem extends ToastInput {
  id: number
}

type Listener = (items: ToastItem[]) => void

let nextId = 1
let items: ToastItem[] = []
const listeners = new Set<Listener>()
const timers = new Map<number, ReturnType<typeof setTimeout>>()

function emit() {
  for (const listener of listeners) listener([...items])
}

function dismiss(id: number) {
  const timer = timers.get(id)
  if (timer) {
    clearTimeout(timer)
    timers.delete(id)
  }
  items = items.filter((item) => item.id !== id)
  emit()
}

export const toast = {
  show(input: ToastInput) {
    const id = nextId++
    items = [...items.slice(-2), { ...input, id }]
    emit()
    timers.set(
      id,
      setTimeout(() => dismiss(id), 4500),
    )
    return id
  },
  dismiss,
}

function ToastCard({ item }: { item: ToastItem }) {
  const success = item.tone === 'success'
  return (
    <button
      type="button"
      onClick={() => toast.dismiss(item.id)}
      suppressHydrationWarning
      className={`toast-enter pointer-events-auto relative flex w-auto max-w-full items-start gap-3 overflow-hidden rounded-2xl bg-[#0a1735]/95 p-4 text-left shadow-[0_16px_50px_rgba(0,0,0,0.55)] ring-1 backdrop-blur-xl transition-transform hover:scale-[1.01] active:scale-[0.99] motion-reduce:animate-none ${
        success
          ? 'ring-[#22c55e]/40 shadow-[0_16px_50px_rgba(0,0,0,0.55),0_0_32px_rgba(34,197,94,0.15)]'
          : 'ring-red/50 shadow-[0_16px_50px_rgba(0,0,0,0.55),0_0_32px_rgba(220,38,38,0.25)]'
      }`}
      aria-live="polite"
    >
      <span
        aria-hidden
        className={`pointer-events-none absolute inset-x-6 top-0 h-[2px] rounded-full bg-gradient-to-r ${
          success
            ? 'from-transparent via-[#22c55e]/80 to-transparent'
            : 'from-transparent via-red/80 to-transparent'
        }`}
      />
      <span
        aria-hidden
        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ring-1 ${
          success
            ? 'bg-[#15803D]/20 text-[#4ade80] ring-[#15803D]/60 shadow-[0_0_16px_rgba(34,197,94,0.35)]'
            : 'bg-red/20 text-red-300 ring-red/60 shadow-[0_0_16px_rgba(220,38,38,0.45)]'
        }`}
      >
        {success ? <CheckCircle2 className="h-5 w-5" /> : <XCircle className="h-5 w-5" />}
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-extrabold tracking-tight text-white">
          {item.title}
        </span>
        <span className="mt-0.5 block text-[13px] font-semibold leading-snug text-white/60">
          {item.body}
        </span>
      </span>
      <span
        aria-hidden
        className={`mt-1 h-8 w-1 shrink-0 rounded-full ${
          success
            ? 'bg-[#22c55e] shadow-[0_0_12px_rgba(34,197,94,0.9)]'
            : 'bg-red shadow-[0_0_12px_rgba(220,38,38,0.9)]'
        }`}
      />
      <span
        aria-hidden
        className={`toast-life pointer-events-none absolute inset-x-0 bottom-0 h-[2.5px] origin-left motion-reduce:animate-none ${
          success ? 'bg-[#22c55e]/80' : 'bg-red/80'
        }`}
      />
    </button>
  )
}

export function Toaster() {
  const [visible, setVisible] = useState<ToastItem[]>([])

  useEffect(() => {
    const listener: Listener = (next) => setVisible(next)
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  }, [])

  if (visible.length === 0) return null

  return (
    <div
      aria-hidden={false}
      className="pointer-events-none fixed inset-x-0 bottom-24 z-[70] flex flex-col items-center gap-2 px-4 md:bottom-8"
    >
      {visible.map((item) => (
        <ToastCard key={item.id} item={item} />
      ))}
    </div>
  )
}
