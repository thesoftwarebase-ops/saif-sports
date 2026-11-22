import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getBookingMonthCounts, getBookingsPage, getUi } from '@/data/site'
import { BookingsBrowser } from '@/components/super-admin/bookings-browser'

export const dynamic = 'force-dynamic'

const PAGE_SIZE = 5
const TABS = {
  active: ['pending'],
  completed: ['paid', 'cancelled', 'refund-done'],
} as const

function isoDay(y: number, m: number, d: number) {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

// Thin shell: gate + first paint. Every movement after mount lives in
// the browser island (JSON, no reloads).
export default async function SuperAdminBookingsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string; page?: string; date?: string; month?: string; phone?: string }>
}) {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session || (session.role !== 'admin' && session.role !== 'super-admin')) {
    redirect(session ? '/dashboard' : '/super-admin/login')
  }

  const sp = await searchParams
  const tab = sp.tab === 'completed' ? 'completed' : 'active'
  // Opening default is today — the red disc always starts on the
  // current date instead of wherever the last pick left it.
  const now0 = new Date()
  const todayIso0 = `${now0.getFullYear()}-${String(now0.getMonth() + 1).padStart(2, '0')}-${String(now0.getDate()).padStart(2, '0')}`
  const date =
    typeof sp.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(sp.date) ? sp.date : todayIso0
  const query = typeof sp.phone === 'string' ? sp.phone.replace(/\D/g, '').slice(0, 15) : ''
  const hunt = query ? query : null
  // Same normalization as the JSON route: staff type 10 digits.
  const digits = query.replace(/\D/g, '')
  let huntPhone: string | null = null
  const [my, mm] = typeof sp.month === 'string' && /^\d{4}-\d{2}$/.test(sp.month) ? sp.month.split('-').map(Number) : []
  const base = date ? date.split('-').map(Number) : null
  const now = new Date()
  const year = my ?? base?.[0] ?? now.getFullYear()
  const month = (mm !== undefined ? mm - 1 : (base?.[1] ?? now.getMonth() + 1) - 1) as number

  const [ui, monthCounts] = await Promise.all([
    getUi(),
    getBookingMonthCounts({ from: isoDay(year, month, 1), to: isoDay(year, month + 1, 0) }),
  ])
  const dots: Record<string, { active: number; completed: number }> = {}
  for (const [d, c] of monthCounts) dots[d] = c as { active: number; completed: number }
  const rawPage = typeof sp.page === 'string' ? parseInt(sp.page, 10) : 1
  if (/^[6-9]\d{9}$/.test(digits)) huntPhone = `+91${digits}`
  else if (/^91[6-9]\d{9}$/.test(digits)) huntPhone = `+${digits}`
  else if (/^0[6-9]\d{9}$/.test(digits)) huntPhone = `+91${digits.slice(1)}`
  const first = date || huntPhone
    ? await getBookingsPage({ statuses: [...TABS[tab]], date, phone: huntPhone, page: rawPage, limit: PAGE_SIZE, splitCharges: true })
    : { items: [], total: 0, page: 1 }
  // Enrich first-paint rows exactly like the JSON route (same shape).
  const enriched = date || huntPhone ? await enrich(first.items) : []
  const [activeTotal, completedTotal] = date || huntPhone
    ? await Promise.all([
        getBookingsPage({ statuses: [...TABS.active], date, phone: huntPhone, limit: 1, splitCharges: true }).then((r) => r.total),
        getBookingsPage({ statuses: [...TABS.completed], date, phone: huntPhone, limit: 1, splitCharges: true }).then((r) => r.total),
      ])
    : [0, 0]

  const s = ui.staff
  const pages = Math.max(1, Math.ceil(first.total / PAGE_SIZE))
  return (
    <section className="mx-auto max-w-5xl px-4 py-6">
      <h1 className="text-3xl font-black tracking-tight text-white">{s.bookingsHeading}</h1>
      <p className="mt-1 text-sm text-white/60">{s.bookingsBody}</p>
      <BookingsBrowser
        initial={{
          year,
          month,
          date,
          tab,
          query,
          items: enriched,
          total: first.total,
          pages,
          page: Math.min(first.page, pages),
          counts:
            tab === 'active'
              ? { active: first.total, completed: completedTotal }
              : { active: activeTotal, completed: first.total },
          dots,
          dayCancelled: await isDayCancelled(date),
          canDayCancel: session.role === 'super-admin',
        }}
        copy={{
          calendarLabel: s.bookingsCalendarLabel,
          prevMonthLabel: s.bookingsPrevMonthLabel,
          nextMonthLabel: s.bookingsNextMonthLabel,
          prevYearLabel: s.bookingsPrevYearLabel,
          nextYearLabel: s.bookingsNextYearLabel,
          pickerLabel: s.bookingsMonthPickerLabel,
          yearLabel: s.bookingsYearLabel,
          chargesTitle: s.bookingsChargesTitle,
          paidRowLabel: s.bookingsPaidRowLabel,
          tabActiveLabel: s.bookingsTabActiveLabel,
          tabCompletedLabel: s.bookingsTabCompletedLabel,
          emptyLabel: s.bookingsEmptyLabel,
          pendingLabel: s.bookingsPendingLabel,
          paidLabel: s.bookingsPaidLabel,
          cancelledLabel: s.bookingsCancelledLabel,
          refundDoneLabel: s.bookingsRefundDoneLabel,
          dayCancelLabel: s.bookingsDayCancelLabel,
          dayCancelBody: s.bookingsDayCancelBody,
          dayCancelYesLabel: s.bookingsDayCancelYesLabel,
          dayCancelNote: s.bookingsDayCancelNote,
          dayCancelledTitle: s.bookingsDayCancelledTitle,
          dayCancelDoneTitle: s.bookingsDayCancelDoneTitle,
          dayRevertLabel: s.bookingsDayRevertLabel,
          dayRevertBody: s.bookingsDayRevertBody,
          dayRevertYesLabel: s.bookingsDayRevertYesLabel,
          dayRevertedTitle: s.bookingsDayRevertedTitle,
          dayRevertSkippedLabel: s.bookingsDayRevertSkippedLabel,
          dayElapsedLabel: s.bookingsDayElapsedLabel,
          dayInvalidLabel: s.bookingsDayInvalidLabel,
          dayNothingLabel: s.bookingsDayNothingLabel,
          dayBusyLabel: s.bookingsDayBusyLabel,
          dayRetryLabel: s.bookingsDayRetryLabel,
          dayNoLabel: s.bookingsCancelNoLabel,
          prevPageLabel: s.bookingsPrevPageLabel,
          nextPageLabel: s.bookingsNextPageLabel,
          loadingLabel: s.bookingsLoadingLabel,
          searchLabel: s.bookingsSearchLabel,
          searchPlaceholder: s.bookingsSearchPlaceholder,
          clearLabel: ui.dashboard.clearLabel,
          collapseLabel: s.bookingsCollapseLabel,
          expandLabel: s.bookingsExpandLabel,
        }}
      />
    </section>
  )
}

