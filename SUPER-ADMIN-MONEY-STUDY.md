# Super-Admin Money Page — Study, Accuracy Findings, and Redesign Ideas

Date: 2026-12-15 (updated 2026-12-16)
Scope: super-admin Money page (`/super-admin/money`) — **only the table section** (the tabs, the table, its rows/columns, and the row data they display).
No code was changed for this study.

**Locked scope (owner instruction):** we are completely remodifying **the table section only** — the table card in `components/super-admin/money-day.tsx`: tab strip, mode filter chips, table, no-rows line, table pagination, and the footer totals strip, plus the row data those display. Do **not** touch the PDF, CSV, export panel, heading/copy, calendar, date picker, verdict band, stat cards, bottom explainer, or the reconciliation route's day/month tally. Findings below about the date basis, exports, calendar dots, and card labels are recorded for context only — they are **out of scope** and stay as they are unless the owner explicitly asks for a separate change. The table keeps using the same input data (`date`, `tally`, `lines`, `gaps`, `isFuture`, `copy`) and the same tab totals.

Files studied:
- `components/super-admin/money-day.tsx` — verdict band, tabs, 14-column table
- `components/super-admin/money-browser.tsx` — date/calendar bar, CSV/PDF panel, explainer
- `components/super-admin/money-calendar.tsx` — month calendar and status dots
- `lib/reconcile.js` — `tallyDay`, `buildLines`, `gapRows`, `getDayMoney`, `getMoneyRange`
- `lib/money-groups.js` — order grouping for Money-in rows
- `data/site.js` — `getBookingsByDate`, `getPaymentsByBookings`, charges, refunds
- `app/api/super-admin/reconciliation/route.ts` — day and month API
- `lib/money-csv.js`, `lib/money-pdf.js` — exports
- `data/mock/ui.js` — page copy and labels
- `ROADMAP.md` — earlier Money-page decisions and known data notes

Reference image used: `dashboard-reference.jpeg` — a "Sport Cage Booking Dashboard" screen. It has a title and date range, cage/status filter chips, four summary cards (Total slots, Booked slots, Free slots, Cancelled slots), and a 7-day × hourly-slot grid. Each cell is a small chip with one color per state: green = Booked, blue = Free, red = Cancelled.

Important: the reference image is a **slot occupancy grid**, not a money ledger. It does not show payments, refunds, methods, or dues. Its useful lesson is presentation, not data model: few numbers on top, one clear table/grid, one color per meaning, no giant horizontal scroll.

---

## 1. What the Money page does today

The page has:
1. A heading and selected date.
2. A collapsible day picker with month calendar and matched/owed/gap dots.
3. A "Download report" panel (CSV/PDF for day, month, or year).
4. A verdict band showing Date, booking count, matched/gap message, and the gap value.
5. Four stat cards: Money in, Refunds (shown as Money out in code), Expected, Still owed by players.
6. Six tabs, each with a total and count:
   - Money in (`in`)
   - Refunds (`out`)
   - Still owed (`owed`)
   - Refunds to hand over (`refundsOwed`)
   - Extra charges (`extras`)
   - Payments that failed (`failed`)
7. A mode filter (All / Through app / Cash / GPay) for Money in, Refunds, Failed, and Extras.
8. One wide table with **14 columns** and `min-w-[2100px]`:
   Player, Booking, Status, Total, Paid, Due, Method, Refund method, Order, Booking room, Note, Time, Extra charge, Total due.
9. Five rows per page and a long "What you see here" explainer at the bottom.

The table is complex because every tab reuses the same 14 columns. Many columns do not apply to the active tab, and several columns repeat each other.

---

## 2. Accuracy and correctness findings

These are points where the table's numbers or labels can mislead the owner.

### 2.1 A "day" is the slot date, not the date money moved (high impact)

The page copy says:

> "This page adds up one full day. Money in is every payment that landed that day. Refunds are every refund handed back that day."

The code does something else:

- `getDayMoney(date)` loads bookings with `getBookingsByDate(date)` — bookings whose **slot date** equals `date`.
- It then loads every payment, refund, and extra charge that belongs to those bookings, regardless of when the money moved.
- `getMoneyRange()` also buckets payments, charges, and refunds by the **booking's date**.
- The month calendar dots use the same rule.

