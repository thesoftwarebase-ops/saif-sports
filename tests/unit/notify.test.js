import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getMockInbox, notifyBookingConfirmed, sendBookingConfirmation } from '@/lib/notify.js'
import { integrationSettings } from '@/data/mock/integrations.js'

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
    expect(entry.params).toMatchObject({
      sport: 'badminton',
      date: '22 Nov 2026',
      time: '06:00 PM – 07:00 PM',
      amount: '₹900',
      paid: '₹900',
      orderId: 'order_TEST1',
    })
    expect(entry.bookingId).toBe('bk-test-1')
  })
})

describe('live WhatsApp booking confirmations', () => {
  beforeEach(() => {
    integrationSettings.modes = { payments: 'mock', notifications: 'live', media: 'live', email: 'live' }
    integrationSettings.notifications = {
      token: 'token',
      phoneId: 'phone_1',
      adminPhone: '+919876543211',
      otpTemplate: 'saif_otp',
      confirmationTemplate: 'saif_booking_confirmation',
      templateLanguage: 'en_IN',
      otpExpiryMinutes: 10,
    }
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    delete integrationSettings.modes
    integrationSettings.notifications = {}
  })

  it('sends both recipients with normalized numbers, language and formatted params', async () => {
    const calls = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url, init) => {
        calls.push(JSON.parse(init.body))
        return { ok: true, status: 200, json: async () => ({ messages: [{ id: `wamid.${calls.length}` }] }), text: async () => '' }
      }),
    )
    const res = await sendBookingConfirmation({
      playerPhone: '9876543210',
      adminPhone: '+919876543211',
      booking: {
        id: 'bk-live-1',
        sportSlug: 'badminton',
        sportName: 'Badminton',
        date: '2026-12-05',
        slotStart: '18:00',
        slotEnd: '19:00',
        amountPaise: 90000,
        paidPaise: 90000,
        orderId: 'order_LIVE1',
      },
    })
    expect(res.ok).toBe(true)
    expect(res.results).toHaveLength(2)
    expect(calls).toHaveLength(2)
    expect(calls[0]).toMatchObject({
      messaging_product: 'whatsapp',
      to: '+919876543210',
      type: 'template',
      template: {
        name: 'saif_booking_confirmation',
        language: { code: 'en_IN' },
      },
    })
    expect(calls[1].to).toBe('+919876543211')
    expect(calls[0].template.components[0].parameters.map((p) => p.text)).toEqual([
      'Badminton',
      '05 Dec 2026',
      '06:00 PM – 07:00 PM',
      '₹900',
      '₹900',
      'order_LIVE1',
    ])
  })

  it('still sends the player when the admin number is missing', async () => {
    integrationSettings.notifications.adminPhone = ''
    const calls = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url, init) => {
        calls.push(JSON.parse(init.body))
        return { ok: true, status: 200, json: async () => ({ messages: [{ id: 'wamid.only-player' }] }), text: async () => '' }
      }),
    )
    const res = await sendBookingConfirmation({
      playerPhone: '+919876543210',
      adminPhone: null,
      booking: { id: 'bk-live-2', sportSlug: 'badminton', date: '2026-12-05', slotStart: '18:00', slotEnd: '19:00', amountPaise: 90000, paidPaise: 90000, orderId: 'order_LIVE2' },
    })
    expect(res.ok).toBe(true)
    expect(calls).toHaveLength(1)
    expect(calls[0].to).toBe('+919876543210')
  })

  it('retries only the failed recipient and reports partial delivery', async () => {
    const calls = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url, init) => {
        const body = JSON.parse(init.body)
        calls.push(body)
        if (body.to === '+919876543211') {
          return { ok: false, status: 400, json: async () => ({ error: { code: 132000, message: 'template mismatch' } }), text: async () => '' }
        }
        return { ok: true, status: 200, json: async () => ({ messages: [{ id: 'wamid.player' }] }), text: async () => '' }
      }),
    )
    const res = await sendBookingConfirmation({
      playerPhone: '+919876543210',
      adminPhone: '+919876543211',
      booking: { id: 'bk-live-3', sportSlug: 'badminton', date: '2026-12-05', slotStart: '18:00', slotEnd: '19:00', amountPaise: 90000, paidPaise: 90000, orderId: 'order_LIVE3' },
    })
    expect(res.ok).toBe(false)
    expect(res.results.map((r) => ({ role: r.role, ok: r.ok, attempts: r.attempts }))).toEqual([
      { role: 'player', ok: true, attempts: 1 },
      { role: 'admin', ok: false, attempts: 1 },
    ])
    expect(calls).toHaveLength(2)
  })
})

describe('notifyBookingConfirmed', () => {
  it('returns no-order for unknown orders without throwing', { timeout: 30000 }, async () => {
    const res = await notifyBookingConfirmed({ orderId: 'order_MISSING' })
    expect(res.ok).toBe(false)
    expect(res.reason).toBe('no-order')
  })
})
