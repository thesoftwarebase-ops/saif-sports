import { CalendarDays, Image, Video } from 'lucide-react'
import { getEventsPage, getUi } from '@/data/site'
import { eventsDefaultPhotos, eventsDefaultVideos } from '@/data/mock/pages/events.js'
import { EventsConfigEditor } from '@/components/super-admin/events-config-editor'
import { SiteConfigShell } from '@/components/super-admin/site-config-shell'

export const dynamic = 'force-dynamic'

export default async function SiteConfigEventsPage() {
  const [ui, page] = await Promise.all([getUi(), getEventsPage()])
  const copy = ui.staff.siteConfig
  const eventCount = page.sections.reduce((count, section) => count + section.items.length, 0)
  const photoCount = page.sections.reduce(
    (count, section) =>
      count + section.items.reduce((inner, item) => inner + item.photos.length, 0),
    0,
  )
  const videoCount = page.sections.reduce(
    (count, section) =>
      count + section.items.reduce((inner, item) => inner + item.videos.length, 0),
    0,
  )

  return (
    <SiteConfigShell
      icon={CalendarDays}
      eyebrow={copy.publicPageTypeLabel}
      title={copy.eventsLabel}
      body={copy.eventsBody}
      backLabel={copy.backLabel}
      liveHref="/events"
      liveLabel={copy.livePageLabel}
      snapshotLabel={copy.snapshotLabel}
      stats={[
        { label: copy.eventsLabel, value: String(eventCount), icon: CalendarDays },
        { label: copy.photosLabel, value: String(photoCount), icon: Image },
        { label: copy.videosLabel, value: String(videoCount), icon: Video },
      ]}
    >
      <EventsConfigEditor
        initial={page}
        defaults={{ videos: eventsDefaultVideos, photos: eventsDefaultPhotos }}
        copy={copy}
      />
    </SiteConfigShell>
  )
}
