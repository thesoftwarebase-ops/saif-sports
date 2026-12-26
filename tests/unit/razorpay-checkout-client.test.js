import { afterEach, describe, expect, it } from 'vitest'
import { openRazorpayCheckout } from '@/components/lib/razorpay-checkout'

/**
 * Razorpay Checkout client options. Test keys keep UPI visible on desktop
 * (UPI QR is the only desktop UPI flow; test-mode QR is unscannable, but
 * the UPI option and UPI ID entry remain usable).
 */
describe('openRazorpayCheckout', () => {
  const originalWindow = globalThis.window

  afterEach(() => {
    if (originalWindow === undefined) delete globalThis.window
    else globalThis.window = originalWindow
  })

  function stubRazorpay() {
    const calls = { options: null, opened: 0, closed: 0 }
    class FakeRazorpay {
      constructor(options) {
        calls.options = options
      }
      open() {
        calls.opened += 1
      }
      close() {
        calls.closed += 1
      }
      on() {}
    }
    globalThis.window = {
      Razorpay: FakeRazorpay,
      location: { origin: 'http://localhost:3000' },
    }
    return calls
  }

  it('keeps UPI visible on desktop for test keys', async () => {
    const calls = stubRazorpay()
    const handle = await openRazorpayCheckout({
      keyId: 'rzp_test_abc123',
      brandName: 'Saif Sports',
      order: { id: 'order_1', amount: 90000, currency: 'INR' },
      onSuccess: () => {},
    })
    expect(calls.options.key).toBe('rzp_test_abc123')
    expect(calls.options.config).toBeUndefined()
    expect(calls.opened).toBe(1)
    expect(handle).toBeTruthy()
    handle.close()
    expect(calls.closed).toBe(1)
  })

  it('does not hide UPI for live keys either', async () => {
    const calls = stubRazorpay()
    await openRazorpayCheckout({
      keyId: 'rzp_live_abc123',
      brandName: 'Saif Sports',
      order: { id: 'order_2', amount: 90000, currency: 'INR' },
      onSuccess: () => {},
    })
    expect(calls.options.config).toBeUndefined()
  })
})
