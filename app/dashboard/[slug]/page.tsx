import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getClosures, getSettings, getSports, getUi } from '@/data/site'
import { BookingScreen } from '@/components/booking/booking-screen'
import { addDays, venueToday } from '@/lib/venue-time.js'

export const dynamic = 'force-dynamic'

// Player booking screen: header + date strip first; timelines land next.
// Unknown sport goes back to the cards, strangers to login.
export default async function DashboardSportPage({ params }: { params: Promise<{ slug: string }> }) {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session) redirect('/login')
  if (session.role !== 'player') redirect('/super-admin')

  const { slug } = await params
  const { getCheckoutConfig } = await import('@/lib/payments.js')
  const [sports, settings, closures, ui, payment] = await Promise.all([
    getSports(),
    getSettings(),
    getClosures(),
    getUi(),
    getCheckoutConfig(),
  ])
  const sport = sports.find((s: { slug: string }) => s.slug === slug) ?? null
  if (!sport) redirect('/dashboard')

  const days = []
  const today = venueToday()
  for (let i = 0; i < settings.bookingWindowDays; i += 1) {
    const date = addDays(today, i)
    const shut =
      closures.find(
        (c: { date: string; sport: string | null; court: string | null; start: string | null }) =>
          c.date === date &&
          c.start === null &&
          (c.sport === null || (c.sport === sport.slug && c.court === null)),
      ) ?? null
    days.push({ date, closed: shut !== null, note: shut ? (shut as { note: string }).note : null })
  }

  const d = ui.dashboard
  return (
    <section className="mx-auto max-w-5xl px-4 py-6">
      <BookingScreen
        sport={{ slug: sport.slug, name: sport.name }}
        days={days}
        copy={{
          backLabel: d.backLabel,
          pickDateLabel: d.pickDateLabel,
          pickSlotLabel: d.pickSlotLabel,
          peakLabel: d.peakLabel,
          popupCloseLabel: d.popupCloseLabel,
          twilightLabel: d.twilightLabel,
          morningLabel: d.morningLabel,
          noonLabel: d.noonLabel,
          eveningLabel: d.eveningLabel,
          heldLabel: d.heldLabel,
          bookedLabel: d.bookedLabel,
          pickedLabel: d.pickedLabel,
          clearLabel: d.clearLabel,
          specialLabel: d.specialLabel,
          noSlotsLabel: d.noSlotsLabel,
          nextDayLabel: d.nextDayLabel,
          payOpenLabel: d.payOpenLabel,
          payTitle: d.payTitle,
          payHelp: d.payHelp,
          payAdvanceLabel: d.payAdvanceLabel,
          payAdvanceHint: d.payAdvanceHint,
          payFullLabel: d.payFullLabel,
          payFullHint: d.payFullHint,
          payTotalLabel: d.payTotalLabel,
          payNowLabel: d.payNowLabel,
          payCloseLabel: d.payCloseLabel,
          payFailedLabel: d.payFailedLabel,
          payOrderLabel: d.payOrderLabel,
          payDoneLabel: d.payDoneLabel,
          loadFailedLabel: d.loadFailedLabel,
          retryLabel: d.retryLabel,
          loadingLabel: d.loadingLabel,
          closedLabel: d.closedLabel,
          payTestLabel: d.payTestLabel,
          payMarkPaidLabel: d.payMarkPaidLabel,
          payMarkFailedLabel: d.payMarkFailedLabel,
          payPaidLabel: d.payPaidLabel,
          payPaymentFailedLabel: d.payPaymentFailedLabel,
          payTakenLabel: d.payTakenLabel,
          payElapsedLabel: d.payElapsedLabel,
          payCancelLabel: d.payCancelLabel,
          payCancellingLabel: d.payCancellingLabel,
          payCancelFailedLabel: d.payCancelFailedLabel,
          payProcessingLabel: d.payProcessingLabel,
          payTestModeHint: d.payTestModeHint,
          payBalanceLabel: d.payBalanceLabel,
          payUnpaidTitle: d.payUnpaidTitle,
          payHoldLeftPost: d.payHoldLeftPost,
          payHoldExpiredTitle: d.payHoldExpiredTitle,
          payHoldExpiredBody: d.payHoldExpiredBody,
          expiryMinutes: settings.holdMinutes ?? 5,
        }}
        dev={process.env.NODE_ENV !== 'production' && payment.provider === 'mock'}
        payment={payment}
        checkoutName={ui.app.name}
        player={{ name: session.user.username, phone: session.user.phone }}
      />
    </section>
  )
}
