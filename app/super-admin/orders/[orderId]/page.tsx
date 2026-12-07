import { OrderRoom } from '@/components/super-admin/order-room'

export const dynamic = 'force-dynamic'

// Staff order room (Super-Admin URL). The room itself lives in the shared
// component so the Admin console renders the identical screen.
export default async function SuperAdminOrderPage({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params
  return <OrderRoom orderId={orderId} basePath="/super-admin" />
}