Result:
- An advance paid on 10 Dec for a slot on 20 Dec appears in **20 Dec** Money in, not 10 Dec.
- A refund handed back on 15 Dec for a slot on 20 Dec appears in **20 Dec** Refunds, not 15 Dec.
- Today's Money in does not match today's cash box, GPay, or bank statement.
- Calendar dots, CSV, and PDF inherit the same date rule.

This is the biggest source of "not accurate and correct". The owner must choose one rule:
- **Rule A — cash/day-book rule:** a payment/refund belongs to the date it happened (`createdAt`). This matches the current copy and a daily cash box. Needs new queries by payment/refund/charge date, and booking details looked up separately.
- **Rule B — play-day rule:** the page is a "day sheet by slot date". Rename the page/copy and labels (for example "Collected for slots on this day"), and add a separate "Money received today" view if needed.

**Scope note:** changing the date rule changes `lib/reconcile.js`, the reconciliation API, calendar dots, CSV, and PDF. That is **outside** the table-only scope. For now, the table redesign keeps the current slot-date data and just makes the table honest about what each amount means (for example, label the Time column clearly and show the transaction amount per row).

### 2.2 The table never shows the amount of a transaction (high impact)

Each Money-in row is one payment (or one grouped order). `buildLines` stores the payment amount in `line.amount`. But the 14 columns do not render `r.amount` as a normal cell.

- Total = booking's full amount (`b.amountPaise`)
- Paid = booking's total paid so far (`b.paidPaise`)
- Due = `r.totalDue`
- Total due = `r.totalDue` again

Example: booking total ₹800, advance ₹160 paid today.
- The Money-in tab total shows ₹160.
- The row shows Total ₹800, Paid ₹160, Due ₹640, Total due ₹640.
- ₹160 appears only indirectly as "Paid" because it is the only payment so far.

If ₹160 advance and ₹640 balance are both captured, both Money-in rows show Total ₹800, Paid ₹800, Due ₹0, Total due ₹0. The row amounts (₹160 and ₹640) are not visible, so rows do not visually add up to the tab total.

The same problem exists on other tabs:
- Failed rows show the booking's Total/Paid/Due. The failed amount appears only in a small badge inside the "Total due" column.
- Refund rows show the booking's Total/Paid/Due. The refund amount appears only in a badge inside the "Total due" column.

Fix: the transaction amount must be the main amount column on every tab.

### 2.3 Duplicate and overloaded columns (high impact on readability)

In `money-day.tsx`, the table renders:
- **Due** = `r.totalDue` (`balance + openExtras`)
- **Total due** = `r.totalDue` again
- **Extra charge** = `r.openExtras`, which is already included inside `r.totalDue`
- **Booking room** column header, but the cell is a **Manage** button/link

So:
- "Due" and "Total due" always show the same number.
- "Total due" is also used to host refund/failed badges, so its meaning changes by tab.
- "Extra charge" repeats money already counted in Total due.
- "Booking room" does not match the visible action "Manage".

### 2.4 Booking-level values are repeated on transaction rows (medium-high)

On Money-in and Failed rows, Total/Paid/Due are the booking's lifetime figures, not the transaction's figures:
- `paid` is the booking's current `paidPaise`.
- `status` is the booking's current status.
- If the booking changes later (balance paid, cancelled, refunded), old payment rows change display with it.
- A refund is attached to every captured payment of that booking. In `buildLines`, `refundByBooking` takes the first refund per booking, then applies `refundAmount`, `refundMethod`, `refundNote`, and `refundRecordedBy` to every captured payment row for that booking. A booking with advance + balance shows the same "Refund done" block twice.
- For grouped orders, `synthHeader` sums booking-level `paid`, `total`, `balance`, and `totalDue`. That works when each slot has its own paid share, but it still does not show the actual payment/sale amount clearly.

### 2.5 Mixed meanings in one table (medium-high)

- **Time** column:
  - Money in → payment time (`payment.createdAt`)
  - Refunds → refund time (`refund.createdAt`)
  - Still owed → booking creation time (`booking.createdAt`), not slot start or due time
  - Failed → attempted payment time
  - Extras → charge creation time
- **Booking** column is really slot info (sport · court · time), not a booking date or booking id.
- **Status** is always the booking status, never the payment/refund/charge status.
- The same 14 columns are shown for all tabs, even though most are empty or irrelevant per tab.

### 2.6 "Expected" is not expected revenue (medium)

`tally.expected` is the sum of `b.paidPaise` for every booking on that slot date, plus settled extra charges. It includes paid amounts on cancelled/refunded bookings. It is a mirror of the booking ledger used to compute `gap = inTotal - expected`, not "what should come in".

