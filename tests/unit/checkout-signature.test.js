import crypto from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { verifyCheckoutSignature } from '@/lib/payments.js'

const SECRET = 'test_key_secret'
const ORDER = 'order_CHECKOUT1'
const PAYMENT = 'pay_CHECKOUT1'

function sign(orderId, paymentId, secret = SECRET) {
  return crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex')
}

describe('Razorpay checkout signature', () => {
  it('accepts the HMAC of order_id|payment_id with the key secret', () => {
    expect(
      verifyCheckoutSignature({
        orderId: ORDER,
        paymentId: PAYMENT,
        signature: sign(ORDER, PAYMENT),
        secret: SECRET,
      }),
    ).toBe(true)
  })

  it('rejects a signature for another order or payment', () => {
    expect(
      verifyCheckoutSignature({
        orderId: ORDER,
        paymentId: PAYMENT,
        signature: sign('order_OTHER', PAYMENT),
        secret: SECRET,
      }),
    ).toBe(false)
    expect(
      verifyCheckoutSignature({
        orderId: ORDER,
        paymentId: PAYMENT,
        signature: sign(ORDER, 'pay_OTHER'),
        secret: SECRET,
      }),
    ).toBe(false)
  })

  it('fails closed when the secret or a field is missing', () => {
    expect(verifyCheckoutSignature({ orderId: ORDER, paymentId: PAYMENT, signature: sign(ORDER, PAYMENT) })).toBe(false)
    expect(verifyCheckoutSignature({ orderId: '', paymentId: PAYMENT, signature: sign('', PAYMENT), secret: SECRET })).toBe(
      false,
    )
    expect(verifyCheckoutSignature({ orderId: ORDER, paymentId: PAYMENT, signature: '', secret: SECRET })).toBe(false)
  })
})