async function isDayCancelled(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false
  if (process.env.DATA_PROVIDER === 'atlas') {
    const { getDb } = await import('@/lib/db')
    const db = await getDb()
    return (await db.collection('bookings').findOne({ date, dayCancel: date })) !== null
  }
  const { bookings } = await import('@/data/mock/booking/bookings.js')
  return (bookings as Array<{ date: string; dayCancel?: string }>).some((b) => b.date === date && b.dayCancel === date)
}

async function enrich(
  items: Array<{
    id: string
    userPhone: string
    customerName: string
    sportSlug: string
    courtId: string
    date: string
    slotStart: string
    slotEnd: string
    status: string
    amountPaise: number
    paidPaise: number
  }>,
) {
  const { getSports, getCourts, getUsersByPhones, getAvatars } = await import('@/data/site')
  const [sports, usersByPhone, avatars] = await Promise.all([
    getSports(),
    getUsersByPhones(items.map((b) => b.userPhone)),
    getAvatars(),
  ])
  const courtsBySport = await Promise.all(sports.map((s: { slug: string }) => getCourts(s.slug)))
  const courtName = new Map<string, string>()
  const sportName = new Map<string, string>()
  sports.forEach((s: { slug: string; name: string }, i: number) => {
    sportName.set(s.slug, s.name)
    for (const c of courtsBySport[i] as Array<{ id: string; name: string }>) courtName.set(c.id, c.name)
  })
  const avatarPath = new Map<string, string>()
  for (const a of avatars as Array<{ id: string; path: string }>) avatarPath.set(a.id, a.path)
  const { getExtraChargesByBooking } = await import('@/data/site')
  const chargesByBooking = await Promise.all(items.map((b) => getExtraChargesByBooking(b.id)))
  const chargesMap = new Map<string, number>()
  items.forEach((b, i) => {
    const open = (chargesByBooking[i] as Array<{ amountPaise: number; status: string; paymentMode: string }>).filter(
      (c) => c.status === 'pending' && c.paymentMode === 'pending',
    )
    if (open.length > 0) chargesMap.set(b.id, open.reduce((n, c) => n + c.amountPaise, 0))
  })
  return items.map((b) => {
    const who = usersByPhone.get(b.userPhone) as { username?: string; avatarId?: string | null } | undefined
    return {
      ...b,
      playerName: who?.username || b.customerName,
      avatar: (who?.avatarId && avatarPath.get(who.avatarId)) || null,
      sportName: sportName.get(b.sportSlug) ?? b.sportSlug,
      courtName: courtName.get(b.courtId) ?? '',
      chargesPaise: chargesMap.get(b.id) ?? 0,
    }
  })
}