The gap check is useful, but the label "Expected" can be read as expected income for the day. Rename it to something like "Recorded as collected" / "Booking ledger total", or move Expected and Gap into a small reconciliation strip rather than a main money card.

### 2.7 Shut-slot dues are in "Still owed" but not marked in rows (medium)

`tallyDay` adds every live booking balance to `owed`, and also tracks `owedShut` as a subset. The stat card mentions "On shut bookings — cannot be collected" in small text, but owed table rows do not show a "Block shut / cannot collect" tag. The owner cannot see which owed rows are collectible.

### 2.8 Refund modes are incomplete in summary (low) — out of scope

`tallyDay` tracks `outCash` and `outGpay` but not `outOnline`. The refunds stat card shows Cash and GPay only, while Money in shows Through app, Cash, and GPay. Refunds through the app are inside the total but not named. The stat cards are **not part of the table section**, so leave this alone for now.

### 2.9 Smaller readability issues (low)

- **In scope for the table:** the table scrolls horizontally (`min-w-[2100px]`); on a normal laptop the owner cannot see the amount-related columns together. Five rows per page with numbered page buttons is slow for a day with many entries.
- **Out of scope (keep as-is):** the four stat cards, verdict band, calendar, date picker, export panel, mode filter chips, and the five-item explainer are not part of the table section.
- The reference image shows a much simpler pattern: few summary cards, clear chips, and one scannable grid.
- `ROADMAP.md` notes two existing data-hygiene items: five old refund-done bookings without refund rows, and some stale `paidPaise` on order rows. These are not table bugs, but they can make totals look odd in live data. Check live data before calling the numbers wrong.

---

## 3. What to borrow from the reference image

The reference image works because:
1. It has one clear title and date range.
2. It has a simple filter row (location + status chips with colors).
3. It has four summary cards, each with one number and one short line.
4. Every table cell has one job and one color.
5. Colors have one consistent meaning: green booked, blue free, red cancelled.
6. No cell needs a paragraph to explain itself.

For the Money page table section, borrow these ideas:
- One table with one row per transaction and a big, clear Amount column.
- Consistent status pills: green = paid / captured, amber = pending / owed, red = failed, teal = refund, violet = extra charge.
- Fewer columns; details open on demand (expand row or open detail panel).
- One color per meaning and plain header labels.

**Out of scope (do not change):** the top summary cards, reconciliation strip, export panel, calendar, and page copy stay as they are. Only the table area is remodified.

Do not copy the booking grid literally as the Money table. A slot grid does not show payments, methods, or refunds. If the owner wants that visual, it can be a separate "Day sheet / Court grid" tab or view for occupancy. Keep the Money page as a money ledger.

---

## 4. Recommended overall remodel: the "Statement Table" (table section only)

**Scope for this section:** the table card in `components/super-admin/money-day.tsx` — tab strip, mode filter chips, table, no-rows line, pagination, and footer totals strip, plus the row data they display. Everything outside the card stays untouched: heading/copy, date picker, calendar, export panel (PDF/CSV), verdict band, stat cards, bottom explainer, and the reconciliation API.

### 4.1 The idea in one line

**Every row is one money event. Every tab answers one question. Every row shows one big amount. The rest opens when the row is clicked.**

Think of a bank statement: date, who, what, how, amount, state. Easy to scan. Click a line to see the full detail.

The current table fails because one 14-column "everything" table is reused for six different questions. This remodel replaces it with one short row layout that fits a laptop screen and reads like a sentence.

### 4.2 What the super admin must understand

On opening the page, the owner asks five things:
1. **What is this list?** → a plain helper line under the tabs says it.
2. **Where did the money go?** → six tabs, one question each.
3. **What is this row?** → eight simple columns, one big amount.
4. **What is the full story of this row?** → click to expand the row.
5. **What can I do next?** → `Manage` link and expand chevron in every row.

### 4.3 Table card layout (top to bottom)

1. **Tabs** — same six tabs, same order, same totals and counts.
2. **Plain helper line** under the tabs, changing with the active tab. One short sentence. Examples:
   - Money in: "Payments received for slots on this day. All rows add up to the tab total."
   - Refunds: "Money handed back to players for slots on this day."
   - Still owed: "Money players still have to pay for slots on this day."
   - Refunds to hand over: "Money to hand back on shut bookings."
   - Extra charges: "Extra charges added to bookings on this day."
   - Failed: "Payments that never went through."
   The helper line also makes the date rule honest ("for slots on this day") without changing any data.
