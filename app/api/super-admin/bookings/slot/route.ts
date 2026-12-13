import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'

/*
 * One booked slot's order — super-admin only, read-only.
 *
 * GET /api/super-admin/bookings/slot?date=&court=&start=
 *   → { ok, order } where order is the staff order row (player, money,
 *   slots, extras) that holds this court's block, or null when the
 *   block has no live booking.
 *
 * The popup on the sport and court pages reads this. Nothing is written.
 */

async function staffSession() {
  const jar = await cookies()
  const { sessionUser } = await import('@/lib/auth.js')
  const session = await sessionUser(jar.get('saif_access')?.value)
  if (!session || session.role !== 'super-admin') return null
  return session
}

export async function GET(request: Request) {
  const session = await staffSession()
  if (!session) return NextResponse.json({ ok: false, code: 'unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const date = searchParams.get('date') ?? ''
  const court = searchParams.get('court') ?? ''
  const start = searchParams.get('start') ?? ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !court || !/^([01]\d|2[0-3]):[0-5]\d$/.test(start)) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  try {
    const { listOrdersForStaff } = await import('@/lib/order-list.js')
    // The player view carries each slot's court and time, which is how
    // the tapped block finds its sale.
    const { items } = await listOrdersForStaff({ date, player: true })
    const order =
      items.find((o) =>
        (o.slotDetails ?? []).some(
          (s: { courtId: string; slotStart: string; status: string }) =>
            s.courtId === court && s.slotStart === start && (s.status === 'pending' || s.status === 'paid'),
        ),
      ) ?? null
    return NextResponse.json({ ok: true, order }, { status: 200 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
