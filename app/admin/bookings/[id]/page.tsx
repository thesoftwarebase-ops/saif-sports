import { BookingRoom } from '@/components/super-admin/booking-room'

export const dynamic = 'force-dynamic'

// One reservation room for the Admin console: player, slot, money, payments
// and extra charges.
export default async function AdminBookingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <BookingRoom bookingId={id} basePath="/admin" />
}