3. **Mode filter chips** — same All / App / Cash / GPay chips, same counts and behaviour.
4. **One table, short and readable** — same column order in every tab so the eye learns it once (see 4.4).
5. **Expandable detail row** — opens directly under the clicked row. Only one row is open at a time.
6. **Pagination** — 10 entries per page with simple Previous / Next buttons. Entries still count one per order, same rule as today.
7. **Footer totals strip** — **remove it**. It repeats the tab totals and the stat cards above, so it adds noise. The numbers remain in the cards and tabs. (If the owner insists, keep one plain line instead of six repeated rows.)

### 4.4 The common row shape (desktop)

`When | Who | What | Slot | Method | Amount | State | Open`

- **When** — date + time. The header changes with the tab: `Paid at`, `Refunded at`, `Booked on`, `Charged at`, `Attempted at`.
- **Who** — player name, phone in small mono text under it, avatar tile.
- **What** — one plain word: `Advance`, `Balance`, `Full payment`, `Sale · 3 slots`, `Refund`, `Balance due`, `Extra charge`, `Failed payment`.
- **Slot** — sport · court · time on one clean line. A multi-slot sale shows `Court 1 · 9–10 AM +2`.
- **Method** — colored dot + name: App (green), Cash (amber), GPay (violet). A grouped sale with mixed hands shows `Mixed`.
- **Amount** — the tab's own amount, big and bold, right aligned. This is `line.amount` (sum of payments for a grouped order). Format: green `+₹160` for money in, teal `−₹500` for refunds, amber `₹640` for money owed.
- **State** — one small pill:
  - Money in: Paid / Pending / Refunded / Cancelled (booking status)
  - Still owed: `Owed` (amber) or `Block shut — cannot collect` (grey)
  - Extra charges: `Paid` or `Unpaid`
  - Failed: `Failed` or `Not paid` (checkout started)
  - Refunds / Refunds to hand over: no state pill needed
- **Open** — chevron button that expands the row, plus a `Manage` link to the booking (or the order for a grouped sale).

### 4.5 Per-tab tables in plain words

**Money in — "what came in?"**
`Paid at | Who | What | Slot | Method | Amount in | State | Open`
Expand shows: Booking total · Paid so far · Still due · Extra charge · Order id (link) · Booking id (link) · Note · Recorded by · Manage booking button.
If the payment was later refunded, show ONE small teal line under the amount on one linked row only (not on every payment of that booking).

**Refunds — "what went out?"**
`Refunded at | Who | Slot | Paid by | Refunded to | Amount out | Recorded by | Open`
`Paid by` = the original payment method, `Refunded to` = the refund method. Expand shows: refund note, booking total, Manage booking.

**Still owed — "who still has to pay?"**
`Who | Slot | Booked on | Balance | Extras | Total due | State | Open`
Sort largest total due first. `Extras` shows `—` when none. State shows `Block shut — cannot collect` right on the row. Expand shows: phone, extras list with amounts, booking status, Manage booking.

**Refunds to hand over — "what must I give back?"**
`Who | Slot | Paid by | Amount to hand back | Recorded by | Open`
Expand shows: booking total, paid so far, why it is owed (shut block), Manage booking.

**Extra charges — "what extras did we add?"**
`Charged at | Who | Slot | Extra charge | Amount | State | Open`
`Extra charge` shows the charge label (for example "Extra 30 min"). State = Paid / Unpaid. Expand shows: note, recorded by, settled-by order link, Manage booking.

**Failed payments — "what did not go through?"**
`Attempted at | Who | Slot | What | Method | Amount | State | Open`
What = `Failed payment`. State = `Failed` or `Not paid`. Expand shows: phone, order link, booking link, Manage booking.

**Grouped orders (counter sales)**
One row per order, as today. Amount = sum of the order's payments. What = `Sale · N slots`. Slot = first slot + "+N". Method = the single hand, or `Mixed`. Expand lists every slot and payment of the order, with a `Manage order` link.

### 4.6 Phone and tablet

Under ~700px the table becomes a list of cards:
- Line 1: player name (left) + amount (right, big).
- Line 2: what + slot.
- Line 3: method + state + `Manage ›`.
Tap the card to open the same detail block. No sideways scrolling anywhere.

