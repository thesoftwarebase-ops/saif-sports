import { HeaderSkeleton, ListSkeleton, PageSkeleton, SkeletonBlock } from '@/components/ui/route-skeleton'

export default function PendingLoading() {
  return (
    <PageSkeleton>
      <HeaderSkeleton />
      <div className="mt-5 rounded-[30px] bg-white/[0.03] p-5 ring-1 ring-white/10 sm:p-6">
        <SkeletonBlock className="h-3 w-24" />
        <SkeletonBlock className="mt-3 h-12 w-48" />
        <div className="mt-4 flex gap-2">
          <SkeletonBlock className="h-6 w-24 rounded-full" />
          <SkeletonBlock className="h-6 w-24 rounded-full" />
        </div>
      </div>
      <div className="mt-4 flex gap-2">
        {[0, 1, 2, 3].map((i) => (
          <SkeletonBlock key={i} className="h-9 w-24 rounded-full" />
        ))}
      </div>
      <ListSkeleton rows={3} />
    </PageSkeleton>
  )
}
