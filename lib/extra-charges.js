/*
 * The counter's extra-charge rows, built in exactly the shape the staff
 * extra-charge form already writes for a through-app order:
 *
 *   charge:  orderId + first slot, label, amount, who recorded it,
 *            paymentMode (pending | cash | online), status, ISO time.
 *   payment: only for cash/online — a captured row with chargeId, the
 *            same method, no orderId (this is the existing settled-charge
 *            shape, not a second sale payment).
 *
 * Pure builder: the manual route feeds it ids/timestamps and writes the
 * docs through the doorway, so a counter extra and an app-order extra are
 * the same data.
 */

import crypto from 'node:crypto'

export const EXTRA_PAYMENT_MODES = ['pending', 'cash', 'online']

export function extraChargeStatus(paymentMode) {
  return paymentMode === 'pending' ? 'pending' : 'paid'
}

export function buildExtraChargeRows({
  id,
  paymentId,
  bookingId,
  orderId,
  label,
  amountPaise,
  paymentMode,
  recordedBy,
  createdAt,
}) {
  const charge = {
    id,
    bookingId,
    ...(orderId ? { orderId } : {}),
    label,
    amountPaise,
    recordedBy,
    paymentMode,
    status: extraChargeStatus(paymentMode),
    createdAt,
  }
  let payment = null
  if (paymentMode !== 'pending') {
    const tag = paymentMode === 'cash' ? 'cash' : 'manual'
    payment = {
      id: paymentId,
      bookingId,
      chargeId: id,
      razorpayPaymentId: `${tag}_MOCK${crypto.randomBytes(8).toString('hex').toUpperCase()}`,
      amountPaise,
      currency: 'INR',
      status: 'captured',
      method: paymentMode,
      createdAt,
    }
  }
  return { charge, payment }
}
