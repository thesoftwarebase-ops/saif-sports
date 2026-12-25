import { FormSkeleton, PageSkeleton } from '@/components/ui/route-skeleton'

export default function SettingsLoading() {
  return (
    <PageSkeleton>
      <FormSkeleton />
    </PageSkeleton>
  )
}
