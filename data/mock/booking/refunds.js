// Mock refunds. Shape mirrors the `refunds` collection.
// One row per booking: money the staff handed back by hand (cash/GPay)
// after a Refund-done marking. History is permanent — reverts never
// delete these rows.

/**
 * @type {Array<{ id: string, bookingId: string, amountPaise: number, method: string, note: string, recordedBy: string, createdAt: string }>}
 */
export const refunds = []
