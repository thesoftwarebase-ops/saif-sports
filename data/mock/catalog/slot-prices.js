// Mock per-slot price overrides. Shape mirrors the `slotPrices` collection.
// `pricePaise` overrides the court base price for that specific slot.
// Empty alongside the mock courts (legacy ids retired — see courts.js).

/** @type {Array<{ courtId: string, date: string, slotStart: string, pricePaise: number }>} */
export const slotPrices = []
