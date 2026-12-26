/*
 * Post-booking landing target (pure).
 *
 * An advance that still leaves a balance belongs on Pending, where the
 * remaining amount and its Pay action live. A full payment (or an advance
 * that happens to cover the whole total) settles the order, so it opens
 * the order receipt instead.
 */
export function bookingLandingTarget({ mode, totalPaise, advancePaise, orderId } = {}) {
  const total = Number(totalPaise)
  const advance = Number(advancePaise)
  const hasBalance =
    mode === 'advance' && Number.isFinite(total) && Number.isFinite(advance) && total > advance
  if (hasBalance) return '/pending'
  return `/orders/${encodeURIComponent(String(orderId ?? ''))}`
}
