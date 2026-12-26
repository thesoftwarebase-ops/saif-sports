import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getMockInbox, notifyBookingConfirmed, sendBookingConfirmation, sendOtp, verifyOtp } from '@/lib/notify.js'
import { integrationSettings } from '@/data/mock/integrations.js'
import { bookings } from '@/data/mock/booking/bookings.js'
import { payments } from '@/data/mock/booking/payments.js'
import { getMockAudit } from '@/lib/audit.js'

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
        playerName: 'Test Player',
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
    expect(entry.adminParams).toEqual({
      sport: 'badminton',
      date: '22 Nov 2026',
      time: '06:00 PM – 07:00 PM',
      amount: '₹900',
      paid: '₹900',
      playerName: 'Test Player',
      playerPhone: '',
      orderId: 'order_TEST1',
    })
    expect(entry.bookingId).toBe('bk-test-1')
  })
})

describe('live WhatsApp booking confirmations', () => {
  beforeEach(() => {
    integrationSettings.modes = { payments: 'mock', notifications: 'live', email: 'live' }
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

  it('adds the player name to the admin copy only', async () => {
    const calls = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url, init) => {
        calls.push(JSON.parse(init.body))
        return { ok: true, status: 200, json: async () => ({ messages: [{ id: `wamid.name-${calls.length}` }] }), text: async () => '' }
      }),
    )
    const res = await sendBookingConfirmation({
      playerPhone: '9876543210',
      adminPhone: '+919876543211',
      booking: {
        id: 'bk-live-name',
        playerName: 'Rahul',
        sportSlug: 'badminton',
        sportName: 'Badminton',
        date: '2026-12-05',
        slotStart: '18:00',
        slotEnd: '19:00',
        amountPaise: 90000,
        paidPaise: 90000,
        orderId: 'order_LIVE_NAME',
      },
    })
    expect(res.ok).toBe(true)
    expect(calls).toHaveLength(2)
    expect(calls[0].template.components[0].parameters.map((p) => p.text)).toEqual([
      'Badminton',
      '05 Dec 2026',
      '06:00 PM – 07:00 PM',
      '₹900',
      '₹900',
      'order_LIVE_NAME',
    ])
    expect(calls[1].template.name).toBe('saif_admin_alert')
    expect(calls[1].template.components[0].parameters.map((p) => p.text)).toEqual([
      'Badminton',
      '05 Dec 2026',
      '06:00 PM – 07:00 PM',
      '₹900',
      '₹900',
      'Rahul',
      '',
      'order_LIVE_NAME',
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

describe('OTP verification hardening', () => {
  function lastOtp(phone) {
    return [...getMockInbox()].reverse().find((e) => e.kind === 'otp' && e.to === phone)
  }

  it('accepts the right code once and consumes it', async () => {
    const phone = '+919900000011'
    const sent = await sendOtp(phone)
    expect(sent.ok).toBe(true)
    const entry = lastOtp(phone)
    expect(entry).toBeTruthy()
    expect(await verifyOtp(phone, entry.otp)).toEqual({ ok: true })
    expect(await verifyOtp(phone, entry.otp)).toEqual({ ok: false, reason: 'no-otp' })
  })

  it('locks the code after five wrong guesses', async () => {
    const phone = '+919900000012'
    const sent = await sendOtp(phone)
    expect(sent.ok).toBe(true)
    const entry = lastOtp(phone)
    expect(entry).toBeTruthy()
    const code = entry.otp
    const wrong = code === '000000' ? '111111' : '000000'
    for (let i = 0; i < 4; i += 1) {
      expect(await verifyOtp(phone, wrong)).toEqual({ ok: false, reason: 'mismatch' })
    }
    expect(await verifyOtp(phone, wrong)).toEqual({ ok: false, reason: 'attempts' })
    // Even the right code is dead once the attempt cap is hit.
    expect(await verifyOtp(phone, code)).toEqual({ ok: false, reason: 'no-otp' })
  })
})

describe('live WhatsApp OTP send failures', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    delete integrationSettings.modes
    integrationSettings.notifications = {}
  })

  function liveNotifications() {
    integrationSettings.modes = { payments: 'mock', notifications: 'live', email: 'live' }
    integrationSettings.notifications = {
      token: 'token',
      phoneId: 'phone_1',
      adminPhone: '+919876543211',
      otpTemplate: 'saif_otp',
      confirmationTemplate: 'saif_booking_confirmation',
      templateLanguage: 'en_US',
      otpExpiryMinutes: 10,
    }
  }

  function attemptedOtp(init) {
    return JSON.parse(init.body).template.components[0].parameters[0].text
  }

  it('sends the approved auth-template shape: 6-digit body + copy-code button param', async () => {
    liveNotifications()
    let sentBody = null
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url, init) => {
        sentBody = JSON.parse(init.body)
        return {
          ok: true,
          status: 200,
          json: async () => ({ messages: [{ id: 'wamid.otp-shape' }] }),
          text: async () => '',
        }
      }),
    )
    expect(await sendOtp('+919900000034')).toEqual({ ok: true, provider: 'whatsapp' })
    expect(sentBody).toMatchObject({
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: '+919900000034',
      type: 'template',
      template: {
        name: 'saif_otp',
        language: { code: 'en_US' },
      },
    })
    const components = sentBody.template.components
    expect(components).toHaveLength(2)
    expect(components[0].type).toBe('body')
    expect(components[0].parameters).toHaveLength(1)
    expect(components[0].parameters[0].type).toBe('text')
    expect(components[0].parameters[0].text).toMatch(/^\d{6}$/)
    expect(components[1]).toEqual({
      type: 'button',
      sub_type: 'url',
      index: '0',
      parameters: [{ type: 'text', text: components[0].parameters[0].text }],
    })
  })

  it('restores the previous valid code when a resend is explicitly rejected', async () => {
    liveNotifications()
    const phone = '+919900000031'
    const attempted = []
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url, init) => {
        attempted.push(attemptedOtp(init))
        const ok = attempted.length === 1
        return {
          ok,
          status: ok ? 200 : 400,
          json: async () =>
            ok
              ? { messages: [{ id: 'wamid.otp-1' }] }
              : { error: { code: 132000, message: 'rejected' } },
          text: async () => '',
        }
      }),
    )
    expect(await sendOtp(phone)).toEqual({ ok: true, provider: 'whatsapp' })
    expect(await sendOtp(phone)).toEqual({ ok: false, provider: 'whatsapp', reason: 'rejected-132000' })
    expect(attempted).toHaveLength(2)
    expect(await verifyOtp(phone, attempted[0])).toEqual({ ok: true })
    expect(await verifyOtp(phone, attempted[1])).toEqual({ ok: false, reason: 'no-otp' })
  })

  it('drops the unsent code when an initial live send is explicitly rejected', async () => {
    liveNotifications()
    const phone = '+919900000032'
    let attempted = null
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url, init) => {
        attempted = attemptedOtp(init)
        return {
          ok: false,
          status: 400,
          json: async () => ({ error: { code: 132001, message: 'bad template' } }),
          text: async () => '',
        }
      }),
    )
    expect(await sendOtp(phone)).toEqual({ ok: false, provider: 'whatsapp', reason: 'rejected-132001' })
    expect(attempted).toBeTruthy()
    expect(await verifyOtp(phone, attempted)).toEqual({ ok: false, reason: 'no-otp' })
  })

  it('keeps the new code when the provider request fails ambiguously', async () => {
    liveNotifications()
    const phone = '+919900000033'
    let attempted = null
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url, init) => {
        attempted = attemptedOtp(init)
        throw new Error('timeout')
      }),
    )
    expect(await sendOtp(phone)).toEqual({ ok: false, provider: 'whatsapp', reason: 'network' })
    expect(attempted).toBeTruthy()
    expect(await verifyOtp(phone, attempted)).toEqual({ ok: true })
  })
})

