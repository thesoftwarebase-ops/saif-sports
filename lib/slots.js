/*
 * Derived slots (pure — safe to import anywhere, including tests).
 * A slot list is never stored: opening hours ÷ slot length gives the
 * slots for the day. Per-slot price rows only override the price.
 */

function toMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + m
}

function toHHMM(mins) {
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

function isHHMM(v) {
  return typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)
}

/**
 * Slots for one day: every `slotLengthMinutes` block from `open`
 * (inclusive) that ends at or before `close`.
 * Returns [{ start: 'HH:MM', end: 'HH:MM' }].
 */
export function buildSlots({ open, close, slotLengthMinutes }) {
  if (!isHHMM(open) || !isHHMM(close)) throw new Error('open and close must be HH:MM')
  if (!Number.isInteger(slotLengthMinutes) || slotLengthMinutes < 15 || slotLengthMinutes > 240) {
    throw new Error('slotLengthMinutes must be 15 to 240')
  }
  const openMin = toMinutes(open)
  const closeMin = toMinutes(close)
  if (openMin >= closeMin) throw new Error('open must be before close')
  const out = []
  for (let s = openMin; s + slotLengthMinutes <= closeMin; s += slotLengthMinutes) {
    out.push({ start: toHHMM(s), end: toHHMM(s + slotLengthMinutes) })
  }
  return out
}
