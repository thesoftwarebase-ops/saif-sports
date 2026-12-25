import { DetailSkeleton, PageSkeleton } from '@/components/ui/route-skeleton'

export default function AdminOrderLoading() {
  return (
    <PageSkeleton width="max-w-6xl">
      <DetailSkeleton />
    </PageSkeleton>
  )
}
