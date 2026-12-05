import 'server-only'

/*
 * Unpaid-booking expiry (server-only — never import from client code).
 *
 * Bookings are born unpaid (paid 0, money settles after). A failed
 * capture cancels them — but an abandoned sheet produces no failure,
 * so the slot would stay blocked forever. Any pending booking with
 * nothing paid whose deadline has passed is cancelled instead: the
 * slot goes free and the player books fresh. Partial payers are never
 * touched — their balance stays payable with no deadline.
 *
 * The deadline rides on each booking (`unpaidExpiresAt`, stamped at
 * creation from settings). Rows predating the stamp fall back to
 * `createdAt`. Called at the top of the booking, balance, and
 * availability routes so no cron is needed.
 */

export function unpaidWindowMs(settings) {
  const mins = Number(settings?.unpaidExpiryMinutes ?? 30)
  return (Number.isFinite(mins) ? Math.min(180, Math.max(5, mins)) : 30) * 60000
}

export async function releaseUnpaidExpired() {
  const now = new Date()
  try {
    if (process.env.DATA_PROVIDER !== 'atlas') {
      const { getSettings } = await import('@/data/site')
      const settings = await getSettings()
      const windowMs = unpaidWindowMs(settings)
      const { bookings } = await import('@/data/mock/booking/bookings.js')
      let released = 0
      for (const b of bookings) {
        if (b.status !== 'pending' || (b.paidPaise ?? 0) !== 0) continue
        const deadline = typeof b.unpaidExpiresAt === 'string' ? b.unpaidExpiresAt : null
        const born = typeof b.createdAt === 'string' ? b.createdAt : null
        const expired = deadline
          ? deadline <= now.toISOString()
          : born !== null && born <= new Date(now.getTime() - windowMs).toISOString()
        if (!expired) continue
        b.status = 'cancelled'
        released += 1
      }
      // A Checkout that was closed without a cancel call leaves the
      // intent behind. After the hold plus a short webhook grace, mark it
      // abandoned so a very late capture is refunded instead of booked.
      const { intents } = await import('@/data/mock/booking/intents.js')
      const staleBefore = new Date(now.getTime() - 2 * 60000).toISOString()
      for (const intent of intents) {
        const deadline = typeof intent.unpaidExpiresAt === 'string' ? intent.unpaidExpiresAt : null
        if (!deadline || deadline > staleBefore) continue
        const rec = /** @type {Record<string, unknown>} */ (intent)
        if (rec.abandonedAt) continue
        rec.abandonedAt = now.toISOString()
        rec.abandonedReason = 'expired'
      }
      return released
    }
    const { getDb } = await import('@/lib/db')
    const { getSettings } = await import('@/data/site')
    const db = await getDb()
    const settings = await getSettings()
    const windowMs = unpaidWindowMs(settings)
    const res = await db.collection('bookings').updateMany(
      {
        status: 'pending',
        paidPaise: 0,
        $or: [
          { unpaidExpiresAt: { $lt: now } },
          {
            unpaidExpiresAt: { $exists: false },
            createdAt: { $lt: new Date(now.getTime() - windowMs).toISOString() },
          },
        ],
      },
      { $set: { status: 'cancelled' } },
    )
    const released = res.modifiedCount ?? 0
    if (released > 0) {
      const { logAudit } = await import('@/lib/audit.js')
      await logAudit({ actor: 'system', action: 'booking.unpaid-expired', target: `${released}` })
    }
    // Checkout dismissals that never reached /api/payments/cancel leave
    // an intent and its hold behind. After the hold plus a short webhook
    // grace, mark the intent abandoned (so a very late capture is
    // refunded, never booked) and drop the expired holds.
    const staleBefore = new Date(now.getTime() - 2 * 60000)
    await db.collection('bookingIntents').updateMany(
      { unpaidExpiresAt: { $lt: staleBefore }, abandonedAt: { $exists: false } },
      { $set: { abandonedAt: now, abandonedReason: 'expired' } },
    ).catch(() => null)
    await db.collection('slotHolds').deleteMany({ expiresAt: { $lt: now } }).catch(() => null)
    // Keep abandoned intents long enough to catch a late capture, then
    // let them go; an even later capture is caught by the orphan guard.
    await db.collection('bookingIntents').deleteMany({
      abandonedAt: { $lt: new Date(now.getTime() - 7 * 24 * 3600 * 1000) },
    }).catch(() => null)
    return released
  } catch {
    // Expiry is hygiene, never the request itself — a miss just means
    // the next request releases them instead.
    return 0
  }
}