### 4.7 Rules that make it easy to understand

1. **Rows add up.** With filter `All`, the visible rows on a tab sum to the tab total. The owner can check accuracy by eye.
2. **One amount per row.** Booking totals and dues live in the expanded detail, never as the hero amount on a transaction row.
3. **One meaning per column.** "Due" and "Total due" never repeat. "Booking room" header is gone; the action is called `Manage`.
4. **Plain labels.** The `When` header names what time it shows per tab. No column shows different data under the same name.
5. **One color = one meaning.** Green = money in / paid. Teal = refund. Amber = owed / cash. Violet = GPay / extra. Red = failed. Keep this in dark and light mode.
6. **One open row at a time.** Keeps the table calm and short.
7. **Zero tabs stay muted.** Tabs with count 0 still show. The current fallback to the first non-empty tab stays.
8. **Compact width.** Target around 1100–1300px, so no sideways scroll on a laptop.

### 4.8 What does not change

- Tab names/order, tab totals and counts, mode filter counts and behaviour.
- Data flow: same props, same section keys, same totals.
- Same date rule (slot date). The helper line says "for slots on this day" so the meaning is clear without changing data.
- Stat cards, verdict band, gap list, calendar, date picker, export panel, PDF/CSV, bottom explainer, API route.

### Option B (optional later): Reference-style status grid as an extra table view

Only if the owner wants it later, as an extra tab **inside the table section** (not a new page and not touching exports/cards):
- Rows = time slots, columns = courts (or days for a week view)
- Cell colors: free (neutral), peak (purple), booked (green), held (blue), cancelled/refund (red/pink), out-of-hours (slate)
- Clicking a cell opens a small panel with player, payment method, amount, due, and a link to the booking

This helps the owner see occupancy at a glance. It sits beside the money ledger within the table section, not replaces it. Note: this needs extra data that the current table rows do not carry, so treat it as a separate follow-up.

### Option C (fallback): Minimal quick fix (if the owner wants a small change first)

Within the table section only:
1. Add a **Payment amount** column (or rename/repurpose an existing amount column) showing `r.amount`.
2. Remove duplicate **Total due** (keep one due column), or remove **Due** and keep **Total due**.
3. Move the failed/refund amount into the amount column instead of inside "Total due".
4. Rename the **Booking room** header to **Manage** (or **Action**).
5. Hide columns that do not apply to the active tab.
6. Reduce table min-width so it fits around 1200–1400px.
7. Show one refund block per payment row, not the same refund on every payment of the booking (row data only; no export change).
8. Mark shut-slot owed rows with a clear tag.

This fixes table correctness and readability with the least code movement and does not touch anything outside the table.

---

## 5. Data and logic changes needed for the table redesign

**Rule:** only change row-building code where the table needs it. Do **not** change the date rule, exports, calendar dots, or API tally shape as part of this work.

1. Date rule (slot date vs money date) — **do not change now**. It touches the day query, API, calendar dots, CSV, and PDF. Keep the current slot-date rule and make table labels clear about it (use `Paid at` / `Refunded at` / `Booked on` / `Charged at` / `Attempted at` for the time column).
2. Make every table row render its own transaction amount as the hero column:
   - `in` row: payment amount (or grouped sale total)
   - `out` row: refund amount
   - `failed` row: failed/abandoned amount
   - `owed` row: `totalDue` as hero, with `balance` and `openExtras` listed in the detail
   - `extras` row: charge amount
   These values already exist in the row object (`line.amount`, `refundAmount`, `totalDue`, etc.). The table just does not render some of them today.
3. Fix refund duplication in the row data. Today `buildLines` puts the first refund of a booking on **every** captured payment row of that booking. For a grouped order, `synthHeader` then sums `refundAmount` across the members, so the same refund can show multiplied. Fix: attach the refund to exactly one payment row (or show it only in the Refunds tab and in the expanded detail). Keep CSV/PDF output unchanged and run `tests/unit/export-accuracy.test.js`.
4. Add a `shut` boolean to owed lines in `buildLines`. `buildLines` already receives `closures` and `courtSport` and has `coveredBy(...)`, so this is pure row data. Exports ignore extra fields. Then owed rows can show `Block shut — cannot collect` right in the row.
5. Derive the per-tab `State` in the table from the row: `owed` = shut or not; `extras` = paid when `method` is set; `failed` already comes from the section.
6. Grouped order rows: add `Mixed` when members have different methods; keep amount = sum of member payments.
7. Tests to run after table/row changes:
   - `tests/unit/reconcile-lines.test.js`
   - `tests/unit/money-groups.test.js`
   - `tests/unit/export-accuracy.test.js` (confirm exports did not break)
   Do not edit `lib/money-csv.js`, `lib/money-pdf.js`, or `app/api/super-admin/reconciliation/route.ts`.
