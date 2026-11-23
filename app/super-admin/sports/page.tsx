import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getCourts, getSettings, getSports, getUi } from '@/data/site'
import type { ManagerCourt } from '@/components/super-admin/sports-manager'
import { SportsManager } from '@/components/super-admin/sports-manager'
import { ShutDays } from '@/components/super-admin/shut-days'

export const dynamic = 'force-dynamic'

// Staff sports section: live catalog handed to the client manager,
// which owns add/edit/remove in place (modal + confirm + toasts).
export default async function SuperAdminSportsPage() {
  const jar = await cookies()
  const { sessionUser, refreshBoost, refreshCookieName } = await import('@/lib/auth.js')
  const session =
    (await sessionUser(jar.get('saif_access')?.value)) ?? (await refreshBoost(jar.get(refreshCookieName())?.value))
  if (!session || (session.role !== 'admin' && session.role !== 'super-admin')) {
    // Players bounce to their own dashboard, strangers to the staff door.
    redirect(session ? '/dashboard' : '/super-admin/login')
  }

  const [ui, sports, settings] = await Promise.all([getUi(), getSports(), getSettings()])
  const courtsBySport: Record<string, ManagerCourt[]> = {}
  await Promise.all(
    sports.map(async (sport: { slug: string }) => {
      courtsBySport[sport.slug] = (await getCourts(sport.slug)) as ManagerCourt[]
    }),
  )

  const staff = ui.staff
  return (
    <section className="mx-auto max-w-5xl px-4 py-6">
      <SportsManager
        sports={sports}
        courtsBySport={courtsBySport}
        settingsDefaultAdvance={settings.defaultAdvancePercent}
        settingsDefaultSlot={settings.defaultSlotLengthMinutes}
        copy={{
          heading: staff.sportsHeading,
          body: staff.sportsBody,
          drawerLabel: staff.drawerLabel,
          emptyLabel: staff.sportsEmptyLabel,
          courtsLabel: staff.sportsCourtsLabel,
          hoursLabel: staff.sportsHoursLabel,
          slotLabel: staff.sportsSlotLabel,
          advanceLabel: staff.sportsAdvanceLabel,
          defaultLabel: staff.sportsDefaultLabel,
          basePriceLabel: staff.sportsBasePriceLabel,
          addLabel: staff.sportsAddLabel,
          cancelLabel: staff.sportsCancelLabel,
          nameLabel: staff.sportsNameLabel,
          namePlaceholder: staff.sportsNamePlaceholder,
          descLabel: staff.sportsDescLabel,
          descPlaceholder: staff.sportsDescPlaceholder,
          imageLabel: staff.sportsImageLabel,
          imagePlaceholder: staff.sportsImagePlaceholder,
          nameHint: staff.sportsNameHint,
          descHint: staff.sportsDescHint,
          coverHint: staff.sportsCoverHint,
          uploadLabel: staff.sportsUploadLabel,
          uploadButtonLabel: staff.sportsUploadButtonLabel,
          uploadingLabel: staff.sportsUploadingLabel,
          uploadedLabel: staff.sportsUploadedLabel,
          uploadInvalidLabel: staff.sportsUploadInvalidLabel,
          uploadTooLargeLabel: staff.sportsUploadTooLargeLabel,
          uploadFailedLabel: staff.sportsUploadFailedLabel,
          uploadSessionLabel: staff.sportsUploadSessionLabel,
          newLabel: staff.sportsNewLabel,
          newBody: staff.sportsNewBody,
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
          saveLabel: staff.sportsSaveLabel,
          savingLabel: staff.sportsSavingLabel,
          savedTitle: staff.sportsSavedTitle,
          savedBody: staff.sportsSavedBody,
          requiredLabel: staff.sportsRequiredLabel,
          invalidLabel: staff.sportsInvalidLabel,
        }}
      />
      <ShutDays
        copy={{
          heading: staff.closeDayHeading,
          body: staff.closeDayBody,
          dateLabel: staff.closeDateLabel,
          dateHint: staff.slotsDateHint,
          noteLabel: staff.closeNoteLabel,
          notePlaceholder: staff.closeNotePlaceholder,
          noteHint: staff.closeNoteHint,
          addLabel: staff.closeAddLabel,
          reopenLabel: staff.reopenLabel,
          confirmTitle: staff.sportsConfirmTitle,
          confirmBody: staff.closeDayConfirmBody,
          confirmLabel: staff.sportsConfirmLabel,
          cancelLabel: staff.sportsCancelLabel,
          savedTitle: staff.closeSavedTitle,
          removedTitle: staff.closeRemovedTitle,
          errNoteLabel: staff.closeErrNoteLabel,
          failedLabel: staff.courtsSaveFailedLabel,
          emptyLabel: staff.closeEmptyLabel,
          refundDoneLabel: staff.bookingsRefundDoneLabel,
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
          refundErrAmountLabel: staff.refundErrAmountLabel,
          refundsTitleLabel: staff.refundsTitleLabel,
          refundsEmptyLabel: staff.refundsEmptyLabel,
          refundsLoadingLabel: staff.refundsLoadingLabel,
          refundsPrevLabel: staff.refundsPrevLabel,
          refundsNextLabel: staff.refundsNextLabel,
          refundsPaidRowLabel: staff.refundsPaidRowLabel,
          withBookingsTitle: staff.closeWithBookingsTitle,
          withBookingsLine: staff.closeWithBookingsLine,
          withBookingsYes: staff.closeWithBookingsYes,
          reopenStampedTitle: staff.reopenStampedTitle,
          reopenStampedLine: staff.reopenStampedLine,
          reopenStampedYes: staff.reopenStampedYes,
          skippedLabel: staff.closeSkippedLabel,
          refundedTitle: staff.closeRefundedTitle,
          reopenedTitle: staff.closeReopenedTitle,
          dayElapsedLabel: staff.bookingsDayElapsedLabel,
          dayInvalidLabel: staff.bookingsDayInvalidLabel,
          dayNothingLabel: staff.bookingsDayNothingLabel,
          dayBusyLabel: staff.bookingsDayBusyLabel,
          dayRetryLabel: staff.bookingsDayRetryLabel,
        }}
      />
    </section>
  )
}
