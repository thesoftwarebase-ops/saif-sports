/*
 * Venue clock. The turf is in Thanjavur, so every slot/date decision must
 * use Asia/Kolkata — never the server's timezone (Vercel runs UTC) and
 * never the visitor's device timezone. Pure and safe on the client too.
 */

export const VENUE_TIME_ZONE = 'Asia/Kolkata'

const dayFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: VENUE_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

const timeFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: VENUE_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

function part(parts, type) {
  return parts.find((p) => p.type === type)?.value ?? ''
}

export function venueToday(now = new Date()) {
  const parts = dayFmt.formatToParts(now)
  return `${part(parts, 'year')}-${part(parts, 'month')}-${part(parts, 'day')}`
}

export function venueMinutes(now = new Date()) {
  const parts = timeFmt.formatToParts(now)
  return Number(part(parts, 'hour')) * 60 + Number(part(parts, 'minute'))
}

export function addDays(date, n) {
  const [y, m, d] = String(date).split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1, d + n))
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`
}

export function slotMinutes(slotStart) {
  const [h, m] = String(slotStart).split(':').map(Number)
  return h * 60 + m
}

/**
 * A same-day slot is gone once its start minute is reached. At 09:59 the
 * 10:00 slot is still bookable; at 10:00 it is elapsed. Different dates are
 * never elapsed.
 */
export function isSlotElapsed(date, slotStart, now = new Date()) {
  return date === venueToday(now) && slotMinutes(slotStart) <= venueMinutes(now)
}
