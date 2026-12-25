import { ConsoleSkeleton, PageSkeleton } from '@/components/ui/route-skeleton'

export default function AdminCalendarLoading() {
  return (
    <PageSkeleton width="max-w-6xl">
      <ConsoleSkeleton />
    </PageSkeleton>
  )
}
