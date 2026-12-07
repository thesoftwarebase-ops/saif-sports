import { OrderRoom } from '@/components/super-admin/order-room'

export const dynamic = 'force-dynamic'

// Admin order room - the Super-Admin order screen, mounted on the Admin
// console URL so the Admin never leaves /admin.
export default async function AdminOrderPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params
  return <OrderRoom orderId={orderId} basePath="/admin" />
}
