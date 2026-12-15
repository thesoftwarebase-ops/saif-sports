import { BookingRoom } from '@/components/super-admin/booking-room'

export const dynamic = 'force-dynamic'

// One reservation room in the Admin console: player, slot, money, payments
// and extra charges. The same shared room the Super-Admin opens, with the
// Admin base path so its back and order links stay inside /admin.
export default async function AdminBookingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <BookingRoom bookingId={id} basePath="/admin" />
}
