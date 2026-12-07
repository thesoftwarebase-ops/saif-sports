import { describe, expect, it } from 'vitest'
import { listOrdersForStaff } from '@/lib/order-list.js'
import { saveCounterRows } from '@/data/site'
import { ui } from '@/data/mock/ui.js'
import { uiSchema } from '@/data/schemas.js'

async function seedOrder(orderId, date, prefix) {
  await saveCounterRows(
    [
      {
        id: `${prefix}-b1`,
        userPhone: '+919000000123',
        customerName: 'Week Tester',
        sportSlug: 'cricket-football',
        date,
        courtId: `${prefix}-court-1`,
        slotStart: '07:00',
        slotEnd: '08:00',
        status: 'paid',
        amountPaise: 50000,
        advancePaise: 50000,
        paidPaise: 50000,
        paymentMode: 'full',
        orderId,
        createdAt: '2099-05-01T10:00:00.000Z',
      },
    ],
    [
      {
        id: `${prefix}-p1`,
        bookingId: `${prefix}-b1`,
        orderId,
        razorpayPaymentId: `pay_${prefix.toUpperCase()}`,
        amountPaise: 50000,
        currency: 'INR',
        status: 'captured',
        method: 'cash',
        createdAt: '2099-05-01T10:00:00.000Z',
      },
    ],
  )
}

describe('Admin dashboard', () => {
  it('lists only the orders inside the requested week', async () => {
    await seedOrder('ord-week-in', '2099-05-10', 'win')
    await seedOrder('ord-week-out', '2099-06-20', 'wout')
    const { items } = await listOrdersForStaff({ from: '2099-05-08', to: '2099-05-14' })
    expect(items.map((o) => o.id)).toEqual(['ord-week-in'])
  })

  it('gives the Admin exactly the three pages the brief asks for', () => {
    const parsed = uiSchema.parse(ui)
    const adminTabs = parsed.staffTabs.filter((t) => t.adminOnly)
    // BRIEF 7.1: ongoing orders / pending payments, weekly calendar, profile.
    expect(adminTabs.map((t) => t.href)).toEqual(['/admin/bookings', '/admin/calendar', '/admin/profile'])
    for (const href of ['/super-admin/money', '/super-admin/sports', '/super-admin/settings']) {
      expect(parsed.staffTabs.find((t) => t.href === href)?.superOnly).toBe(true)
    }
  })

  it('keeps every Admin console word inside the schema', () => {
    const parsed = uiSchema.parse(ui)
    expect(parsed.staff.adminOps.calendarHeading).toBeTruthy()
    expect(parsed.staff.adminOps.newBookingLabel).toBeTruthy()
    expect(parsed.staff.adminOps.bookingsHeading).toBe('Bookings')
    expect(parsed.staff.adminProfile.securityHeading).toBeTruthy()
  })

  it('names the Admin entry page Bookings in the sidebar', () => {
    const parsed = uiSchema.parse(ui)
    expect(parsed.staffTabs.find((t) => t.href === '/admin/bookings')?.label).toBe('Bookings')
  })
})
