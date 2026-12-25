import { ConsoleSkeleton, PageSkeleton } from '@/components/ui/route-skeleton'

export default function SuperAdminBookingsLoading() {
  return (
    <PageSkeleton width="max-w-6xl">
      <ConsoleSkeleton />
    </PageSkeleton>
  )
}
