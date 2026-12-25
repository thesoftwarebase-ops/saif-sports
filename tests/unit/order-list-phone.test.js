import { beforeEach, describe, expect, it } from 'vitest'
import { listOrdersForStaff } from '@/lib/order-list.js'
import { getBookingsPage, saveCounterRows } from '@/data/site'
import { bookings } from '@/data/mock/booking/bookings.js'
import { payments } from '@/data/mock/booking/payments.js'
import { extraCharges } from '@/data/mock/booking/extra-charges.js'
import { orders } from '@/data/mock/booking/orders.js'

function seed(id, phone, orderId, date = '2099-09-01') {
  return {
    id,
    userPhone: phone,
    customerName: `Player ${id}`,
    sportSlug: 'cricket-football',
    date,
    courtId: 'phone-court-1',
    slotStart: '07:00',
    slotEnd: '08:00',
    status: 'pending',
    amountPaise: 100000,
    advancePaise: 0,
    paidPaise: 0,
    paymentMode: 'advance',
    orderId,
    createdAt: '2099-08-20T10:00:00.000Z',
  }
}

describe('order list phone lookup', () => {
  beforeEach(() => {
    bookings.length = 0
    payments.length = 0
    extraCharges.length = 0
    orders.length = 0
  })

  it('matches exact legacy phone shapes without a substring regex', async () => {
    await saveCounterRows(
      [
        seed('ph-1', '+919000000111', 'ph-order-1'),
        seed('ph-2', '9000000111', 'ph-order-2'),
        seed('ph-3', '+919000000222', 'ph-order-3'),
      ],
      [],
    )

    const player = await listOrdersForStaff({ phone: '+919000000111', player: true })
    expect(player.items.map((o) => o.id).sort()).toEqual(['ph-order-1', 'ph-order-2'])

    const exact = await getBookingsPage({
      statuses: ['pending'],
      phones: ['+919000000111', '9000000111'],
      limit: 10,
    })
    expect(exact.items.map((b) => b.id).sort()).toEqual(['ph-1', 'ph-2'])

    // Staff search still accepts any run of digits for partial numbers.
    const staff = await listOrdersForStaff({ term: '0111' })
    expect(staff.items.map((o) => o.id).sort()).toEqual(['ph-order-1', 'ph-order-2'])
  })

  it('returns no orders when a phone filter has no matchable shapes', async () => {
    await saveCounterRows(
      [
        seed('ph-short-1', '+919000000111', 'ph-short-order-1'),
        seed('ph-short-2', '+919000000222', 'ph-short-order-2'),
      ],
      [],
    )

    for (const phone of ['12345', 'not-a-phone', '+91 12']) {
      const res = await listOrdersForStaff({ phone, player: true })
      expect(res).toEqual({
        items: [],
        ongoingCount: 0,
        completedCount: 0,
        statusCounts: { all: 0, ongoing: 0, paid: 0, pending: 0, cancelled: 0, refundDone: 0, completed: 0 },
        truncated: false,
      })
    }

    // A blank phone filter is still "no filter" (staff-wide list).
    const all = await listOrdersForStaff({ phone: '   ' })
    expect(all.items).toHaveLength(2)
  })
})
