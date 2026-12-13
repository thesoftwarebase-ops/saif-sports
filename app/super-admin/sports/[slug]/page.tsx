import { cookies } from 'next/headers'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { getCourts, getSettings, getSports, getUi } from '@/data/site'
import { SportDetail } from '@/components/super-admin/sport-detail'
import { CourtsManager } from '@/components/super-admin/courts-manager'
import { SlotsGrid } from '@/components/super-admin/slots-grid'

export const dynamic = 'force-dynamic'

// Dedicated sport page: staff gate, then the sport + its courts go to the
// client detail editor (cover, hours, slot, advance, courts, remove).
export default async function SuperAdminSportPage({ params }: { params: Promise<{ slug: string }> }) {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session || (session.role !== 'admin' && session.role !== 'super-admin')) {
    redirect(session ? '/dashboard' : '/super-admin/login')
  }

  const { slug } = await params
  const [sports, ui, settings] = await Promise.all([getSports(), getUi(), getSettings()])
  const sport = sports.find((s: { slug: string }) => s.slug === slug) ?? null
  if (!sport) {
    const staff = ui.staff
    return (
      <section className="mx-auto max-w-5xl px-4 py-6">
        <Link
          href="/super-admin/sports"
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
  const courts = await getCourts(sport.slug)
  const staff = ui.staff

  return (
    <section className="mx-auto max-w-5xl px-4 py-6">
      <SportDetail
        sport={sport}
        courtsCount={courts.length}
        copy={{
          backLabel: staff.sportsDetailBackLabel,
          missingLabel: staff.sportsDetailMissingLabel,
          dangerLabel: staff.sportsDetailDangerLabel,
          hoursLabel: staff.sportsHoursLabel,
          slotLabel: staff.sportsSlotLabel,
          advanceLabel: staff.sportsAdvanceLabel,
          defaultLabel: staff.sportsDefaultLabel,
          courtsLabel: staff.sportsCourtsLabel,
          nameLabel: staff.sportsNameLabel,
          namePlaceholder: staff.sportsNamePlaceholder,
          descLabel: staff.sportsDescLabel,
          descPlaceholder: staff.sportsDescPlaceholder,
          uploadLabel: staff.sportsUploadLabel,
          uploadButtonLabel: staff.sportsUploadButtonLabel,
          uploadingLabel: staff.sportsUploadingLabel,
          uploadedLabel: staff.sportsUploadedLabel,
          uploadInvalidLabel: staff.sportsUploadInvalidLabel,
          uploadTooLargeLabel: staff.sportsUploadTooLargeLabel,
          uploadFailedLabel: staff.sportsUploadFailedLabel,
          uploadSessionLabel: staff.sportsUploadSessionLabel,
          imageLabel: staff.sportsImageLabel,
          imagePlaceholder: staff.sportsImagePlaceholder,
          nameHint: staff.sportsNameHint,
          descHint: staff.sportsDescHint,
          coverHint: staff.sportsCoverHint,
          openLabel: staff.sportsOpenLabel,
          closeLabel: staff.sportsCloseLabel,
          slotInputLabel: staff.sportsSlotInputLabel,
          advanceInputLabel: staff.sportsAdvanceInputLabel,
          priceLabel: staff.sportsPriceLabel,
          priceHint: staff.sportsPriceHint,
          hoursHint: staff.sportsHoursHint,
          slotHint: staff.sportsSlotHint,
          advanceHint: staff.sportsAdvanceHint,
          sectionIdentityLabel: staff.sportsSectionIdentity,
          sectionPricingLabel: staff.sportsSectionPricing,
          sectionTimingLabel: staff.sportsSectionTiming,
          sectionRulesLabel: staff.sportsSectionRules,
          peakStartLabel: staff.sportsPeakStartLabel,
          peakEndLabel: staff.sportsPeakEndLabel,
          peakPriceLabel: staff.sportsPeakPriceLabel,
          peakHint: staff.sportsPeakHint,
          peakInsideHint: staff.sportsPeakInsideHint,
          peakBadgeLabel: staff.sportsPeakBadgeLabel,
          advanceMoneyLabel: staff.sportsAdvanceMoneyLabel,
          advanceMoneyHint: staff.sportsAdvanceMoneyHint,
          currentLabel: staff.sportsCurrentLabel,
          errNameLabel: staff.sportsErrNameLabel,
          errHoursLabel: staff.sportsErrHoursLabel,
          errPriceLabel: staff.sportsErrPriceLabel,
          errImageLabel: staff.sportsErrImageLabel,
          errPeakLabel: staff.sportsErrPeakLabel,
          errSlotLabel: staff.sportsErrSlotLabel,
          errAdvanceLabel: staff.sportsErrAdvanceLabel,
          detailsLabel: staff.sportsDetailLabel,
          infoTitle: staff.sportsInfoTitle,
          infoHours: staff.sportsInfoHours,
          infoSlot: staff.sportsInfoSlot,
          infoAdvance: staff.sportsInfoAdvance,
          infoPrice: staff.sportsInfoPrice,
          infoPeak: staff.sportsInfoPeak,
          infoCourts: staff.sportsInfoCourts,
          saveLabel: staff.sportsSaveLabel,
          savingLabel: staff.sportsSavingLabel,
          savedTitle: staff.sportsSavedTitle,
          savedBody: staff.sportsSavedBody,
          removedTitle: staff.sportsRemovedTitle,
          removedBody: staff.sportsRemovedBody,
          requiredLabel: staff.sportsRequiredLabel,
          invalidLabel: staff.sportsInvalidLabel,
          hasBookingsLabel: staff.sportsHasBookingsLabel,
          confirmTitle: staff.sportsConfirmTitle,
          confirmBody: staff.sportsConfirmBody,
          confirmLabel: staff.sportsConfirmLabel,
          cancelLabel: staff.sportsCancelLabel,
          removeLabel: staff.sportsRemoveLabel,
        }}
      >
        <CourtsManager
          sportSlug={sport.slug}
          sportBasePaise={sport.basePricePaise}
          sportAdvance={sport.advancePercent}
          sportSlotLength={sport.slotLengthMinutes}
          sportPeakPrice={sport.peakPricePaise}
          sportPeakStart={sport.peakStart}
          sportPeakEnd={sport.peakEnd}
          settingsDefaultAdvance={settings.defaultAdvancePercent}
          settingsDefaultSlot={settings.defaultSlotLengthMinutes}
          courts={courts}
          copy={{
            courtsLabel: staff.sportsCourtsLabel,
            slotLabel: staff.sportsSlotLabel,
            advanceLabel: staff.sportsAdvanceLabel,
            defaultLabel: staff.sportsDefaultLabel,
            newLabel: staff.courtsNewLabel,
            newBody: staff.courtsNewBody,
            nameLabel: staff.courtsNameLabel,
            namePlaceholder: staff.courtsNamePlaceholder,
            nameHint: staff.courtsNameHint,
            priceLabel: staff.courtsPriceLabel,
            priceHint: staff.courtsPriceHint,
            advanceInputLabel: staff.courtsAdvanceLabel,
            advanceHint: staff.courtsAdvanceHint,
            slotInputLabel: staff.courtsSlotLabel,
            slotHint: staff.courtsSlotHint,
            peakLabel: staff.sportsPeakPriceLabel,
            peakHint: staff.courtsPeakHint,
            advanceMoneyLabel: staff.sportsAdvanceMoneyLabel,
            editLabel: staff.sportsEditLabel,
            removeLabel: staff.sportsRemoveLabel,
            confirmTitle: staff.sportsConfirmTitle,
            confirmBody: staff.sportsConfirmBody,
            confirmLabel: staff.sportsConfirmLabel,
            cancelLabel: staff.sportsCancelLabel,
            saveLabel: staff.sportsSaveLabel,
            savingLabel: staff.sportsSavingLabel,
            savedTitle: staff.courtsSavedTitle,
            removedTitle: staff.courtsRemovedTitle,
            requiredLabel: staff.sportsRequiredLabel,
            invalidLabel: staff.sportsInvalidLabel,
            errNameLabel: staff.courtsErrNameLabel,
            errPriceLabel: staff.courtsErrPriceLabel,
            errAdvanceLabel: staff.courtsErrAdvanceLabel,
            errSlotLabel: staff.courtsErrSlotLabel,
            errPeakLabel: staff.courtsErrPeakLabel,
            staleLabel: staff.courtsStaleLabel,
            saveFailedLabel: staff.courtsSaveFailedLabel,
            openLabel: staff.courtsOpenLabel,
            slotTipBody: staff.slotTipBody,
            hasBookingsLabel: staff.sportsHasBookingsLabel,
          }}
        />
        <SlotsGrid
          sportSlug={sport.slug}
          sportClosable
          manualBooking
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
      </SportDetail>
    </section>
  )
}