8. Check live data for the known hygiene items in `ROADMAP.md` (old refund-done bookings with no refund row, stale order `paidPaise`) before treating displayed totals as wrong.

---

## 5A. Data-correctness audit (table section only)

**Rule for the rebuilt table:** with mode filter `All`, the rows on a tab must add up to that tab's total, and the row count must match the tab count. These numbers come from the same source as the stat cards.

**How this was checked:** code read of `money-day.tsx`, `buildLines` / `tallyDay` in `lib/reconcile.js`, and `lib/money-groups.js`. The three existing unit test files pass (15 tests). A temporary edge-case check ran the real row builders on small sample days (file removed after). Items A–F were reproduced; G–I are from code reading.

### Confirmed bugs to fix during the remodel

**A. Grouped order doubles booking Total and Paid when one booking has two payments under the same order.**
`record-payment` reuses the booking's order id for a balance or top-up payment. `buildLines` writes one `in` row per payment, each carrying the booking's `total` / `paid`. `synthHeader` adds those fields across members, so the booking figures are counted once per payment.
- Proof: booking total ₹1,000, paid ₹1,000 as two ₹500 payments under one order → header Total ₹2,000, Paid ₹2,000, Amount ₹1,000.
- Fix: for `total`, `paid`, `balance`, `totalDue`, `openExtras` sum **once per booking** (dedupe by `bookingId`); `amount` stays the sum of payment amounts.

**B. A refund repeats on every payment of the booking, and a grouped header multiplies it.**
`buildLines` puts the booking's first refund on every captured payment row of that booking. The table prints the refund badge, refund method and refund note on every such row. `synthHeader` then sums `refundAmount` across members.
- Proof: two payments of ₹500 and one refund of ₹1,000 → badges ₹1,000 on both rows; grouped header refund ₹2,000. The Refunds tab and `tally.outTotal` count ₹1,000 once.
- Fix: attach the refund to one payment row only (or keep it in the Refunds tab and the expanded detail); never sum `refundAmount` across members. Keep CSV/PDF input unchanged.

**C. Still owed rows do not add up to the Still owed tab total.** Two cases:
1. A fully paid booking with an open extra charge is in `tally.owed` (₹200), but `buildLines` makes no owed row because it only makes one when `balance > 0` → tab shows ₹200 and zero rows.
2. An order-wide open charge sits on a slot that is cancelled, while another slot of the same order is live. `tallyDay` counts it through `chargeIsLive`; `buildLines` skips it because the charge's own booking is closed → tab shows ₹200 and zero rows.
- Proof (both): `tallyOwed=20000`, `owedRows=0` / `owedRowDue=[]`.
- Fix: share one live-charge rule between `tallyDay` and `buildLines`, and make an owed row when `balance + openExtras > 0` (not only when balance > 0).

**D. Shut owed rows are not marked on the row.**
`tallyDay` computes `owedShut` and `owedShutCount`; owed lines carry no `shut` flag. The table only prints one summary line under the table. Also `owedShut` counts the balance only, not open extras sitting on a shut slot.
- Proof: `owedShutCount=1`, `owedRows=1`, `shut` field absent.
- Fix: add `shut` on owed lines with `coveredBy(...)`; mark the row "Block shut — cannot collect". Decide whether the summary line stays if every shut row is marked (keep it only if it adds info).

**E. Several tabs never show the row's own amount as the main number.**
- Refunds to hand over: row has `amount = paidPaise`, but the table never renders `r.amount` for this tab. The big number is `totalDue` (booking balance), which is unrelated and often ₹0.
- Money in: the payment amount is not shown. The big number is booking-level `totalDue`, often ₹0 on a paid booking.
- Refunds: the refund amount is only a small badge under a ₹0 `totalDue`.
- Fix: hero amount = the row's own transaction amount (`line.amount`); use `totalDue` only on Still owed. Already in the Statement Table plan (Section 4.4).

