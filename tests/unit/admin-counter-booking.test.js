import { beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name) => (name === 'saif_access' ? { value: 'sess' } : undefined),
  }),
}))

// The Admin, not the Super-Admin: the counter and the pending list are
// the Admin's own tools (BRIEF 7.1).
vi.mock('@/lib/auth.js', () => ({
  sessionUser: async () => ({ user: { email: 'admin@saif', username: 'admin', id: 'a1' }, role: 'admin' }),
}))

vi.mock('@/lib/csrf.js', () => ({
  verifyCsrf: () => true,
}))

vi.mock('@/lib/unpaid.js', () => ({
  releaseUnpaidExpired: async () => 0,
}))

// Canned quote: free slots, no catalog needed.
vi.mock('@/lib/quote.js', () => ({
  quoteBooking: async ({ slots }) => ({
    lines: slots.map((s) => ({
      courtId: s.courtId,
      slotStart: s.slotStart,
      slotEnd: '08:00',
      pricePaise: 90000,
      advancePercent: 20,
    })),
    totalPaise: 90000 * slots.length,
  }),
}))

import { POST } from '@/app/api/super-admin/bookings/manual/route'
import { listOrdersForStaff } from '@/lib/order-list.js'
import { saveCounterRows } from '@/data/site'
import { bookings } from '@/data/mock/booking/bookings.js'
import { payments } from '@/data/mock/booking/payments.js'
import { extraCharges } from '@/data/mock/booking/extra-charges.js'
import { orders } from '@/data/mock/booking/orders.js'
import { ui } from '@/data/mock/ui.js'
import { uiSchema } from '@/data/schemas.js'

const SLOTS = [{ courtId: 'admin-court-1', slotStart: '07:00' }]

function post(body) {
  return POST(
    new Request('http://test/api/super-admin/bookings/manual', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  )
}

async function seedUnpaid(orderId, date, prefix, amountPaise = 50000) {
  await saveCounterRows(
    [
      {
        id: `${prefix}-b1`,
        userPhone: '+919000000555',
        customerName: 'Old Debt',
        sportSlug: 'cricket-football',
        date,
        courtId: `${prefix}-court-1`,
        slotStart: '07:00',
        slotEnd: '08:00',
        status: 'pending',
        amountPaise,
        advancePaise: 0,
        paidPaise: 0,
        paymentMode: 'advance',
        orderId,
        createdAt: '2099-01-10T10:00:00.000Z',
      },
    ],
    [],
  )
}

describe('Admin counter booking and the pending list', () => {
  beforeEach(() => {
    bookings.length = 0
    payments.length = 0
    extraCharges.length = 0
    orders.length = 0
  })

  it('books at the counter with extras, as the Admin', async () => {
    const res = await post({
      customerName: 'Ashfaq Khan',
      phone: '9000000001',
      sport: 'cricket-football',
      date: '2099-06-15',
      method: 'cash',
      key: 'admin-cart-1',
      slots: SLOTS,
      extras: [{ label: 'Borrowed Bat', amountPaise: 20000, paymentMode: 'cash' }],
    })
    expect(res.status).toBe(201)
    const data = await res.json()
    expect(data.bookingIds).toHaveLength(1)
    expect(data.extrasTotal).toBe(20000)
    // The extra rides the order as its own charge line, never inside the
    // slot figures.
    const order = orders.find((o) => o.id === data.orderId)
    expect(order?.amountPaise).toBe(90000)
    const charge = extraCharges.find((c) => c.orderId === data.orderId)
    expect(charge).toMatchObject({ label: 'Borrowed Bat', amountPaise: 20000, status: 'paid' })
  })

  it('keeps an unpaid booking from a past day in the pending list', async () => {
    await seedUnpaid('old-debt-order', '2099-01-10', 'old')
    // The week the board shows is empty - the debt is older.
    const week = await listOrdersForStaff({ from: '2099-02-01', to: '2099-02-07' })
    expect(week.items.map((o) => o.id)).not.toContain('old-debt-order')

    // The all-pending view reads the whole history, so it is there with
    // the money it still owes - no date moved.
    const all = await listOrdersForStaff({})
    const mine = all.items.find((o) => o.id === 'old-debt-order')
    expect(mine).toBeDefined()
    expect(mine?.status).toBe('pending')
    expect(mine?.due).toBe(50000)
    expect(mine?.date).toBe('2099-01-10')
  })

  it('names every word of the pending view in the CMS', () => {
    const parsed = uiSchema.parse(ui)
    const c = parsed.staff.adminOps
    expect(c.weekViewLabel).toBeTruthy()
    expect(c.pendingViewLabel).toBeTruthy()
    expect(c.pendingHeading).toBeTruthy()
    expect(c.pendingTitle).toBeTruthy()
    expect(c.pendingBody).toBeTruthy()
    expect(c.pendingRangeLabel).toBeTruthy()
    expect(c.pendingOrdersLabel).toBeTruthy()
    expect(c.pendingEmpty).toBeTruthy()
  })

  it('calls the ongoing tab "Ongoing" and names every slot state', () => {
    const parsed = uiSchema.parse(ui)
    // BRIEF 7.1 calls the Admin's first tab "Ongoing Orders" - not
    // "Active", which read wrong on a paid order.
    expect(parsed.staff.bookingsTabOngoingLabel).toBe('Ongoing')
    expect(parsed.staff.slotCancelledLabel).toBe('Cancelled')
    expect(parsed.staff.slotPastLabel).toBe('Past')
    expect(parsed.staff.manualBookedLabel).toBe('Booked')
  })
})
