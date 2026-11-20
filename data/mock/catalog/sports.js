// Mock sports. Shape mirrors the `sports` collection.
// Note: Cricket/Football is a single sport (one card) per the brief.

/**
 * `advancePercent: null` inherits the settings default; per-court wins.
 * @type {Array<{ slug: string, name: string, description: string, image: string | null, order: number, operatingHours: { open: string, close: string }, slotLengthMinutes: number, advancePercent: number | null, basePricePaise: number, peakStart: string | null, peakEnd: string | null, peakPricePaise: number | null }>}
 */
export const sports = [
  {
    slug: 'cricket-football',
    name: 'Cricket / Football',
    description: 'Full-size turf for cricket and football.',
    image: null,
    order: 1,
    operatingHours: { open: '06:00', close: '23:00' },
    slotLengthMinutes: 30,
    // Null inherits the settings default; per-court wins when set.
    advancePercent: null,
    basePricePaise: 80000,
    peakStart: null,
    peakEnd: null,
    peakPricePaise: null,
  },
  {
    slug: 'badminton',
    name: 'Shuttle / Badminton',
    description: 'Two indoor badminton courts with professional flooring.',
    image: null,
    order: 2,
    operatingHours: { open: '06:00', close: '23:00' },
    slotLengthMinutes: 30,
    // Null inherits the settings default; per-court wins when set.
    advancePercent: null,
    basePricePaise: 30000,
    peakStart: null,
    peakEnd: null,
    peakPricePaise: null,
  },
]
