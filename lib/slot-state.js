/*
 * What one staff slot tile must say, in strict priority order.
 *
 * A block can wear more than one badge at once — a booked slot on a past
 * day is both booked and gone. Staff need the state that changes their
 * work first, so the order is:
 *
 *   closed (venue shut)  >  booked (sold)  >  held (payment in flight)
 *   >  passed (time already gone)  >  free
 *
 * Display only. Nothing here decides availability, price, or what is
 * clickable — the grid and the API keep those rules.
 */

/** @typedef {'closed' | 'booked' | 'held' | 'passed' | 'free'} SlotDisplayState */

/**
 * @param {{ closed?: boolean, taken?: boolean, held?: boolean, elapsed?: boolean }} slot
 * @returns {SlotDisplayState}
 */
export function slotDisplayState({ closed, taken, held, elapsed } = {}) {
  if (closed) return 'closed'
  if (taken) return 'booked'
  if (held) return 'held'
  if (elapsed) return 'passed'
  return 'free'
}
