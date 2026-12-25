import type { ReactNode } from 'react'

/*
 * Shared loading frames for heavy routes. Pure CSS pulse on theme tokens —
 * no data, no copy, works in light and dark. Each route's loading.tsx picks
 * the closest frame so navigation paints immediately while the server reads.
 */

export function SkeletonBlock({ className = '' }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded-xl bg-white/[0.05] ${className}`} />
}

export function PageSkeleton({
  children,
  width = 'max-w-5xl',
}: {
  children: ReactNode
  width?: string
}) {
  return (
    <section aria-busy="true" className={`mx-auto ${width} px-4 py-6`}>
      {children}
    </section>
  )
}

export function HeaderSkeleton() {
  return (
    <div>
      <SkeletonBlock className="h-3 w-28" />
      <SkeletonBlock className="mt-2.5 h-8 w-64 max-w-full" />
      <SkeletonBlock className="mt-2 h-4 w-80 max-w-full" />
    </div>
  )
}

export function ListSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="mt-5 space-y-3">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="rounded-[24px] bg-white/[0.03] p-5 ring-1 ring-white/10">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <SkeletonBlock className="h-4 w-40 max-w-full" />
              <SkeletonBlock className="mt-2 h-3 w-56 max-w-full" />
            </div>
            <SkeletonBlock className="h-7 w-24 shrink-0" />
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <SkeletonBlock className="h-6 w-24 rounded-full" />
            <SkeletonBlock className="h-6 w-20 rounded-full" />
            <SkeletonBlock className="h-6 w-28 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function DetailSkeleton() {
  return (
    <>
      <div className="flex items-center gap-3">
        <SkeletonBlock className="h-11 w-11 shrink-0 rounded-full" />
        <div className="min-w-0 flex-1">
          <SkeletonBlock className="h-3 w-24" />
          <SkeletonBlock className="mt-2 h-6 w-44 max-w-full" />
        </div>
      </div>
      <div className="mt-5 grid items-start gap-4 xl:grid-cols-5">
        <div className="space-y-3 xl:col-span-2">
          <div className="rounded-[24px] bg-white/[0.03] p-5 ring-1 ring-white/10">
            <SkeletonBlock className="h-3 w-20" />
            <SkeletonBlock className="mt-3 h-9 w-40" />
          </div>
          <div className="space-y-2 rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/10">
            {[0, 1, 2].map((i) => (
              <SkeletonBlock key={i} className="h-4 w-full" />
            ))}
          </div>
          <div className="space-y-2 rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/10">
            {[0, 1, 2, 3].map((i) => (
              <SkeletonBlock key={i} className="h-10 w-full" />
            ))}
          </div>
        </div>
        <div className="space-y-2 xl:col-span-3">
          <SkeletonBlock className="h-6 w-36" />
          <div className="space-y-1 rounded-2xl bg-white/[0.03] p-4 ring-1 ring-white/10">
            {[0, 1, 2, 3].map((i) => (
              <SkeletonBlock key={i} className="h-14 w-full" />
            ))}
          </div>
        </div>
      </div>
    </>
  )
}

export function BookingSkeleton() {
  return (
    <>
      <HeaderSkeleton />
      <div className="mt-5 flex gap-2 overflow-hidden">
        {Array.from({ length: 7 }, (_, i) => (
          <SkeletonBlock key={i} className="h-16 w-16 shrink-0 rounded-2xl" />
        ))}
      </div>
      <div className="mt-4 space-y-2 rounded-[24px] bg-white/[0.03] p-4 ring-1 ring-white/10">
        {Array.from({ length: 6 }, (_, i) => (
          <SkeletonBlock key={i} className="h-12 w-full" />
        ))}
      </div>
    </>
  )
}

export function ConsoleSkeleton() {
  return (
    <>
      <HeaderSkeleton />
      <div className="mt-4 flex flex-wrap gap-2">
        {Array.from({ length: 5 }, (_, i) => (
          <SkeletonBlock key={i} className="h-7 w-20 rounded-full" />
        ))}
      </div>
      <div className="mt-4 grid grid-cols-7 gap-1.5 sm:gap-2.5">
        {Array.from({ length: 28 }, (_, i) => (
          <SkeletonBlock key={i} className="h-14 sm:h-20" />
        ))}
      </div>
      <ListSkeleton rows={3} />
    </>
  )
}

export function FormSkeleton() {
  return (
    <>
      <HeaderSkeleton />
      <div className="mt-5 space-y-3">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="rounded-[24px] bg-white/[0.03] p-5 ring-1 ring-white/10">
            <SkeletonBlock className="h-4 w-44 max-w-full" />
            <SkeletonBlock className="mt-2 h-3 w-72 max-w-full" />
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <SkeletonBlock className="h-11 w-full" />
              <SkeletonBlock className="h-11 w-full" />
            </div>
          </div>
        ))}
      </div>
    </>
  )
}
