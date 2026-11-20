/*
 * Closure scope resolution (pure — safe to import anywhere).
 * Narrower scope wins: picked window beats court, court beats sport,
 * sport beats the whole-venue day. Prices underneath never change.
 */

/**
 * The closure row shutting one block, or null. Rows must already be
 * filtered to the block's date.
 */
export function closureForBlock(closures, { sportId, courtId, start }) {
  let best = null
  let bestRank = -1
  for (const c of closures) {
    if (c.court !== null && c.court !== undefined && c.court !== courtId) continue
    if ((c.court === null || c.court === undefined) && c.sport !== null && c.sport !== undefined && c.sport !== sportId) continue
    if (c.start !== null && c.start !== undefined && !(start >= c.start && start < c.end)) continue
    const rank = c.court !== null && c.court !== undefined ? (c.start !== null && c.start !== undefined ? 4 : 3) : c.sport !== null && c.sport !== undefined ? (c.start !== null && c.start !== undefined ? 2 : 1) : 0
    if (rank > bestRank) {
      bestRank = rank
      best = c
    }
  }
  return best
}
