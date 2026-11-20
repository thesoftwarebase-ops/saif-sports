/*
 * Pricing math (pure — safe to import anywhere, including tests).
 * Money stays in integer paise; percentages resolve court → sport →
 * settings, so a null anywhere simply means "inherit downward".
 */

/** Advance amount in paise: floor(totalPaise * percent / 100). */
export function advanceFor(totalPaise, percent) {
  if (!Number.isInteger(totalPaise) || totalPaise < 0) {
    throw new Error('totalPaise must be a non-negative integer')
  }
  if (percent < 0 || percent > 100) throw new Error('percent must be between 0 and 100')
  return Math.floor((totalPaise * percent) / 100)
}

/**
 * Pay-sheet quote for picked slots. Each line carries its own price
 * and advance % (court → sport → settings), so multi-court totals
 * stay weighted by slot price per court. Returns integer paise.
 * Pure — the order route recomputes this server-side and never
 * trusts the client's numbers.
 */
export function quoteForSlots(lines) {
  if (!Array.isArray(lines)) throw new Error('lines must be an array')
  let totalPaise = 0
  let advancePaise = 0
  for (const line of lines) {
    if (!Number.isInteger(line?.pricePaise) || line.pricePaise < 0) {
      throw new Error('line pricePaise must be a non-negative integer')
    }
    totalPaise += line.pricePaise
    advancePaise += advanceFor(line.pricePaise, line.advancePercent ?? 0)
  }
  return { totalPaise, advancePaise }
}

/** Advance % for a booking line: court wins, then sport, then default. */
export function resolveAdvancePercent({ court, sport, settings }) {
  if (court && court.advancePercent !== null && court.advancePercent !== undefined) {
    return court.advancePercent
  }
  if (sport && sport.advancePercent !== null && sport.advancePercent !== undefined) {
    return sport.advancePercent
  }
  return settings.defaultAdvancePercent
}

/** Slot length in minutes: court override wins, then sport, then default. */
export function resolveSlotLengthMinutes({ court, sport, settings }) {
  if (court && court.slotLengthMinutes !== null && court.slotLengthMinutes !== undefined) {
    return court.slotLengthMinutes
  }
  if (sport && typeof sport.slotLengthMinutes === 'number') return sport.slotLengthMinutes
  return settings.defaultSlotLengthMinutes
}

/**
 * Base price for a booking line: court wins, then sport. The sport
 * always carries one, so this never returns null in practice.
 */
export function resolveBasePrice({ court, sport }) {
  if (court && court.basePricePaise !== null && court.basePricePaise !== undefined) {
    return court.basePricePaise
  }
  return sport.basePricePaise
}

/**
 * Everything a court card needs, resolved top-down. `inherits*` flags
 * drive the "default" markers in the UI. `settings` carries the
 * global advance % and slot length.
 */
export function resolveCourtView({ court, sport, settings }) {
  const price = resolveBasePrice({ court, sport })
  const advance = resolveAdvancePercent({
    court,
    sport,
    settings: { defaultAdvancePercent: settings.advancePercent },
  })
  const slotLength = resolveSlotLengthMinutes({
    court,
    sport,
    settings: { defaultSlotLengthMinutes: settings.slotLengthMinutes },
  })
  return {
    price,
    advance,
    slotLength,
    inheritsPrice: court?.basePricePaise === null || court?.basePricePaise === undefined,
    inheritsAdvance: court?.advancePercent === null || court?.advancePercent === undefined,
    inheritsSlot: court?.slotLengthMinutes === null || court?.slotLengthMinutes === undefined,
  }
}

/** What a slot actually costs: per-slot override wins, else court base. */
export function effectiveSlotPrice({ slotPrice, court }) {
  if (slotPrice && typeof slotPrice.pricePaise === 'number') return slotPrice.pricePaise
  return court.basePricePaise
}

/**
 * Peak pricing standard (sport-level window + price, court-level
 * override). Courts with their own `peakPricePaise` use it; otherwise
 * the sport's price applies. A null window or price = no peak pricing.
 */
export function resolvePeakPrice({ court, sport }) {
  if (court && court.peakPricePaise !== null && court.peakPricePaise !== undefined) {
    const window =
      sport && sport.peakStart && sport.peakEnd ? { start: sport.peakStart, end: sport.peakEnd } : null
    return { window, pricePaise: court.peakPricePaise }
  }
  if (sport && sport.peakStart && sport.peakEnd && typeof sport.peakPricePaise === 'number') {
    return { window: { start: sport.peakStart, end: sport.peakEnd }, pricePaise: sport.peakPricePaise }
  }
  return { window: null, pricePaise: null }
}

/** True when an HH:MM slot falls inside the peak window (start inclusive). */
export function isPeakSlot({ slotStart, window }) {
  if (!window) return false
  return slotStart >= window.start && slotStart < window.end
}

/**
 * The price a booking line should charge, top-down:
 * per-slot override → peak rate (inside the window) → court base price.
 */
export function priceForSlot({ slotPrice, slotStart, court, sport }) {
  if (slotPrice && typeof slotPrice.pricePaise === 'number') return slotPrice.pricePaise
  const peak = resolvePeakPrice({ court, sport })
  if (peak.pricePaise !== null && isPeakSlot({ slotStart, window: peak.window })) return peak.pricePaise
  return resolveBasePrice({ court, sport })
}
