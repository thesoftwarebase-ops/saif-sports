import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'

/*
 * POST /api/super-admin/bookings/restore-order — bring a cancelled sale
 * back in one action.
 *
 * Every cancelled slot of the order is re-checked on its own through
 * the SAME quoter a fresh booking uses (taken / shut / elapsed / off
 * grid), then restored to the status its money earns (paid in full →
 * paid, else pending) and its cancel reason is cleared. Slots that are
 * no longer free are skipped and named, never failed — so a partly
 * recoverable order still comes back as far as it can. Refund-done
 * slots never return: that money went back. Admin + super-admin.
 */

async function staffSession() {
  const jar = await cookies()
  const { sessionUser } = await import('@/lib/auth.js')
  const session = await sessionUser(jar.get('saif_access')?.value)
  if (!session || (session.role !== 'admin' && session.role !== 'super-admin')) return null
  return session
}

const WINDOW_MS = 60 * 60 * 1000
const MAX_PER_WINDOW = 30
const hits = new Map<string, { count: number; reset: number }>()

function limited(ip: string) {
  const now = Date.now()
  const record = hits.get(ip)
  if (!record || now > record.reset) {
    hits.set(ip, { count: 1, reset: now + WINDOW_MS })
    return 0
  }
  record.count += 1
  if (record.count <= MAX_PER_WINDOW) return 0
  return Math.ceil((record.reset - now) / 1000)
}

function coded(err: unknown) {
  const e = err as { code?: string; status?: number; slot?: string }
  if (typeof e?.code === 'string' && typeof e?.status === 'number') return e
  return null
}

export async function POST(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown'
  const retryAfter = limited(ip)
  if (retryAfter > 0) {
    const res = NextResponse.json({ ok: false, code: 'slow-down', retryAfterSecs: retryAfter }, { status: 429 })
    res.headers.set('Retry-After', String(retryAfter))
    return res
  }
  const { verifyCsrf } = await import('@/lib/csrf.js')
  if (!verifyCsrf(request)) {
    return NextResponse.json({ ok: false, code: 'csrf' }, { status: 403 })
  }
  const session = await staffSession()
  if (!session) return NextResponse.json({ ok: false, code: 'unauthorized' }, { status: 401 })

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ ok: false, code: 'bad-body' }, { status: 400 })
  }
  const orderId = (body as { orderId?: unknown }).orderId
  if (typeof orderId !== 'string' || !orderId || orderId.length > 200) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }
  const by = session.user.email ?? session.user.username ?? session.user.id

  try {
    const { getBookingsByOrderId, setBookingsRestored } = await import('@/data/site')
    const { quoteBooking } = await import('@/lib/quote.js')
    const bookings = (await getBookingsByOrderId(orderId)) as Array<{
      id: string
      sportSlug: string
      date: string
      courtId: string
      slotStart: string
      status: string
      amountPaise: number
      paidPaise: number
    }>
    if (bookings.length === 0) return NextResponse.json({ ok: false, code: 'no-order' }, { status: 404 })
    const cancelled = bookings.filter((b) => b.status === 'cancelled')
    if (cancelled.length === 0) return NextResponse.json({ ok: false, code: 'nothing-to-restore' }, { status: 422 })

    const restored: Array<{ id: string; status: string }> = []
    const skipped: Array<{ id: string; code: string }> = []
    for (const b of cancelled) {
      try {
        // Same checks as a fresh booking: the slot must still be free.
        await quoteBooking({
          sportSlug: b.sportSlug,
          date: b.date,
          slots: [{ courtId: b.courtId, slotStart: b.slotStart }],
        })
      } catch (err) {
        const c = coded(err)
        skipped.push({ id: b.id, code: c?.code ?? 'unknown' })
        continue
      }
      restored.push({ id: b.id, status: b.paidPaise >= b.amountPaise ? 'paid' : 'pending' })
    }
    if (restored.length === 0) {
      return NextResponse.json({ ok: false, code: 'nothing-to-restore', skipped }, { status: 422 })
    }
    await setBookingsRestored(restored)
    const { logAudit } = await import('@/lib/audit.js')
    for (const r of restored) {
      await logAudit({ actor: by, action: 'booking.restore', target: r.id, meta: { orderId, status: r.status } })
    }
    return NextResponse.json({ ok: true, orderId, restored, skipped }, { status: 200 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
