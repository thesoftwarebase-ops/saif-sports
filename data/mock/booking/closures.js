// Mock closures. Shape mirrors the `closures` collection.
// One row shuts blocks: date + note always; sport narrows to one
// sport, court to one court, start/end to a time window. All empty
// = whole venue, whole day.

/** @type {Array<{ id?: string, date: string, note: string, sport: string | null, court: string | null, start: string | null, end: string | null }>} */
export const closures = [
  {
    id: 'cl-seed-1',
    date: '2026-11-15',
    note: 'Closed for ground maintenance',
    sport: null,
    court: null,
    start: null,
    end: null,
  },
]
