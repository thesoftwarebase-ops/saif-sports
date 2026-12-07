import { describe, expect, it } from 'vitest'
import { orderStatus } from '@/lib/orders.js'
import { listOrdersForStaff } from '@/lib/order-list.js'
import { saveCounterRows } from '@/data/site'
import { extraCharges } from '@/data/mock/booking/extra-charges.js'

const paidSlot = { status: 'paid', amountPaise: 120000, paidPaise: 120000 }

describe('order status with open extra charges', () => {
  it('is paid when every slot is settled and nothing else is owed', () => {
    expect(orderStatus([paidSlot])).toBe('paid')
  })

  it('is pending while an extra charge is still open', () => {
    expect(orderStatus([paidSlot], true)).toBe('pending')
  })

  it('ignores charges once every slot is closed', () => {
    expect(orderStatus([{ status: 'cancelled', amountPaise: 120000, paidPaise: 120000 }], true)).toBe('cancelled')
  })
})

describe('staff list status with an open extra charge', () => {
  it('marks a paid order pending while its extra charge is open', async () => {
    const bookingId = 'bk-charge-1'
    const orderId = 'order-charge-1'
    await saveCounterRows(
      [
        {
          id: bookingId,
          userPhone: '+919000000555',
          customerName: 'Charge Tester',
          sportSlug: 'cricket-football',
          date: '2099-07-07',
          courtId: 'chg-court-1',
          slotStart: '07:00',
          slotEnd: '08:00',
          status: 'paid',
          amountPaise: 120000,
          advancePaise: 120000,
          paidPaise: 120000,
          paymentMode: 'full',
          orderId,
          createdAt: '2099-07-01T10:00:00.000Z',
        },
      ],
      [
        {
          id: 'pay-charge-1',
          bookingId,
          orderId,
          razorpayPaymentId: 'pay_CHARGE1',
          amountPaise: 120000,
          currency: 'INR',
          status: 'captured',
          method: 'cash',
          createdAt: '2099-07-01T10:00:00.000Z',
        },
      ],
    )
    extraCharges.push({
      id: 'xc-charge-1',
      bookingId,
      label: 'He Broke Bat',
      amountPaise: 50000,
      recordedBy: 'admin-1',
      paymentMode: 'pending',
      status: 'pending',
      createdAt: '2099-07-02T10:00:00.000Z',
    })

    const { items } = await listOrdersForStaff({ date: '2099-07-07' })
    const order = items.find((o) => o.id === orderId)
    expect(order).toBeDefined()
    expect(order.status).toBe('pending')
    expect(order.due).toBe(50000)

    // Settling the charge clears the pending state again.
    const charge = extraCharges.find((c) => c.id === 'xc-charge-1')
    charge.status = 'paid'
    const after = await listOrdersForStaff({ date: '2099-07-07' })
    expect(after.items.find((o) => o.id === orderId).status).toBe('paid')
    extraCharges.splice(
      extraCharges.findIndex((c) => c.id === 'xc-charge-1'),
      1,
    )
  })
})