**F. An unpaid extra charge shows a payment method it does not have.**
`extras` row has `method = null` while pending; the table falls back to `firstHand` (the booking's first captured payment hand) → an unpaid charge reads as "Online" or "Cash".
- Fix: no `firstHand` fallback for extras (or owed) rows. Show `—` / `Unpaid`.

**G. The time column uses the server or device time zone, not the venue clock.**
`fmtStamp` calls `toLocaleDateString` / `toLocaleTimeString` without `timeZone`. Vercel runs UTC; the venue runs `Asia/Kolkata` (`lib/venue-time.js`). First paint can show UTC time and the browser can show device time (possible hydration mismatch).
- Fix: format with `timeZone: VENUE_TIME_ZONE` (`Asia/Kolkata`).

**H. Duplicate and misleading money columns.**
`Due` and `Total due` render the same `r.totalDue`; non-owed tabs still show booking-level `Due` / `Total due` next to a refund or failed payment. Fixed by the per-tab columns in Section 4.5.

**I. Smaller clarity issues.**
- `extras` pending status uses the red `pending` pill; an unpaid charge should read neutral amber "Unpaid".
- `failed` rows include `created` (checkout started, not failed). Label both clearly (planned "Not paid").
- The `State` column shows the booking status on Refunds and Failed rows, not the row's own payment state.
- Refund rows: the Method column shows the original collected hand (`firstHand`), and the Refund method column shows the refund hand. Keep this, but the header must name it per tab (planned).
- Legacy bookings with `paidPaise > 0` and no captured payment row have no `firstHand`; an `out` row then falls back to the refund hand and shows the same hand in both Method columns.

### Known limitation that stays out of scope

- **Date basis:** rows come from bookings whose slot is on this day (`getBookingsByDate`), not payments whose timestamp is on this day. So a payment made today for a later slot is absent, and a payment made earlier for today's slot appears. Per the scope lock, do not change the date rule. The helper line says "for slots on this day" to keep the table honest.

### Checked and correct (by code reading)

- `in` row amounts add up to `tally.inTotal` (grouping keeps the sum).
- `out` rows add up to `tally.outTotal` (one row per refund).
- `failed` rows add up to `tally.failedTotal` (failed + created).
- `refundsOwed` rows use the same rule as `tally.refundsOwed`.
- Mode chip counts and pagination count entries (one per order), not expanded rows.
- Tab names, order, totals and counts stay the same after the remodel.

---

## 5B. Live audit of 15 Dec 2026 (read-only database check)

The Money page for 15 Dec 2026 shows 4 bookings for one player (08:00–12:00, Court 1, all paid). The table section shows these rows:

- Money in (4 entries, total ₹5,300):
  - `order_UBuuThpov6p5Ka` — advance, Amount ₹480, Total ₹2,400, Paid ₹2,400
  - charge payment "Broke bat" — Amount ₹500, no order
  - `order_UBvNpBrNwNV7ss` — balance, Amount ₹1,920, Total ₹2,400, Paid ₹2,400
  - `manual-mxn9jm33-vqu0lvdn` — counter sale, Amount ₹2,400, Total ₹2,400, Due ₹500
- Extras (2 entries, total ₹1,000): "Broke bat" ₹500 paid, "Booked bats" ₹500 pending.
- Still owed: tab total ₹500, entry count **0**, no rows.
- Money out / Failed / Refunds to hand over: empty.
- Tally: Money in ₹5,300, Expected ₹5,300, Gap ₹0, Owed ₹500. The headline totals add up.

### Frontend / table-display bugs

1. **Still owed tab says ₹500 but has zero rows.** The tab total comes from `tally.owed` (₹500 pending "Booked bats" on a fully paid booking) and the count/rows come from `buildLines` (no owed row because booking balance is 0). The Money in row for `manual-…` shows "Due ₹500" while its pill says Paid. Root cause is split logic between `tallyDay` and `buildLines`, shown by the table card.
2. **Booking Total and Paid repeat on two order rows.** `order_UBuu…` (₹480 advance) and `order_UBvNp…` (₹1,920 balance) both show Total ₹2,400 and Paid ₹2,400 because both cover the same two bookings. The columns add up to ₹4,800 for ₹2,400 of slots. Cause: `synthHeader` uses booking lifetime totals per payment order entry. The table needs the payment amount as the hero and booking values only in details.
3. **Time column uses device/server timezone.** All 15 Dec slot payments were made on 14 Dec, 5:24–6:13 PM IST. Without `timeZone: 'Asia/Kolkata'` in `fmtStamp`, a UTC server paints 11:54 AM and hydrates differently in an IST browser.
4. **Charge order link differs by tab.** The "Broke bat" payment has no order id. In Money in it shows no order and links to the booking. In Extras the same charge row carries `order_UBvNp…` (taken from the booking's latest payment) and links to that order.
5. **Pending charge pill says "Pending" in red.** An unpaid extra should read neutral/amber "Unpaid".

### Backend / data bugs (not frontend)

1. **Date basis: the 15 Dec page does not show payments made on 15 Dec.** It selects bookings whose **slot date** is 15 Dec (`getBookingsByDate`), and those 7 captured payments (₹5,300) were created on 14 Dec. Separately, 5 captured payments (₹1,760) were created on 15 Dec IST, but all belong to 16 Dec slots and do not appear. The page copy says "Money in is every payment that landed that day", which is not true. A fix touches the query, API, calendar dots, CSV and PDF, so it stays out of table scope until approved.
2. **Balance order has no document in the `orders` collection.** `order_UBvNpBrNwNV7ss` exists only on payment rows. `/api/payments/balance` calls `createOrder` but never `createOrderRecord`. The order room still opens from payments, but its header meta (source, method, customer name) is blank. Not a table bug.
3. **A balance payment creates a second order id for the same bookings.** The advance order (`order_UBuu…`) and balance order (`order_UBvNp…`) each show the same 08:00–10:00 slots, so the same two slots look sold twice in Money in. The advance order document says amount ₹2,400 while only ₹480 was paid on it. This is how the payment flow splits orders, not a table bug.
4. **Charge payment `pay-mxn8e9i4-a8ba68` has no `orderId`.** Row data falls back to the booking's latest order for the Extras row only.

**Bottom line:** the headline numbers for 15 Dec add up. The bugs are split between the table (columns, time zone, tab count vs rows) and the row-builder / payment flow (owed rows, grouped totals, split orders and date basis). The date-basis bug is the main one that makes the page show the wrong day's money.

---

## 6. Open questions for the owner (table section only)

1. **Row shape:** Is `When | Who | What | Slot | Method | Amount | State | Open` good for every tab? Anything the owner must see without clicking the row?
2. **Footer strip:** Remove it (recommended, it repeats the tabs and cards), or keep it?
3. **Rows per page:** 10 entries per page with Previous / Next — good?
4. **Detail level:** Is the expandable row acceptable for booking totals, order/booking ids, notes, and recorded by?
5. **Sort order:** Newest first for Money in / Refunds / Extras / Failed, and largest due first for Still owed — good?
6. **Full remodel vs quick fix:** Do the Statement Table remodel now, or Option C first?
7. **Grid view:** Optional follow-up only. Not part of this table redesign.
8. **Date rule:** Out of scope now. Keep slot-date rule for this table redo. If the owner wants cash-day numbers later, that is a separate change that touches exports, calendar dots, and the API.

---

## 7. Short summary

The work is **scoped to the table section only**. PDF, CSV, export panel, calendar, date picker, verdict band, stat cards, bottom explainer, and API stay untouched. The mode filter chips live inside the table card and keep their current behaviour and counts.

The remodel also fixes confirmed data errors in the rows (Section 5A): doubled booking totals on grouped orders, repeated and multiplied refunds, Still owed rows that do not add up to the tab total, unmarked shut owed rows, missing row amounts on some tabs, unpaid extra charges showing a payment method, and the time column using the wrong time zone.

The current table is hard to read because one 14-column table is reused for six different tabs. The main accuracy problems inside the table are:
1. The table hides the transaction amount and shows booking totals instead.
2. "Due" and "Total due" are duplicates, and the "Total due" column also carries refund/failed badges.
3. Refunds can show on every payment row of the same booking.
4. Shut-slot owed rows are not marked.

Recorded for context but **out of scope** for this redo: the slot-date vs money-date rule, refund-mode summary, and "Expected" label. These touch data, cards, calendar, or exports. They change only if the owner asks separately.

Recommended direction (table section only): the **Statement Table**. One short row per money event, one big amount per row, tab-specific columns in a constant order, a plain helper line per tab, details in an expandable row, 10 entries per page, and the duplicate footer strip removed. The old 14-column table goes away. This also fixes the real display bugs: the transaction amount is hidden, Due/Total due repeat, the same refund repeats (and can multiply on grouped orders), and shut-slot owed rows are not marked.
