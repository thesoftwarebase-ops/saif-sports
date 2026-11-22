// Mock bookings. Shape mirrors the `bookings` collection.
// Walk-ins carry customerName + userPhone with no user account.
// Empty alongside the mock courts (legacy ids retired — see
// mock/catalog/courts.js): no stale court id can leak into the app.

/**
 * @type {Array<{ id: string, userPhone: string, customerName: string, sportSlug: string, date: string, courtId: string, slotStart: string, slotEnd: string, status: string, amountPaise: number, advancePaise: number, paidPaise: number, paymentMode: string, unpaidExpiresAt?: string, createdAt: string }>}
 */
export const bookings = []
