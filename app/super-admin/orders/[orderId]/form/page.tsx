import { OrderForm } from '@/components/super-admin/order-form'

export const dynamic = 'force-dynamic'

// The booking form of one order: extra charges, manual payment, cancel and
// refund-done for the whole sale.
export default async function SuperAdminOrderFormPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params
  return <OrderForm orderId={orderId} basePath="/super-admin" />
}
