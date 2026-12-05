// Mock booking intents. Shape mirrors the `bookingIntents` collection.
// A reserve (holds + order, no booking rows yet) banks what the player
// picked; the first confirmed capture turns it into real bookings.
// Abandoned reserves leave only expiring holds — never booking rows.

/**
 * @type {Array<{ orderId: string, userPhone: string, customerName: string, sportSlug: string, date: string, mode: string, lines: Array<{ courtId: string, slotStart: string, slotEnd: string, pricePaise: number, advancePaise: number }>, unpaidExpiresAt?: string, abandonedAt?: string, abandonedReason?: string, createdAt: string }>}
 */
export const intents = []
