import { DetailSkeleton, PageSkeleton } from '@/components/ui/route-skeleton'

export default function OrderLoading() {
  return (
    <PageSkeleton>
      <DetailSkeleton />
    </PageSkeleton>
  )
}
