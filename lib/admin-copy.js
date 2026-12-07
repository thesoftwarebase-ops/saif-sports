/*
 * Admin console copy wiring (server side).
 *
 * The words live in the CMS (data/mock/ui.js). This file only maps them
 * onto the props the Admin components expect, so no word is hardcoded in
 * a component and the owner can still change every label.
 */

/**
 * The counter booking sheet: the Admin words plus the same counter
 * extras vocabulary the Super-Admin counter uses (STACK 15 - the Admin
 * books and charges at the counter too).
 * @param {any} ui
 */
export function adminSheetCopy(ui) {
  const c = ui.staff.adminOps
  const s = ui.staff
  return {
    sheetHeading: c.sheetHeading,
    sheetBody: c.sheetBody,
    dateLabel: s.slotsDateLabel,
    sportLabel: c.sportLabel,
    slotsLabel: c.slotsLabel,
    nameLabel: c.nameLabel,
    phoneLabel: c.phoneLabel,
    methodLabel: c.methodLabel,
    methodCash: c.methodCash,
    methodGpay: c.methodGpay,
    confirmLabel: c.confirmLabel,
    creatingLabel: c.creatingLabel,
    phoneHint: c.phoneHint,
    registeredHint: c.registeredHint,
    walkinHint: c.walkinHint,
    pickHint: c.pickHint,
    failedTitle: c.failedTitle,
    takenTitle: c.takenTitle,
    doneTitle: c.doneTitle,
    closeLabel: c.closeLabel,
    loadingLabel: c.loadingLabel,
    // The counter extras - one vocabulary for both roles.
    totalLabel: s.manualTotalLabel,
    collectNowLabel: s.manualCollectNowLabel,
    extrasTitle: s.bookingsChargesTitle,
    extraLabel: s.chargesLabelLabel,
    extraLabelPlaceholder: s.chargesLabelPlaceholder,
    extraAmountLabel: s.chargesAmountLabel,
    extraAmountHint: s.manualExtraAmountHint,
    extraAmountErr: s.chargesErrAmountLabel,
    extraLabelErr: s.chargesErrLabel,
    extraModeLabel: s.chargesModeLabel,
    extraPendingLabel: s.manualExtraPayPendingLabel,
    extraCashLabel: s.manualExtraPayCashLabel,
    extraOnlineLabel: s.manualExtraPayGpayLabel,
    extraRemoveLabel: s.manualRemoveLabel,
    extraAddLabel: s.manualExtraAddLabel,
    extrasPaidLabel: s.manualExtrasPaidLabel,
    extrasPendingLabel: s.manualExtrasPendingLabel,
    registeredLabel: s.manualRegisteredLabel,
    walkinLabel: s.manualWalkinLabel,
    lookupCheckingLabel: s.manualLookupCheckingLabel,
    lookupFailedLabel: s.manualLookupFailedLabel,
    noAccountHint: s.manualNoAccountHint,
    extrasPhoneHint: s.manualExtrasPhoneHint,
    pendingHint: s.manualPendingHint,
    extrasMethodErr: s.manualExtrasMethodErr,
    nameErr: s.manualNameErr,
    phoneErr: s.manualPhoneErr,
    // The slot states of the counter grid.
    slotFreeLabel: s.manualFreeLabel,
    slotBookedLabel: s.manualBookedLabel,
    slotCancelledLabel: s.slotCancelledLabel,
    slotHeldLabel: s.manualHeldLabel,
    slotClosedLabel: s.closedLabel,
    slotPastLabel: s.slotPastLabel,
  }
}

/**
 * The weekly calendar board copy - the Admin console block plus the
 * pager words (the console and the board share one pager).
 * @param {any} ui
 */
export function adminWeekCopy(ui) {
  return {
    ...ui.staff.adminOps,
    pagerLabel: ui.staff.pagerLabel,
    pagerShowingLabel: ui.staff.pagerShowingLabel,
    pagerOfLabel: ui.staff.pagerOfLabel,
    prevPageLabel: ui.staff.bookingsPrevPageLabel,
    nextPageLabel: ui.staff.bookingsNextPageLabel,
  }
}
