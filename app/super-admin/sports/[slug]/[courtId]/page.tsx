import { cookies } from 'next/headers'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getCourts, getSettings, getSports, getUi } from '@/data/site'
import { SlotsGrid } from '@/components/super-admin/slots-grid'

export const dynamic = 'force-dynamic'

// One court: identity + its slots for a picked day. Editing stays on
// the sport page; this page is the court's own slot view.
export default async function SuperAdminCourtPage({ params }: { params: Promise<{ slug: string; courtId: string }> }) {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session || (session.role !== 'admin' && session.role !== 'super-admin')) {
    redirect(session ? '/dashboard' : '/super-admin/login')
  }

  const { slug, courtId } = await params
  const [sports, courts, ui, settings] = await Promise.all([getSports(), getCourts(slug), getUi(), getSettings()])
  const sport = sports.find((s: { slug: string }) => s.slug === slug) ?? null
  const court = courts.find((c: { id: string }) => c.id === courtId) ?? null
  const staff = ui.staff

  if (!sport || !court) {
    return (
      <section className="mx-auto max-w-5xl px-4 py-6">
        <Link
          href={`/super-admin/sports/${encodeURIComponent(slug)}`}
          className="inline-flex min-h-[44px] items-center rounded-full px-4 text-[13px] font-bold text-white/70 ring-1 ring-white/15 transition-all hover:bg-white/[0.05] hover:text-white"
        >
          {staff.sportsDetailBackLabel}
        </Link>
        <p role="alert" className="mt-4 rounded-2xl bg-red/10 px-4 py-3 text-sm font-bold text-red-200 ring-1 ring-red/40">
          {staff.sportsDetailMissingLabel}
        </p>
      </section>
    )
  }

  const { resolveCourtView, resolvePeakPrice } = await import('@/lib/pricing.js')
  const v = resolveCourtView({
    court,
    sport,
    settings: { advancePercent: settings.defaultAdvancePercent, slotLengthMinutes: settings.defaultSlotLengthMinutes },
  })
  const peak = resolvePeakPrice({ court, sport })
  const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`

  return (
    <section className="mx-auto max-w-5xl px-4 py-6">
      <Link
        href={`/super-admin/sports/${encodeURIComponent(slug)}`}
        className="inline-flex min-h-[44px] items-center rounded-full px-4 text-[13px] font-bold text-white/70 ring-1 ring-white/15 transition-all hover:bg-white/[0.05] hover:text-white"
      >
        {staff.sportsDetailBackLabel}
      </Link>

      <div className="mt-4 rounded-3xl bg-white/[0.02] p-5 ring-1 ring-white/10">
        <p className="text-xs font-extrabold uppercase tracking-[0.14em] text-white/45">{sport.name}</p>
        <h1 className="mt-1 text-2xl font-black tracking-tight text-white">{court.name}</h1>
        <p className="mt-2 text-3xl font-black tracking-tight text-white">{inr(v.price)}</p>
        <p className="mt-1 text-xs font-semibold text-white/45">
          {staff.sportsSlotLabel} {v.slotLength} min · {staff.sportsAdvanceLabel} {v.advance}%
          {(v.inheritsPrice || v.inheritsAdvance || v.inheritsSlot) && <span> · {staff.sportsDefaultLabel}</span>}
        </p>
        {peak.pricePaise !== null && (
          <p className="mt-1 inline-flex w-fit items-center rounded-full bg-amber-400/10 px-2 py-0.5 text-[11px] font-extrabold text-amber-200 ring-1 ring-amber-300/30">
            {staff.sportsPeakPriceLabel} {inr(peak.pricePaise)}
          </p>
        )}
      </div>

      <SlotsGrid
        sportSlug={sport.slug}
        courtId={court.id}
        editable
        copy={{
          titleLabel: staff.slotsTitleLabel,
          bodyLabel: staff.slotsBodyLabel,
          dateLabel: staff.slotsDateLabel,
          dateHint: staff.slotsDateHint,
          emptyLabel: staff.slotsEmptyLabel,
          closedLabel: staff.slotsClosedLabel,
          failedLabel: staff.slotsFailedLabel,
          peakLabel: staff.slotsPeakLabel,
          specialLabel: staff.slotsSpecialLabel,
          priceLabel: staff.slotsPriceLabel,
          priceHint: staff.slotsPriceHint,
          setLabel: staff.slotsSetLabel,
          clearLabel: staff.slotsClearLabel,
          applyAllLabel: staff.slotsApplyAllLabel,
          applyAllTitle: staff.slotsApplyAllTitle,
          clearDayLabel: staff.slotsClearDayLabel,
          clearAllLabel: staff.slotsClearAllLabel,
          confirmDay: staff.slotsConfirmDay,
          confirmAll: staff.slotsConfirmAll,
          applyAllHint: staff.slotsApplyAllHint,
          savedTitle: staff.slotsSavedTitle,
          clearedTitle: staff.slotsClearedTitle,
          appliedTitle: staff.slotsAppliedTitle,
          errPriceLabel: staff.slotsErrPriceLabel,
          disabledLabel: staff.slotsDisabledLabel,
          elapsedLabel: staff.slotsElapsedLabel,
          loadingLabel: staff.slotsLoadingLabel,
          bookedOrderTitle: staff.bookedOrderTitle,
          bookedOrderLoadingLabel: staff.bookedOrderLoadingLabel,
          bookedOrderFailedLabel: staff.bookedOrderFailedLabel,
          bookedOrderEmptyLabel: staff.bookedOrderEmptyLabel,
          bookedOrderOrderLabel: staff.bookedOrderOrderLabel,
          bookedOrderPlayerLabel: staff.bookedOrderPlayerLabel,
          bookedOrderPhoneLabel: staff.bookedOrderPhoneLabel,
          bookedOrderStatusLabel: staff.bookedOrderStatusLabel,
          bookedOrderSlotsLabel: staff.bookedOrderSlotsLabel,
          bookedOrderTotalLabel: staff.bookedOrderTotalLabel,
          bookedOrderPaidLabel: staff.bookedOrderPaidLabel,
          bookedOrderDueLabel: staff.bookedOrderDueLabel,
          bookedOrderChargesLabel: staff.bookedOrderChargesLabel,
          bookedOrderModeLabel: staff.bookedOrderModeLabel,
          bookedOrderAdvanceLabel: staff.bookedOrderAdvanceLabel,
          bookedOrderFullLabel: staff.bookedOrderFullLabel,
          bookedOrderSourceLabel: staff.bookedOrderSourceLabel,
          bookedOrderCounterLabel: staff.bookedOrderCounterLabel,
          bookedOrderAppLabel: staff.bookedOrderAppLabel,
          bookedOrderCreatedLabel: staff.bookedOrderCreatedLabel,
          bookedOrderUnpaidLabel: staff.bookedOrderUnpaidLabel,
          bookedOrderSettledLabel: staff.bookedOrderSettledLabel,
          bookedOrderReceiptLabel: staff.bookedOrderReceiptLabel,
          bookedOrderCloseLabel: staff.bookedOrderCloseLabel,
          slotClosedLabel: staff.closedLabel,
          slotBookedLabel: staff.manualBookedLabel,
          slotHeldLabel: staff.manualHeldLabel,
          slotPassedLabel: staff.slotsPassedLabel,
          reopenLabel: staff.reopenLabel,
          closeNoteLabel: staff.closeNoteLabel,
          closeNotePlaceholder: staff.closeNotePlaceholder,
          closeNoteHint: staff.closeNoteHint,
          closeErrNoteLabel: staff.closeErrNoteLabel,
          closeBlockLabel: staff.closeBlockLabel,
          closeCourtLabel: staff.closeCourtLabel,
          closeListLabel: staff.closeListLabel,
          closeFullCourtLabel: staff.closeFullCourtLabel,
          closeFullSportLabel: staff.closeFullSportLabel,
          closeSportHeading: staff.closeSportHeading,
          closeSportBody: staff.closeSportBody,
          closeSportLabel: staff.closeSportLabel,
          closeEmptyLabel: staff.closeEmptyLabel,
          closeSavedTitle: staff.closeSavedTitle,
          closeRemovedTitle: staff.closeRemovedTitle,
          cancelLabel: staff.sportsCancelLabel,
          savingLabel: staff.sportsSavingLabel,
          refundDoneLabel: staff.bookingsRefundDoneLabel,
          withBookingsTitle: staff.closeWithBookingsTitle,
          withBookingsLine: staff.closeWithBookingsLine,
          withBookingsYes: staff.closeWithBookingsYes,
          dayElapsedLabel: staff.bookingsDayElapsedLabel,
          dayInvalidLabel: staff.bookingsDayInvalidLabel,
          dayBusyLabel: staff.bookingsDayBusyLabel,
          dayRetryLabel: staff.bookingsDayRetryLabel,
          refundRecordLabel: staff.refundRecordLabel,
          refundAmountLabel: staff.refundAmountLabel,
          refundAmountHint: staff.refundAmountHint,
          refundModeLabel: staff.refundModeLabel,
          refundCashLabel: staff.refundCashLabel,
          refundGPayLabel: staff.refundGPayLabel,
          refundNoteLabel: staff.refundNoteLabel,
          refundNotePlaceholder: staff.refundNotePlaceholder,
          refundSaveLabel: staff.refundSaveLabel,
          refundEditLabel: staff.refundEditLabel,
          refundSavedTitle: staff.refundSavedTitle,
          refundErrLabel: staff.refundErrLabel,

          refundsTitleLabel: staff.refundsTitleLabel,
          refundsEmptyLabel: staff.refundsEmptyLabel,
          refundsLoadingLabel: staff.refundsLoadingLabel,
          refundsPrevLabel: staff.refundsPrevLabel,
          refundsNextLabel: staff.refundsNextLabel,
          refundsPaidRowLabel: staff.refundsPaidRowLabel,
          manualLabel: staff.manualLabel,
          manualHint: staff.manualHint,
          manualNameLabel: staff.manualNameLabel,
          manualNameHint: staff.manualNameHint,
          manualNameRegisteredHint: staff.manualNameRegisteredHint,
          manualNameWalkinHint: staff.manualNameWalkinHint,
          manualNameErr: staff.manualNameErr,
          manualPhoneLabel: staff.manualPhoneLabel,
          manualPhoneErr: staff.manualPhoneErr,
          manualTotalLabel: staff.manualTotalLabel,
          manualConfirmLabel: staff.manualConfirmLabel,
          manualDoneTitle: staff.manualDoneTitle,
          manualReceiptLabel: staff.manualReceiptLabel,
          manualNewSaleLabel: staff.manualNewSaleLabel,
          manualSlotsLabel: staff.manualSlotsLabel,
          manualFailedLabel: staff.manualFailedLabel,
          manualTakenLabel: staff.manualTakenLabel,
          manualEmptyLabel: staff.manualEmptyLabel,
          manualFreeLabel: staff.manualFreeLabel,
          manualBookedLabel: staff.manualBookedLabel,
          manualHeldLabel: staff.manualHeldLabel,
          manualRemoveLabel: staff.manualRemoveLabel,
          manualPayModeLabel: staff.manualPayModeLabel,
          manualExtrasTitle: staff.bookingsChargesTitle,
          manualExtraLabel: staff.chargesLabelLabel,
          manualExtraLabelPlaceholder: staff.chargesLabelPlaceholder,
          manualExtraAmountLabel: staff.chargesAmountLabel,
          manualExtraAmountHint: staff.manualExtraAmountHint,
          manualExtraAmountErr: staff.chargesErrAmountLabel,
          manualExtraLabelErr: staff.chargesErrLabel,
          manualExtraModeLabel: staff.chargesModeLabel,
          manualExtraPendingLabel: staff.manualExtraPayPendingLabel,
          manualExtraCashLabel: staff.manualExtraPayCashLabel,
          manualExtraOnlineLabel: staff.manualExtraPayGpayLabel,
          manualExtraRemoveLabel: staff.manualRemoveLabel,
          manualExtraAddLabel: staff.manualExtraAddLabel,
          manualExtrasPaidLabel: staff.manualExtrasPaidLabel,
          manualExtrasPendingLabel: staff.manualExtrasPendingLabel,
          manualCollectNowLabel: staff.manualCollectNowLabel,
          manualRegisteredLabel: staff.manualRegisteredLabel,
          manualWalkinLabel: staff.manualWalkinLabel,
          manualLookupCheckingLabel: staff.manualLookupCheckingLabel,
          manualLookupFailedLabel: staff.manualLookupFailedLabel,
          manualNoAccountHint: staff.manualNoAccountHint,
          manualExtrasPhoneHint: staff.manualExtrasPhoneHint,
          manualPendingHint: staff.manualPendingHint,
          manualExtrasMethodErr: staff.manualExtrasMethodErr,
        }}
      />
    </section>
  )
}
