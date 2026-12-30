import { CalendarDays, Images, Video } from 'lucide-react'
import { getEventsPage } from '@/data/site'
import { EventsSections } from '@/components/events/events-sections'
import { CloserCta } from '@/components/closer-cta'
import { SectionEyebrow } from '@/components/ui/section-eyebrow'
import { Reveal } from '@/components/ui/reveal'

// Public Events page: hire banner, conditional galleries (empty sections
// show the honest line), shared CTA. No booking action, per the brief.
// Rendered per request so DB-backed content and local media URLs stay current.
export const dynamic = 'force-dynamic'

export default async function EventsPage() {
  const page = await getEventsPage()
  const events = page.sections.flatMap((section) => section.items)
  const videoCount = events.reduce((count, event) => count + event.videos.length, 0)
  const photoCount = events.reduce((count, event) => count + event.photos.length, 0)

  return (
    <div data-public-page>
      <section className="relative overflow-hidden">
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_50%_at_50%_25%,rgba(31,58,147,0.55),transparent_70%),radial-gradient(30%_30%_at_85%_75%,rgba(37,99,235,0.14),transparent_70%)]"
        />
        <span
          aria-hidden
          className="pointer-events-none absolute left-1/2 top-8 -translate-x-1/2 select-none whitespace-nowrap text-[24vw] font-extrabold uppercase leading-none tracking-tighter text-white/[0.04] md:text-[12rem]"
        >
          Events
        </span>
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 mx-auto h-[3px] max-w-5xl bg-gradient-to-r from-transparent via-blue-400 to-transparent"
        />
        <div className="relative mx-auto max-w-5xl px-4 pb-12 pt-16 md:pb-16 md:pt-24">
          <Reveal>
            <SectionEyebrow>{page.eyebrow}</SectionEyebrow>
          </Reveal>
          <Reveal delayMs={80}>
            <h1 className="mt-3 max-w-3xl text-5xl font-extrabold leading-[1.02] tracking-tight text-white drop-shadow-[0_2px_20px_rgba(6,15,40,0.9)] md:text-7xl">
              {page.heading}
            </h1>
          </Reveal>
          <Reveal delayMs={140}>
            <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-white/65 md:text-lg">
              {page.subheading}
            </p>
          </Reveal>
          <Reveal delayMs={200}>
            <span
              aria-hidden
              className="mt-7 block h-[3px] w-32 rounded-full bg-gradient-to-r from-blue via-[#7aa2ff] to-blue-400"
            />
            <div className="mt-5 flex flex-wrap gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.04] px-3 py-1.5 text-[11px] font-extrabold text-white/55 ring-1 ring-white/10">
                <CalendarDays aria-hidden className="h-3.5 w-3.5 text-blue-400" />
                {events.length} {page.eyebrow}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.04] px-3 py-1.5 text-[11px] font-extrabold text-white/55 ring-1 ring-white/10">
                <Video aria-hidden className="h-3.5 w-3.5 text-blue-400" />
                {videoCount} {page.gallery.videosLabel}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/[0.04] px-3 py-1.5 text-[11px] font-extrabold text-white/55 ring-1 ring-white/10">
                <Images aria-hidden className="h-3.5 w-3.5" />
                {photoCount} {page.gallery.photosLabel}
              </span>
            </div>
          </Reveal>
        </div>
      </section>
      <div className="mx-auto max-w-5xl space-y-14 px-4 pb-4 md:space-y-20">
        <EventsSections
          emptyLabel={page.emptyLabel}
          hire={page.hire}
          sections={page.sections}
          gallery={page.gallery}
        />
      </div>
      <div className="mt-12 md:mt-16">
        <CloserCta copy={page.closer} href="/dashboard" />
      </div>
    </div>
  )
}
