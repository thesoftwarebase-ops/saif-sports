import { describe, expect, it } from 'vitest'
import { eventsPageSchema } from '@/data/schemas'
import { eventsPage } from '@/data/mock/pages/events.js'

const base = () => structuredClone(eventsPage)

describe('events page config', () => {
  it('accepts the live mock content', () => {
    expect(eventsPageSchema.safeParse(base()).success).toBe(true)
  })

  it('accepts exactly six photos on every event', () => {
    expect(eventsPageSchema.safeParse(base()).success).toBe(true)
  })

  it('rejects fewer or more than six photos', () => {
    const five = base()
    five.sections[0].items[0].photos = five.sections[0].items[0].photos.slice(0, 5)
    expect(eventsPageSchema.safeParse(five).success).toBe(false)

    const seven = base()
    const photo = seven.sections[0].items[0].photos[0]
    seven.sections[0].items[0].photos = Array.from({ length: 7 }, () => ({ ...photo }))
    expect(eventsPageSchema.safeParse(seven).success).toBe(false)
  })

  it('requires exactly three videos per event', () => {
    const two = base()
    two.sections[0].items[0].videos = two.sections[0].items[0].videos.slice(0, 2)
    expect(eventsPageSchema.safeParse(two).success).toBe(false)

    const four = base()
    const video = four.sections[0].items[0].videos[0]
    four.sections[0].items[0].videos = Array.from({ length: 4 }, (_, index) => ({
      ...video,
      id: `extra-video-${index}`,
    }))
    expect(eventsPageSchema.safeParse(four).success).toBe(false)
  })

  it('rejects videos longer than ten seconds, missing durations and empty captions', () => {
    const long = base()
    long.sections[0].items[0].videos[0].duration = 10.5
    expect(eventsPageSchema.safeParse(long).success).toBe(false)

    const zero = base()
    zero.sections[0].items[0].videos[0].duration = 0
    expect(eventsPageSchema.safeParse(zero).success).toBe(false)

    const caption = base()
    caption.sections[0].items[0].videos[0].caption = ''
    expect(eventsPageSchema.safeParse(caption).success).toBe(false)
  })

  it('defaults carousel labels for older content documents', () => {
    const input = base()
    delete input.gallery.prevEventLabel
    delete input.gallery.nextEventLabel
    const parsed = eventsPageSchema.parse(input)
    expect(parsed.gallery.prevEventLabel).toBe('Previous event')
    expect(parsed.gallery.nextEventLabel).toBe('Next event')
  })

  it('rejects duplicate event and video ids', () => {
    const duplicateEvent = base()
    duplicateEvent.sections[1].items[0].id = duplicateEvent.sections[0].items[0].id
    expect(eventsPageSchema.safeParse(duplicateEvent).success).toBe(false)

    const duplicateVideo = base()
    duplicateVideo.sections[0].items[0].videos[1].id =
      duplicateVideo.sections[0].items[0].videos[0].id
    expect(eventsPageSchema.safeParse(duplicateVideo).success).toBe(false)
  })

  it('rejects blank event copy', () => {
    const input = base()
    input.sections[0].items[0].name = ''
    expect(eventsPageSchema.safeParse(input).success).toBe(false)
  })
})
