import { BookingSkeleton, ListSkeleton, PageSkeleton } from '@/components/ui/route-skeleton'

export default function DashboardLoading() {
  return (
    <PageSkeleton>
      <BookingSkeleton />
      <ListSkeleton rows={2} />
    </PageSkeleton>
  )
}
