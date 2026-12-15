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
 * pager words (the console and the board share one pager) and the slot
 * board vocabulary (the same live slot states the Super-Admin grid uses,
 * plus the booked-slot order popup words).
 * @param {any} ui
 */
export function adminWeekCopy(ui) {
  const s = ui.staff
  return {
    ...s.adminOps,
    // The slot board's sport filter reuses the owner's existing
    // "All sports" word from the staff player filters.
    allSportsLabel: s.playerDetail.allSportsLabel,
    pagerLabel: s.pagerLabel,
    pagerShowingLabel: s.pagerShowingLabel,
    pagerOfLabel: s.pagerOfLabel,
    prevPageLabel: s.bookingsPrevPageLabel,
    nextPageLabel: s.bookingsNextPageLabel,
    slots: {
      heading: s.slotsTitleLabel,
      body: s.slotsBodyLabel,
      loading: s.slotsLoadingLabel,
      failed: s.slotsFailedLabel,
      empty: s.slotsEmptyLabel,
      retry: ui.dashboard.retryLabel,
      free: s.manualFreeLabel,
      peak: s.slotsPeakLabel,
      special: s.slotsSpecialLabel,
      booked: s.manualBookedLabel,
      held: s.manualHeldLabel,
      passed: s.slotsPassedLabel,
      closed: s.closedLabel,
      orderTitle: s.bookedOrderTitle,
      orderEmpty: s.bookedOrderEmptyLabel,
      orderOrder: s.bookedOrderOrderLabel,
      orderPlayer: s.bookedOrderPlayerLabel,
      orderPhone: s.bookedOrderPhoneLabel,
      orderStatus: s.bookedOrderStatusLabel,
      orderSlots: s.bookedOrderSlotsLabel,
      orderTotal: s.bookedOrderTotalLabel,
      orderPaid: s.bookedOrderPaidLabel,
      orderDue: s.bookedOrderDueLabel,
      orderCharges: s.bookedOrderChargesLabel,
      orderMode: s.bookedOrderModeLabel,
      orderAdvance: s.bookedOrderAdvanceLabel,
      orderFull: s.bookedOrderFullLabel,
      orderSource: s.bookedOrderSourceLabel,
      orderCounter: s.bookedOrderCounterLabel,
      orderApp: s.bookedOrderAppLabel,
      orderCreated: s.bookedOrderCreatedLabel,
      orderUnpaid: s.bookedOrderUnpaidLabel,
      orderSettled: s.bookedOrderSettledLabel,
      orderReceipt: s.bookedOrderReceiptLabel,
      orderClose: s.bookedOrderCloseLabel,
    },
  }
}
