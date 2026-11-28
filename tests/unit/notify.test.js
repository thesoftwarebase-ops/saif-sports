import { describe, expect, it } from 'vitest'
import { getMockInbox, notifyBookingConfirmed, sendBookingConfirmation } from '@/lib/notify.js'

/**
 * Booking confirmations: template-shaped entries to player + admin.
 * notifyBookingConfirmed resolves the order and never throws —
 * unknown orders and missing numbers return a reason, not an error.
 */
describe('sendBookingConfirmation', () => {
  it('records a template-shaped entry for both recipients', async () => {
    const before = getMockInbox().length
    const res = await sendBookingConfirmation({
      playerPhone: '+911111111111',
      adminPhone: '+912222222222',
      booking: {
        id: 'bk-test-1',
        sportSlug: 'badminton',
        date: '2026-11-22',
        slotStart: '18:00',
        slotEnd: '19:00',
        amountPaise: 90000,
        paidPaise: 90000,
        orderId: 'order_TEST1',
      },
    })
    expect(res.ok).toBe(true)
    const entry = getMockInbox()[getMockInbox().length - 1]
    expect(getMockInbox().length).toBe(before + 1)
    expect(entry.kind).toBe('booking-confirmation')
    expect(entry.to).toEqual(['+911111111111', '+912222222222'])
    expect(typeof entry.template).toBe('string')
    expect(entry.params).toMatchObject({ sport: 'badminton', date: '2026-11-22', orderId: 'order_TEST1' })
    expect(entry.bookingId).toBe('bk-test-1')
  })
})

describe('notifyBookingConfirmed', () => {
  it('returns no-order for unknown orders without throwing', { timeout: 30000 }, async () => {
    const res = await notifyBookingConfirmed({ orderId: 'order_MISSING' })
    expect(res.ok).toBe(false)
    expect(res.reason).toBe('no-order')
  })
})
