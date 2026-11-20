// Mock courts. Shape mirrors the `courts` collection.
// Legacy string ids were retired: empty courts inherit everything from
// their sport (see lib/pricing.js), so the mock catalog stays empty and
// no stale id can ever leak into a form again.

/**
 * @type {Array<{ id: string, sportId: string, name: string, order: number, basePricePaise: number | null, advancePercent: number | null, slotLengthMinutes: number | null, peakPricePaise: number | null }>}
 */
export const courts = []
