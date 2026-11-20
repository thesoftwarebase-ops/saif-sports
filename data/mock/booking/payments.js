// Mock payments. Shape mirrors the `payments` collection.
// All amounts in paise (integer).

export const payments = [
  {
    id: 'pay-demo-1',
    bookingId: 'bk-demo-1',
    orderId: 'order_MOCK000000000001',
    razorpayPaymentId: 'pay_MOCK000000000001',
    amountPaise: 100000,
    currency: 'INR',
    status: 'captured',
    method: 'upi',
    createdAt: '2026-11-10T12:01:00.000Z',
  },
  {
    id: 'pay-demo-2',
    bookingId: 'bk-demo-2',
    orderId: 'order_MOCK000000000002',
    razorpayPaymentId: 'pay_MOCK000000000002',
    amountPaise: 17500,
    currency: 'INR',
    status: 'captured',
    method: 'card',
    createdAt: '2026-11-10T13:01:00.000Z',
  },
]
