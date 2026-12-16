import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'

/*
 * GET /api/super-admin/orders — the staff order list.
 *
 * One entry per ORDER (a sale), never per slot: a four-slot counter
 * booking is ONE order with four slots inside it. ?date=YYYY-MM-DD for
 * a day, ?q= for a counter search — a name, or any run of digits from
 * the phone (the last four are enough). ?status=all|active|paid|pending|
 * cancelled|refund-done narrows the list; every response carries the
 * count for every category. ?tab=active|completed is still honoured for
 * older links. Pages are cut out of ORDERS, so an order never straddles
 * a page.
 */

async function staffSession() {
  const jar = await cookies()
  const { sessionUser } = await import('@/lib/auth.js')
  const session = await sessionUser(jar.get('saif_access')?.value)
  if (!session || (session.role !== 'admin' && session.role !== 'super-admin')) return null
  return session
}

const PAGE_SIZE = 5

export async function GET(request: Request) {
  const session = await staffSession()
  if (!session) return NextResponse.json({ ok: false, code: 'unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const date = searchParams.get('date') ?? ''
  const tab = searchParams.get('tab') === 'completed' ? 'completed' : 'active'
  // The counter's category chips. 'closed' exists only so the old
  // ?tab=completed links still mean what they used to, and 'active' is
  // the old name of 'ongoing' - old links still land on the same list.
  const STATUS_FILTERS = new Set([
    'all',
    'ongoing',
    'active',
    'paid',
    'pending',
    'pending-all',
    'cancelled',
    'refund-done',
    'closed',
  ])
  const rawStatus = searchParams.get('status') ?? ''
  const status = STATUS_FILTERS.has(rawStatus) ? rawStatus : tab === 'completed' ? 'closed' : 'ongoing'
  const page = Math.max(1, parseInt(searchParams.get('page') ?? '1', 10) || 1)
  // A counter search is a NAME or the LAST DIGITS of the phone — staff
  // rarely have the full number, and one digit is enough to start (the
  // result list is paged). Keep the term as typed (the doorway decides
  // how to match it); only trim and cap it.
  const rawTerm = (searchParams.get('q') ?? searchParams.get('phone') ?? '').trim().replace(/\s+/g, ' ').slice(0, 60)
  const term = rawTerm || null
  const hasDate = /^\d{4}-\d{2}-\d{2}$/.test(date)
  const wantsAllPending = status === 'pending-all'
  if (!wantsAllPending && !hasDate && !term) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  try {
    const { listOrdersForStaff, pendingOrdersAcrossDates } = await import('@/lib/order-list.js')
    // "All pending" answers every date, never just the selected calendar day.
    // Day counts still ride along when a day is on screen so moving back to a
    // day tab keeps the honest per-day numbers.
    if (wantsAllPending) {
      const [source, day] = await Promise.all([
        listOrdersForStaff({ term }),
        hasDate && !term ? listOrdersForStaff({ date }) : Promise.resolve(null),
      ])
      const list = pendingOrdersAcrossDates(source.items)
      const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE))
      const safePage = Math.min(page, pages)
      return NextResponse.json(
        {
          ok: true,
          items: list.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
          total: list.length,
          pages,
          page: safePage,
          truncated: source.truncated,
          counts: (day ?? source).statusCounts,
        },
        { status: 200 },
      )
    }
    const { items, statusCounts, truncated } = await listOrdersForStaff({ date, term })
    const isLive = (o: { status: string }) => o.status === 'paid' || o.status === 'pending'
    const list =
      status === 'all'
        ? items
        : status === 'ongoing' || status === 'active'
          ? // Ongoing: the order still has a slot to play - today or
            // later. Money is a separate question (the Pending chip).
            items.filter((o) => o.ongoing === true)
          : status === 'closed'
            ? items.filter((o) => !isLive(o))
            : items.filter((o) => o.status === status)
    const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE))
    const safePage = Math.min(page, pages)
    return NextResponse.json(
      {
        ok: true,
        items: list.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
        total: list.length,
        pages,
        page: safePage,
        truncated,
        counts: statusCounts,
      },
      { status: 200 },
    )
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
