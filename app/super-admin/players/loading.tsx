import { HeaderSkeleton, ListSkeleton, PageSkeleton } from '@/components/ui/route-skeleton'

export default function PlayersLoading() {
  return (
    <PageSkeleton width="max-w-6xl">
      <HeaderSkeleton />
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="rounded-[24px] bg-white/[0.03] p-5 ring-1 ring-white/10">
            <div className="animate-pulse">
              <div className="h-12 w-12 rounded-full bg-white/[0.06]" />
              <div className="mt-3 h-4 w-32 max-w-full rounded-xl bg-white/[0.06]" />
              <div className="mt-2 h-3 w-24 rounded-xl bg-white/[0.04]" />
            </div>
          </div>
        ))}
      </div>
      <ListSkeleton rows={1} />
    </PageSkeleton>
  )
}
