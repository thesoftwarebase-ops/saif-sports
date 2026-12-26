import { afterEach, describe, expect, it, vi } from 'vitest'

process.env.DATA_PROVIDER = 'mock'

import { getRazorpayPayment } from '@/lib/payments.js'

function response(body, { ok = true, status = 200 } = {}) {
  return {
    ok,
    status,
    json: async () => body,
    text: async () => '',
  }
}

const VALID = {
  id: 'pay_1',
  order_id: 'order_1',
  amount: 50000,
  currency: 'INR',
  status: 'captured',
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('getRazorpayPayment', () => {
  it('fetches with basic auth, no-store cache and maps the payment', async () => {
    const fetchMock = vi.fn(async () => response(VALID))
    vi.stubGlobal('fetch', fetchMock)
    const result = await getRazorpayPayment({
      paymentId: 'pay_1',
      keyId: 'rzp_test_key',
      keySecret: 'secret_value',
    })
    expect(result).toEqual({
      id: 'pay_1',
      orderId: 'order_1',
      amountPaise: 50000,
      currency: 'INR',
      status: 'captured',
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0]
    expect(url).toBe('https://api.razorpay.com/v1/payments/pay_1')
    expect(init.headers.Authorization).toBe(
      `Basic ${Buffer.from('rzp_test_key:secret_value').toString('base64')}`,
    )
    expect(init.cache).toBe('no-store')
    expect(init.signal).toBeInstanceOf(AbortSignal)
  })

  it('encodes the payment id into the gateway URL', async () => {
    const fetchMock = vi.fn(async () => response({ ...VALID, id: 'pay/2' }))
    vi.stubGlobal('fetch', fetchMock)
    await getRazorpayPayment({
      paymentId: 'pay/2',
      keyId: 'rzp_test_key',
      keySecret: 'secret_value',
    })
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.razorpay.com/v1/payments/pay%2F2')
  })

  it('fails closed with provider-config when credentials or id are missing', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    for (const input of [
      { paymentId: '', keyId: 'k', keySecret: 's' },
      { paymentId: 'pay_1', keyId: '', keySecret: 's' },
      { paymentId: 'pay_1', keyId: 'k', keySecret: '' },
    ]) {
      await expect(getRazorpayPayment(input)).rejects.toMatchObject({
        code: 'provider-config',
        status: 502,
      })
    }
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('fails closed with provider-unreachable on network errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new Error('socket hang up')
      }),
    )
    await expect(
      getRazorpayPayment({ paymentId: 'pay_1', keyId: 'k', keySecret: 's' }),
    ).rejects.toMatchObject({ code: 'provider-unreachable', status: 502 })
  })

  it('fails closed with provider-http-<status> on non-ok responses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => response({ error: { code: 'BAD_REQUEST_ERROR' } }, { ok: false, status: 404 })),
    )
    await expect(
      getRazorpayPayment({ paymentId: 'pay_1', keyId: 'k', keySecret: 's' }),
    ).rejects.toMatchObject({ code: 'provider-http-404', status: 502 })
  })

  it('fails closed with provider-invalid on unreadable or malformed payloads', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => {
          throw new Error('bad json')
        },
      })),
    )
    await expect(
      getRazorpayPayment({ paymentId: 'pay_1', keyId: 'k', keySecret: 's' }),
    ).rejects.toMatchObject({ code: 'provider-invalid', status: 502 })

    const badPayloads = [
      null,
      'not-an-object',
      { ...VALID, id: 'pay_2' },
      { ...VALID, order_id: '' },
      { ...VALID, order_id: 123 },
      { ...VALID, amount: 0 },
      { ...VALID, amount: -5 },
      { ...VALID, amount: 100.5 },
      { ...VALID, amount: '50000' },
      { ...VALID, currency: '' },
      { ...VALID, currency: 1 },
      { ...VALID, status: '' },
      { ...VALID, status: 1 },
    ]
    for (const body of badPayloads) {
      vi.stubGlobal(
        'fetch',
        vi.fn(async () => response(body)),
      )
      await expect(
        getRazorpayPayment({ paymentId: 'pay_1', keyId: 'k', keySecret: 's' }),
      ).rejects.toMatchObject({ code: 'provider-invalid', status: 502 })
    }
  })
})