describe('notifyBookingConfirmed order matching', () => {
  const originalBookings = [...bookings]
  const originalPayments = [...payments]

  beforeEach(() => {
    integrationSettings.notifications = { adminPhone: '+919876543211' }
  })

  afterEach(() => {
    bookings.splice(0, bookings.length, ...originalBookings)
    payments.splice(0, payments.length, ...originalPayments)
    integrationSettings.notifications = {}
    delete integrationSettings.modes
  })

  function seedBooking(overrides) {
    const row = {
      userPhone: '+919876543210',
      customerName: 'Test Player',
      sportSlug: 'badminton',
      date: '2026-12-05',
      courtId: 'court-1',
      slotStart: '18:00',
      slotEnd: '19:00',
      status: 'pending',
      amountPaise: 90000,
      advancePaise: 45000,
      paidPaise: 45000,
      paymentMode: 'advance',
      createdAt: '2026-12-01T10:00:00.000Z',
      ...overrides,
    }
    bookings.push(row)
    return row
  }

  function seedPayment(overrides) {
    const row = {
      razorpayPaymentId: 'pay_MOCKTEST',
      amountPaise: 45000,
      currency: 'INR',
      status: 'captured',
      method: 'mock',
      createdAt: '2026-12-01T10:00:00.000Z',
      ...overrides,
    }
    payments.push(row)
    return row
  }

  it(
    'sends one confirmation per sale with every slot range and combined totals',
    { timeout: 30000 },
    async () => {
      const orderId = 'order_TEST_SALE_1'
      seedBooking({
        id: 'bk-test-sale-2',
        slotStart: '19:30',
        slotEnd: '20:30',
        amountPaise: 60000,
        advancePaise: 30000,
        paidPaise: 30000,
        orderId,
      })
      seedBooking({
        id: 'bk-test-sale-1',
        slotStart: '18:00',
        slotEnd: '19:00',
        amountPaise: 90000,
        advancePaise: 45000,
        paidPaise: 45000,
        orderId,
      })
      seedPayment({
        id: 'pay-test-sale-2',
        bookingId: 'bk-test-sale-2',
        orderId,
        amountPaise: 30000,
      })
      seedPayment({
        id: 'pay-test-sale-1',
        bookingId: 'bk-test-sale-1',
        orderId,
        amountPaise: 45000,
      })

      const before = getMockInbox().length
      const res = await notifyBookingConfirmed({ orderId })
      expect(res.ok).toBe(true)
      expect(res.results).toHaveLength(2)
      expect(res.results.every((r) => r.ok)).toBe(true)
      expect(getMockInbox().length).toBe(before + 1)
      const entry = getMockInbox()[getMockInbox().length - 1]
      expect(entry.kind).toBe('booking-confirmation')
      expect(entry.to).toEqual(['+919876543210', '+919876543211'])
      expect(entry.params).toEqual({
        sport: 'Shuttle / Badminton',
        date: '05 Dec 2026',
        time: '06:00 PM – 07:00 PM, 07:30 PM – 08:30 PM',
        amount: '₹1,500',
        paid: '₹750',
        orderId,
      })
      expect(entry.adminTemplate).toBe('saif_admin_alert')
      expect(entry.adminParams).toEqual({
        sport: 'Shuttle / Badminton',
        date: '05 Dec 2026',
        time: '06:00 PM – 07:00 PM, 07:30 PM – 08:30 PM',
        amount: '₹1,500',
        paid: '₹750',
        playerName: 'Test Player',
        playerPhone: '+919876543210',
        orderId,
      })
    },
  )

  it(
    'ignores top-up orders that reuse an existing booking',
    { timeout: 30000 },
    async () => {
      seedBooking({ id: 'bk-test-topup-1', orderId: 'order_TEST_SALE_2' })
      seedPayment({
        id: 'pay-test-topup-1',
        bookingId: 'bk-test-topup-1',
        orderId: 'order_TEST_TOPUP_1',
        amountPaise: 45000,
      })

      const inboxBefore = getMockInbox().length
      const auditBefore = getMockAudit().length
      const res = await notifyBookingConfirmed({ orderId: 'order_TEST_TOPUP_1' })
      expect(res).toMatchObject({ ok: false, attempts: 0, reason: 'not-booking-order' })
      expect(getMockInbox().length).toBe(inboxBefore)
      expect(getMockAudit().length).toBe(auditBefore)
    },
  )
})

describe('mock inbox production gating', () => {
  it('does not record entries when NODE_ENV is production', async () => {
    const before = getMockInbox().length
    const original = process.env.NODE_ENV
    process.env.NODE_ENV = 'production'
    try {
      const res = await sendBookingConfirmation({
        playerPhone: '+911111111111',
        adminPhone: '+912222222222',
        booking: {
          id: 'bk-prod-1',
          sportSlug: 'badminton',
          date: '2026-11-22',
          slotStart: '18:00',
          slotEnd: '19:00',
          amountPaise: 90000,
          paidPaise: 90000,
          orderId: 'order_PROD1',
        },
      })
      expect(res.ok).toBe(true)
    } finally {
      if (original === undefined) delete process.env.NODE_ENV
      else process.env.NODE_ENV = original
    }
    expect(getMockInbox().length).toBe(before)
  })
})
