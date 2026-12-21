# Saif Sports — Final Build Roadmap

> Companion to `STACK.md`. Every requirement from `resources/project-features.pdf` is mapped below.
> **Label key:** **[BRIEF]** = specified in the brief · **[ENG]** = engineering decision, not a brief requirement.

## Ground rules

- **Nothing hardcoded.** All content flows from `data/mock/` via `data/site.js`; JSX holds structure only. **[ENG]**
- **Mobile feels like a native app.** Bottom tab bar, ≥44px targets, press states, `dvh` + safe-area, bottom sheets, sticky CTAs, standalone PWA from day one. **[ENG]**
- **Mocks first.** Every external dependency (MongoDB, Razorpay, WhatsApp, Web3Forms) sits behind an adapter with a mock provider, so no phase blocks on keys. Media is self-hosted. **[ENG]**
- **Public website vs dashboard.** `/`, `/about`, `/enquiry`, `/events` are public brand pages per brief §3 (content-rich, no login, navbar with public links + Login + Install App). All functionality (Book / Pending / Profile) lives only inside the dashboard after login; the bottom tab bar renders on dashboard routes only. Dashboard gets its own authenticated header in Phase 2. **[BRIEF]**
- **Optimizations never change features** (see `STACK.md` §15).

## Optimization timing

**Structural — Phase 0, never defer.** Deferring these means data migrations, customer-facing bugs, refunds, or rewrites:
indexes + partial unique index + `disabledDays`; `data/site.js` doorway + mock provider; `lib/media.js` / `lib/payments.js` / `lib/notify.js` adapters; `images.unoptimized: true` + self-hosted `/media/*`; no runtime image optimization; money in paise; hold lifecycle (transaction + idempotent create); webhook idempotency + fast-200 + `after()`; cache allowlist + `no-store`; Docker hardening + health-gated deploy; hydration laws + `server-only`; `writeConcern` / `readConcern: majority`.

**Tuning — Phase 8, safe to defer.** These are config edits and local tweaks with no data migration and no customer impact:
VPS tuning (swap/zram/`swappiness`/`oom_score_adj`/sysctl/`noatime`/logrotate); Caddy compression + HTTP fine-tuning; bundle cleanup (`knip`/`depcheck`, `next/dynamic`, bundle analyzer); React micro-opts (`React.memo`, `useMemo`/`useCallback`, `useDeferredValue`); caching polish (`use cache`/`unstable_cache`/`revalidateTag`); CSS micro-opts (`contain`, `content-visibility`, `will-change`); monitoring thresholds; backup restore drill; image variant + orphan-cleanup polish.

---

## Current status — 2026-12-07

- **Admin dashboard shipped (2026-12-07, BRIEF §7.1):** the Admin role now has its
  own console with the three pages the brief asks for. `/admin/bookings` is
  **Bookings** — BRIEF §7.1's “Ongoing Orders / Pending Payments (entry page)”,
  running the very same console the Super-Admin uses: month calendar with live
  dots, day navigation, counter search, paging, order rows with avatar, status
  pill, slots, totals, extra charges and the inline cancel — scoped to the two
  categories the brief gives the Admin, **Active** (ongoing bookings) and
  **Pending** (money still owed). The forever history tabs (All, Paid,
  Cancelled, Refund done) stay with the Super-Admin (§7.2 Transactions
  Calendar). Every row opens the shared order room with the extra-charge,
  manual payment, no-show cancel and refund-done tools. `/admin/calendar` is the
  **weekly calendar** — today + 6 days on the venue clock, one column per day
  with bookings, pending orders, collected and due, and a walk-in booking sheet
  that reads the same `/api/availability` the players see. `/admin/profile` is
  the Admin's own details — **read-only**: name, phone, role, joined, last login
  and account id. The Admin never edits their own username, phone or password
  from the console; account changes and resets stay with a Super-Admin on the
  Admins screen. The Admin sidebar carries exactly
  the three pages BRIEF §7.1 names — Bookings, Calendar, Profile, and nothing
  else: BRIEF §7.1 says "Admins use the pages above as described in this
  report", while the forever bookings history (§7.2 Transactions Calendar) and
  the users/players list (§7.2 Users List) are Super-Admin pages, so the Admin
  gets neither the history tabs (All, Paid, Cancelled, Refund done) nor an
  `/admin/players` directory. `/admin` redirects to `/admin/bookings`.
  The Admin reaches every order the brief gives them — live ones from the
  bookings console and the weekly board, with the shared order rooms carrying
  the extra-charge, manual-payment, no-show-cancel and refund-done tools. Sport
  config stays Super-Admin-only per BRIEF §8. **One brief line is not built:
  rescheduling a booking into a free slot — it appears in brief but in
  neither ROADMAP nor STACK, so it stays out of scope until the owner rules
  on it.**
- **Admin door + profile (2026-12-06):** `/admin/login` stays the clean single-column staff
  door — the existing phone + password form, a fixed `+91` prefix and paste normalization.
  The added marketing panel, cross-door copy and back-link were removed on owner request.
  `/admin/profile` is a read-only own-details page (name, phone, role, joined, last login,
  account id, access note); password resets stay with a Super-Admin, matching the brief's
  "nothing fancy". Admin-only Console/Profile tabs are now in the staff chrome (the weekly
  calendar joined them on 2026-12-07); Super-Admins
  do not see them. Logout now returns each role to its own door: Admin → `/admin/login`,
  Super-Admin → `/super-admin/login` (verified on the production build). All three login
  doors now carry the same **Back to home** pill, driven by their page copy. Verified with a
  temp Admin: login → `/admin`, profile → correct details, both tabs visible; Super-Admin
  sees neither. **232/232 tests across 42 files**, `tsc`, ESLint and `build:prod`
  (**76 routes**) pass.
- **Scroll-progress line removed (2026-12-06):** the fixed top gradient tracker is gone from
  the public pages on owner request; `ScrollStroke` and its layout mount were deleted.
- **Working tree:** the Razorpay Checkout pass is committed on top of **`858bf44`** (the
  Super-Admin Enquiries inbox + browser-side Web3Forms delivery), which itself sits on the
  Site Config page CRUD, Events media system, and cross-cutting auth/chrome/money/ImageKit
  fixes. The
  dev server is running at `http://localhost:3000` after a restart cleared a stale Turbopack
  module namespace (Next may respawn the listener, so treat the PID as ephemeral).
  **Deployment:** `https://saif-sports.vercel.app` is live and Atlas is connected; it uses
  the **same `saif-sports` Atlas database** as local — there is no separate staging database
  yet.
- **Razorpay Checkout complete (2026-12-05):** both payment surfaces now open
  Razorpay Checkout — the booking sheet auto-opens it after reserve, and the Pending/receipt
  Pay buttons open it on tap. `POST /api/payments/verify` is CSRF/session/ownership-guarded,
  verifies the `order_id|payment_id` HMAC with the server-side Key Secret, and applies the
  capture through the same idempotent `applyCapture()` as the webhook. Only the public Key ID
  reaches the browser. A live `payment.failed` webhook is now retryable and does not cancel the
  order mid-Checkout; mock-capture stays Mock+dev-only. Test-key E2E passed: full payment,
  duplicate verify, duplicate webhook, advance + balance payment, browser Checkout
  open/dismiss, and the Mock booking/Pending flows. Every temporary user/order/booking/payment
  row was removed and Payments was restored to Mock.
- **Settings diagnostics + build modes (2026-12-05):** the Super-Admin integration tester now
  runs the values **currently in the form**, including unsaved secrets, and returns a
  per-check report instead of one line. Payments checks the Key ID, Key Secret (used
  server-side, never echoed), Razorpay auth, test/live key mode, and the **real Razorpay
  webhook config** via `GET /v1/webhooks`: exact URL, active state, required events and
  secret existence. It also verifies the **latest real Razorpay delivery signature** against
  the tested secret; with no real delivery it fails and says what to trigger, instead of
  passing a self-signed probe. WhatsApp checks the token, phone number, WABA and both
  templates; Media checks the private key, endpoint and public key; Email sends the real
  browser-side test message. `npm run dev:mock|dev:prod`, `build:mock|build:prod` and
  `start:mock|start:prod` select the data provider per command, so `.env` no longer needs
  editing for mock vs production runs.
- **Payment-flow hardening (2026-12-05):** the booking sheet no longer preselects a payment
  type; Pay now stays disabled until Advance or Full is chosen, and Checkout opens only after
  that explicit choice. Added `POST /api/payments/reconcile` as a pull fallback: if Checkout's
  handler or webhook is late/lost, the client polls Razorpay's order payments and applies an
  already-captured payment through the same idempotent path. Added the signed
  `/api/payments/callback` redirect so successful payments land on the receipt. A real
  test-mode Mastercard payment (test card + OTP) completed end to end and marked the booking
  paid. Test-mode UPI QR is not scannable by real UPI apps; use Cards or the test UPI ID.
- **Cancel + venue clock (2026-12-05):** the payment sheet now has an explicit **Cancel
  payment** action; closing the sheet or backdrop also cancels an unpaid order. New
  `POST /api/payments/cancel` checks Razorpay for captured/authorised money first, then
  releases the intent + holds through the same failed-capture path, so the slot returns to
  free immediately. Slot/date decisions now use a fixed **Asia/Kolkata** venue clock on
  server and client; Vercel running UTC no longer leaves 9 AM/8 AM bookable at 10 AM IST.
  A slot becomes elapsed at its start minute, the board refreshes once a minute, and an
  elapsed submit shows “That slot has already started” and clears the pick instead of
  failing the sheet.
- **Cancel race + test QR (2026-12-05):** closing/cancelling while `checkout.js` is still
  loading no longer reopens the gateway. Each launch has an `AbortController`; cancel/close
  aborts it, and the stored Razorpay instance is closed if it already exists. Test-mode UPI
  QR is now hidden in Checkout (its sandbox VPA is rejected by real UPI apps), leaving
  Cards/Netbanking/Wallet for testing; live keys keep the real UPI QR. Verified with the
  script deliberately blocked: after cancel the intent/holds were 0 and no visible gateway
  opened (only a hidden 0×0 preload iframe).
- **WhatsApp confirmations hardened (2026-12-05):** booking confirmations now send to
  player and admin independently, with E.164 (plus-country-code) recipients, configurable
  template language (default `en_US`), formatted sport/date/time/INR values, per-recipient
  retries only for network/429/5xx, Meta error code/subcode logging, and player delivery even
  when the admin number is missing. The integration tester can read WABA templates and
  reports language/status/body-parameter count (OTP needs 1, confirmation needs 6). Current
  blocker: the saved Meta token is rejected with `API access blocked`; Notifications remains
  Mock until a working system-user token and WABA id are saved.
- **Verified (2026-12-05):** `tsc --noEmit` clean, `eslint .` clean, **217/217 tests across
  39 files**, and green `build:mock` + `build:prod` builds with **76 routes**. Playwright covered the new Home/About/Enquiry/Events CRUD editors (save,
  restore), event uploads + image compression on/off + the 6-photo cap + 3 reels/10s, an
  88-second source paused at exactly 10s, public carousel controls/inert slides, progressive
  asset loading (0 video tags and only covers on first paint), the silent 401/refresh retry,
  the money decade calendar/report date sync, clean hydration after a dev-server restart,
  and the complete public enquiry form -> Super-Admin inbox -> search -> detail -> mark
  read -> archive -> restore flow. The browser-side Web3Forms request was captured with
  `name`, `email`, `phone` and `question` fields. Earlier Playwright coverage was green in
  prior passes: both staff doors, role redirects, admin/player CRUD, booking/payment
  pagination + filters, directory search, profile email/phone/password, mobile layouts and
  no horizontal overflow. The production build now passes with **76 routes**.
- **Site Config page CRUD complete (2026-12-04):** Home, About, Enquiry, Footer and Events
  are now real editors, not snapshots. Each has page-copy fields, live preview, dirty/reset/
  sticky save, required validation, toast feedback, CSRF/rate-limited/audited
  `GET|PATCH /api/super-admin/site-config/<page>` routes, mock + Atlas persistence and
  `revalidatePath` on save. Home editor exports the shared field/card/media components reused
  by the other editors. Enquiry schema rejects empty critical copy. Footer links are shared
  with the navbar; footer logo clipping/size is fixed; ImageKit brand-logo uploads now
  overwrite one stable `brand-logo` file instead of piling up copies.
- **Events media system complete (2026-12-04):** every event carries exactly **3 reels
  (10s max)** and exactly **6 photos**; the schema enforces unique ids and non-empty copy.
  Admin supports page-copy editing, section/event CRUD + reorder, auto-open new events,
  three fixed video slots with browser duration probing (uploads and pasted URLs), a visual
  six-photo grid, per-photo replace/clear/reorder, bulk multi-image upload, default media for
  new events, an on/off image-compression switch, cover badge, live preview and
  `event-photo`/`event-video` ImageKit folders. Public `/events` now has full-width feature
  cards, a multi-event carousel (arrows, counter, dots, touch swipe, inert off-screen slides),
  a cinematic reel mosaic built from the existing cover, and a Videos/Photos viewer with
  10-second playback cap, captions, keyboard controls and progressive thumbnails. Asset
  loading is on demand: no video tags on the page, covers lazy-load, the carousel fetches only
  active +/- one cover and the mosaic reuses that cover. The old gate-sign default reel
  (`landscape-video-1.mp4`, visible "SAIF SPORTS CLUB" board) was replaced with the on-brand
  player clip (`landscape-video-2.mp4`) in mock and Atlas. A stale-SSR hydration error after
  the carousel change was fixed by restarting the dev server; a fresh-context check reports
  zero hydration/console/page errors.
- **Cross-cutting fixes (2026-12-04):** silent 401/refresh race fixed (`authedFetch` retries
  once after an expired refresh; `refreshBoost` rejects expired stored refresh tokens);
  staff/player chrome refreshes identity/tabs immediately after login; Money calendar is a
  professional decade year-grid (1900–2100) and the report Day/Month/Year fields follow the
  calendar-picked date; ImageKit accepts broad image/video formats with one tidy folder tree
  (branding, home hero/posters/videos, home experience/first-visit, about hero/owner/videos,
  sports covers, events photos/videos, site); Payments and Notifications keep independent
  Mock/Live switches while Media (ImageKit) and Email (Web3Forms) are live-only. Integration
  test results at that time: Payments OK, Media OK, **WhatsApp HTTP 400 "API access blocked."**,
  Email key missing; the 2026-12-05 pass added browser-side Web3Forms delivery.
- **Enquiries inbox + Web3Forms complete (2026-12-05):** `/super-admin/enquiries` is a
  Super-Admin-only inbox with a nav entry, total/new/last-received stats, search across
  name/email/phone/question, All/New/Read/Archived filters with counts, 8-per-page paging,
  enquiry cards, a detail sheet, visible Email/Call actions (mailto/tel), mark read/unread,
  archive/restore and a missing-email-key warning. Statuses are `new|read|archived`;
  `GET|PATCH /api/super-admin/enquiries` is CSRF/rate-limited/audited and never deletes.
  Public submissions store `status:'new'`; older rows default to new. Web3Forms moved from
  a server-side call (Cloudflare `403 Just a moment...`) to the browser-side path after
  storage; the payload includes `access_key`, `subject`, `from_name`, `name`, `email`,
  `replyto`, `phone` and `message`, and the settings Email test uses the same browser path.
  The settings hint explains domain allowlisting; email saves revalidate `/enquiry`.
- **Current data (2026-12-05):** the Atlas `events-page` document is migrated to 6 photos +
  3 videos per event; it currently holds **4 events**, including the owner-created
  **"LOL Events 2"** (left untouched). All event reels now point at the on-brand player clip;
  no mock/Atlas event or mock home data references `landscape-video-1` (the unused MP4 still
  sits in `public/videos/` and can be deleted on owner order), and no E2E test content
  remains. Home/About/Enquiry/Footer test edits were restored. A live public enquiry is in
  the inbox and was left untouched. `tsc`, ESLint and **217/217 tests** are green.
- **Still open (2026-12-05):** event **video** compression is not implemented (images only;
  videos keep the 10-second cap and upload as-is); owner should replace the default sample
  reels/photos with real event media. Password-viewing policy is still unresolved: the brief
  asked for encrypted-vault viewing, while the console currently supports set/reset only.
  Older roadmap items still open: holes #10/#11, the five 22 Nov refund-done rows with no
  refund record, two stale order-row paid totals, `npm run migrate` for the
  `bookings.orderId` index + 24h `manualIdem` TTL, bulk payment option B, Razorpay **live**
  keys (test-key checkout is verified), WhatsApp live key, Phase 6 weekly calendar, Phase 1
  robots/sitemap/JSON-LD and Lighthouse/axe.
- **Brand renamed to Saif Sports:** removed the old suffix from every brand string in
  mock content, page content, testimonials, metadata, docs and the live Atlas documents;
  the logo artwork now reads **SAIF SPORTS** and ships under a fresh
  `saif-sports-logo.png` path so cached `/logo.png` requests cannot resurrect the old
  wordmark. PWA icons were regenerated under fresh `saif-sports-*` names and the manifest
  updated. Every visible “club” reference is gone; only the real external Instagram handle
  still contains it. The navbar desktop live preview now always shows its links and CTA
  at every editor width instead of disappearing under the responsive breakpoint.
- **Navbar editor with full CRUD:** `/super-admin/site-config/navbar` is now a live editor
  for brand name/area, logo, public links, CTA labels, mobile-menu labels and install
  copy. Links support add, edit label/destination, delete and reorder; destinations are
  restricted to valid internal paths and duplicates are rejected. The logo uploads through
  the existing media adapter — ImageKit in live mode (`/saif-sports/brand`, resized to 512
  WebP) and a compact data URL in mock mode — with preview, replace and reset. Saving writes
  `settings/site` + `settings/ui` together behind CSRF, schema validation, rate limiting
  and audit; the public navbar, mobile drawer, footer brand and metadata pick up the new
  values immediately. Editor includes live desktop/mobile previews, dirty/reset/save state
  and responsive fields. Playwright exercised read → logo upload → link move/remove/add →
  save → live-page reflection, then restored the original config. Production build covers
  the new API; **153/153 tests across 25 files**.
- **Site Config rebuilt as a hub (upgraded 2026-12-04):** the old booking/integrations
  overview is gone. `/super-admin/site-config` now shows six cards - Home, About, Enquiry,
  Events, Navbar and Footer - each opening its own page under
  `/super-admin/site-config/*`. Public-page cards originally opened read-only snapshots
  (hero, sections, testimonials/FAQs/forms/collections) with a **View live page** link;
  the **2026-12-04 pass replaced every public-page snapshot with a full editor** (see
  current status + build log). Chrome cards show navigation labels/links, brand, footer
  headings, address and socials. Pages share a gradient shell, stat strip, content
  cards and a back link. Verified all seven routes 200, card navigation via Playwright,
  mobile/desktop screenshots, and a full 65-route production build.
- **Admin team screen rebuilt:** `/super-admin/admins` now has a searchable, sortable,
  paginated directory with total/new/latest stats, admin cards, a live create preview,
  show/hide password controls, and full read/edit/delete dialogs. Detail view exposes
  account ID, role, added date, last update and last sign-in. The admin login route now
  records `lastLoginAt` best-effort, and create/update responses carry timestamps.
  Playwright ran the complete create → read → search → edit (name, phone, password) →
  admin login/read-only gate → delete flow; temporary accounts were cleaned up.
- **Docker build fixed:** the builder now copies `package-lock.json` and runs
  `npm ci` instead of resolving the tree from scratch with bare `npm install` (npm 10's
  Arborist crashed with `Cannot read properties of null (reading 'edgesOut')` before any
  app code was copied). Added `.dockerignore` for local `node_modules`, `.next`, env files
  and test output, plus `HOSTNAME=0.0.0.0` so the standalone server binds correctly in
  the container and a writable `/app/.next/cache` tmpfs for ISR revalidation under the
  read-only root filesystem.
- **Player room + directory search (latest):** every directory card opens
  `/super-admin/players/[phone]` for registered players and manual counter buyers alike.
  The room shows account, bookings, payments and charges, with Super-Admin-only CRUD
  (name, phone, email, tagline, password, avatar/backdrop). Changing phone rewrites the
  player's bookings/orders, deleting the account preserves history, and manual buyers get
  a prefilled **Create player account** action. Booking history pages 8 at a time and
  payments 6; booking filters cover status, balance due, online/manual, sport, date range
  and free text, while payment filters cover status and text. Status counts and
  source/sport option counts are faceted against the other active filters, so they update
  as filters change; **Search** submits typed text and **Clear filters** resets everything.
  Directory search now uses a submit button (and Enter) instead of debounced typing.
  Email is optional and record-only: captured at signup, editable by players and
  Super-Admins, unique/lowercased, safely clearable, never used for login/OTP.
- **Done since the previous log:** smart counter search (name or phone fragment, any date);
  order-status categories (All / Active / Paid / Pending / Cancelled / Refund done with live
  counts); premium one-order cards on the staff Bookings page; truthful **"Not charged"**
  labels for pending charges on closed slots/orders; per-slot Booking cell on Money;
  split-payment labels in CSV/PDF; whole-order restore; exactly-10-digit counter phone;
  10,000-booking safety cap with a visible truncation notice; **counter extras in the sale
  form** (registered players can leave a line pending in the app, walk-ins pay the whole
  handover now); **registered phones use the account name** — the typed name is optional and
  ignored for a player, while a new walk-in still needs a name; **player pay-extra fixed**
  — a whole-order pay tap now skips cancelled slots instead of 422ing on them; **player
  dashboard is order-based** — one card per sale, one shared owed figure on `/dashboard`
  and `/pending`, paid upcoming separated from owed, and shut balances moved to
  refund-to-follow instead of "you owe"; **player pending UX rebuilt** — instant
  To pay / Paid / Shut / History tabs with order counts, a sticky filter rail,
  client pagination, category empty states, overdue tags, singular/plural labels,
  one compact card per sale (slot-status chips, extras, cancelled reason and money
  kept, settled/paid/shut/history variants) and one Pay button per order; the
  receipt back arrow returns to the exact pending category, each payment is
  labelled with its slot and advance/balance, and each pending slot shows its
  own paid/balance split. **Balance-payment unit tightened:** app orders are
  whole-order only; a `bookingId` request for a booking that has a captured
  sale payment or its own order id returns 422 `order-payment-required`, and a
  balance-order/charge-order id returns 422 `order-mismatch`. Legacy bookings
  with no parent order still pay by `bookingId`. Order grouping also falls back
  to `booking.orderId` for zero-advance sales. Verified live: the 11:00 slot's
  booking id and its balance-order id both return 422, no payment written.
  The booking screen's picked-slots bar now reserves bottom space (`pb-40
  md:pb-28`) so Court 2/3 rails scroll clear of it. Live player ledger:
  **6 owed orders / ₹7,890; 1 paid / ₹5,400; 2 shut (₹180 + ₹500); 24 history.**
  Route coverage: 6 tests; **136/136 tests across 22 files**. Verified live at
  320–1440px: no horizontal overflow, filters switch without navigation, no
  console or hydration errors.
- **Integrations moved into `/super-admin/settings`:** Payments (Razorpay key id,
  key secret, webhook secret), WhatsApp (admin phone, token, phone id, business
  account id, OTP/confirmation templates, OTP expiry), Media (ImageKit public key,
  private key, URL endpoint) and Email (Web3Forms access key, owner email) now save
  to the `integrationSettings` singleton; provider keys were removed from `.env`.
  Secrets are AES-256-GCM encrypted at rest, and the Super-Admin view returns the
  decrypted values so the owner can see every key in plain text (intentional
  security tradeoff for one role). One global **Mock / Live** switch replaces the
  per-provider toggles: Mock uses every mock adapter, Live uses Razorpay + WhatsApp
  + ImageKit + Web3Forms together, and Live is refused until every required key is
  present. The webhook URL is editable and saved with the Payments section. “Test
  saved live keys” checks the saved credentials even while Mock is selected (no
  payment/message is sent) and reports the real provider code with a matching HTTP
  status. A Playwright pass confirmed the mode buttons, visible key values on all
  four tabs, Razorpay/ImageKit connection success, the WhatsApp provider rejection,
  and a blocked Live attempt. **136/136 tests across 22 files**, including vault
  round-trip, secret save/keep/clear, webhook URL editing, and Mock/Live coverage.
- **Env cleanup:** `.env`/`.env.example` now keep only `NEXT_PUBLIC_APP_URL`,
  `DATA_PROVIDER`, MongoDB, JWT/CSRF/vault boot secrets. Removed `NODE_ENV`, unused
  `NEXT_PUBLIC_APP_NAME` / `NEXT_PUBLIC_VENUE_AREA`, the TTL overrides (defaults are
  15m/30d), stale provider comments, seed-admin credentials, and a stray `\` line.
  Every provider key now comes from the dashboard; the first Main Super-Admin is
  created once with `npm run main-admin`, never from `.env`.
- **Super-Admin team:** new `/super-admin/super-admins` page (main-only) with the
  Main spotlight, team list, create, edit and remove. The Main can override its own
  email/password; other Super-Admins can be edited/removed, the Main cannot be
  removed. Passwords are hashed and accepted from 8 characters. `superadmin1@gmail.com`
  is the current Main. The nav is now **Money → Sports → Bookings → Players →
  Super Admins → Settings → Site Config**, and a successful login lands on
  **Money** for Super-Admins (`/super-admin/login`) and **`/admin`** for Admins
  (`/admin/login`).
- **Admin accounts + separate doors:** `/super-admin/admins` (Super-Admin only) now
  creates/edits/removes role `admin` accounts through `/api/super-admin/admin-accounts`.
  **`/admin/login`** is phone + password and accepts Admin accounts only; **`/super-admin/login`**
  is email + password and accepts Super-Admin accounts only. Each door rejects the
  other role, and the APIs are split (`/api/admin/login` vs `/api/super-admin/login`).
  Admins land on the new **`/admin`** console; Super-Admins land on Money. Admin accounts
  are unique by sparse phone, Super-Admins by sparse email. The Admins page uses a
  two-column list + create panel with the same 8-character password floor, hashed at rest
  and never returned. The sidebar nav is independently scrollable on desktop and in the
  mobile drawer, with identity and Logout pinned.
- **Player mobile logout:** `/profile` now has a mobile-only **Session → Log out** card
  below the security section. It clears the refresh session, access cookie, and cached
  `saif-me`, shows the signed-out toast, and returns to `/login`; desktop keeps the
  sidebar logout. Verified at 390px with no overflow.
- **Admin landing:** `/admin` is a clean Admin-only console with Bookings / Players /
  Sports cards and no public navbar/footer. Its cards currently reuse the shared staff
  screens under `/super-admin/*`, which allow the Admin role; admin-specific URLs
  (`/admin/bookings`, etc.) are still a later refactor.
- **Performance pass:** the month reconciliation buckets each month's rows once
  instead of filtering the whole month 28–31 times, runs independent database reads
  in parallel, and keeps the same tallies (verified old-vs-new identical). Admin
  create/update hash and uniqueness-check in parallel and return only the changed
  row instead of re-listing the team. A stale Atlas primary now resets the Mongo
  client and retries once instead of poisoning every request until restart. Vite's
  test cache moved to the OS temp folder so Turbopack no longer watches it.
- **Still open (small):** hole 10 — a legacy sale with no payment/order row must open its
  slot room instead of `/orders/<booking-id>` (zero affected rows today); hole 11 —
  calendar dots should follow orders, not slots. Data hygiene: five old 22 Nov
  `refund-done` bookings have no refund row (₹3,320 collected), and two order rows
  carry stale `paidPaise` (₹450 vs ₹1,170 and ₹960 vs ₹1,920); player money uses the
  booking/payment ledger, so no displayed total is wrong.
- **Feature ownership (locked 30 Nov):**
  - **Weekly calendar → Admin only** (rolling today + 6 days). The Super-Admin has
    the transactions calendar and editable calendar instead; no duplicate weekly board.
  - **Transactions + editable calendars → Super-Admin.** **[BRIEF]**
- **Feature-first plan (owner decision):** finish the functional app before live-key
  and launch work.
  1. Admin weekly calendar + Admin profile.
     - ~~Admin login enhancement + Admin profile~~ **Done 2026-12-06** — clean Admin door
       with phone prefix, own-details profile, Admin-only tabs.
     - ~~Admin dashboard~~ **Done 2026-12-07** — `/admin/bookings` (**Bookings**:
       the Super-Admin bookings console scoped to Active + Pending; `/admin`
       redirects there), `/admin/calendar`
       (weekly board, today + 6 days, walk-in booking sheet), `/admin/profile`
       (own details, read-only).
  2. Admin-specific `/admin/bookings`, `/admin/players`, `/admin/sports` routes.
     - ~~Bookings + players~~ **Dropped 2026-12-07** — BRIEF §7.1 gives the Admin
       only three pages ("Admins use the pages above as described in this
       report"), and BRIEF §7.2 makes the forever bookings history and the
       users/players list Super-Admin pages. Both were built, then removed on
       owner order; the Admin reaches live orders from the console and the
       weekly board.
     - ~~Sports~~ **Dropped 2026-12-07** — the brief makes sports/courts/pricing
       Super-Admin configuration (BRIEF §8); the Admin API was already
       Super-Admin-only, so the Admin tab would have shown dead buttons.
  3. ~~Public-page content CRUD under Site Config + Events content.~~ **Done 2026-12-04** — Home/About/Enquiry/Footer/Events editors with live previews, APIs, schema validation, audit and mock + Atlas persistence.
  4. ~~Enquiries list~~ **Done 2026-12-05** (`/super-admin/enquiries` with statuses,
     read/archive and detail sheet). Player/admin password-viewing policy still open.
  5. ~~Razorpay checkout + signature verification~~ **Done 2026-12-05** — Checkout on both
     payment surfaces, `/api/payments/verify`, retry-safe failed webhooks, test-key E2E.
  6. Bulk payment option B.
  7. Then live-key configuration and Phase 8 hardening.
- **Deferred until features are complete:** Razorpay/WhatsApp/Web3Forms live-key setup.
  Current live blockers remain: a rejected WhatsApp token (`OAuthException 200: API access
  blocked`) and the missing `bookings.orderId` index + 24-hour `manualIdem` TTL. The Razorpay
  **webhook secret** and public webhook URL are now saved, and Web3Forms is configured.
  Razorpay key id/secret are valid **test** keys (`rzp_test_…`); real money needs `rzp_live_…`.
- **Live data (29 Nov 2026):** 71 bookings, 90 payments, **5 order rows**, 7 refunds,
  9 extra charges. Test player `Anish_king@2004` (`+919488990495`): 41 bookings grouped
  into 33 sales; 6 owed / ₹7,890 (₹960 + ₹960 + ₹960 + ₹930 + ₹800 + ₹3,280), 1 paid
  upcoming / ₹5,400, 2 shut / ₹180 + ₹500, 24 history. Every booking's `paidPaise`
  matches its captured slot payments; every extra-charge status matches its captured
  charge payment. The 30 Nov 4-slot sale is ₹3,280 due (₹2,880 balances + ₹400 bat);
  the 29 Nov 4-slot sale is ₹5,400 collected (₹4,800 slots + ₹600 bat) with one
  cancelled slot and ₹1,200 kept. The staff list/search is booking-driven on purpose,
  so every old sale still appears; an order row only adds method/source when it exists.

---

## Phase 0 — Project scaffolding & foundation

### 0.1 Repository & tooling
- Next.js 16 (pinned exact) App Router + TypeScript + strict ESLint; exact dependency versions only. **[ENG]**
- ESLint: `react-hooks`, import restrictions (client code cannot import `data/site.js`, `lib/db.js`, or secrets). **[ENG]**
- ~~Husky + lint-staged~~ — **not installed** (roadmap overclaimed; CI runs lint → typecheck → unit tests → build without local hooks). Install only on owner order. **[ENG]**
- `.env.example` (bootstrap keys only — provider keys live in `/super-admin/settings`), `.env` gitignored `600`; no `NEXT_PUBLIC_` secrets. **[ENG]**

### 0.2 Configuration
- `next.config.mjs`: `output: 'standalone'`, `images: { unoptimized: true }` (self-hosted local media), `optimizePackageImports`, headers placeholder. **[ENG]**
- `postcss.config.mjs` + `tailwindcss@4` CSS-first; `tsconfig` strict; path aliases `@/*`. **[ENG]**
- `vitest.config.ts`, `playwright.config.ts` present; **k6 race script landed** (`tests/k6/same-slot-race.js`, `npm run test:race` — 25 racers, 1 win / 24 taken, proven live). K6 install itself is a machine setup step (winget `GrafanaLabs.k6`), not a repo dependency. **[ENG]**
- Asset cleanup: rename `public/logo.jpeg` → `logo.png` (transparent PNG, keep alpha). **[BRIEF]** (logo exists; rename is housekeeping)

### 0.3 Design tokens
- `@theme` from `STACK.md` §14: navy/blue/red/page/section/tint/text; status colors; darken fixes `#15803D` / `#0F766E`. **[BRIEF]**
- Radius/shadow/spacing scale; focus-visible; `scrollbar-gutter: stable`; `motion-safe` / `motion-reduce`. **[ENG]**

### 0.4 App shell (native-feel baseline)
- Layout: metadata defaults, `next/font` Jakarta, viewport `viewport-fit=cover`. **[ENG]**
- Navbar: raw transparent lockup as the home link (logo-only, no brand text, Home tab
  removed — logo IS home), centred editorial links, red login pill (desktop), hero-language
  install button (mobile only), full mobile drawer. **Owner-directed deviations from the
  brief's "Download / Install App button in navbar": the owner ordered install mobile-only;
  desktop players book, they don't get a download prompt in the chrome.** **[BRIEF]** (install button required) + **[ENG]** (placement)
- Install prompt states: not-installed / installed / unsupported. **[ENG]**
- **Mobile bottom tab bar**: Book / Pending / Profile (≥44px, press states); desktop uses navbar. **[ENG]**
- `loading.js` skeletons (dimension-matched), skip link, semantic landmarks. *(Skeletons + toast / empty-state / error-boundary patterns **not built yet** — roadmap had claimed them; they land with Phase 2/4 flows.)* **[ENG]**
- PWA: `manifest.ts` (standalone, maskable 192/512, shortcuts mirror `ui.tabs` labels — zero hardcoded fallback names), Apple meta tags. **[BRIEF]** (PWA required; shortcuts from palette/STACK)
- Native feel: `dvh` + safe-area, `touch-action: manipulation`, bottom sheets for filters/payment. **[ENG]**

### 0.5 Data doorway
- `data/site.js` — server-only, typed fetchers + zod schemas + `DATA_PROVIDER=mock|atlas` (explicit switch, never silent fallback). **[ENG]**
- `data/mock/` — complete rows: site pages/sections, security question list, 14 avatars, 2 sports (Cricket/Football as one card + Badminton with 2 courts), courts, timings, prices, advance %, settings, users, bookings, payments, extra charges, enquiries, disabled days. **[ENG]**
- `lib/db.js` (pool `maxPoolSize:10` / `minPoolSize:2`); `scripts/migrate.cjs` - all `STACK.md` §3 indexes + `disabledDays` + **one Main Super-Admin bootstrap** (`npm run main-admin`); idempotent. **[BRIEF]** (brief asked 2 seeded; owner superseded with Main + console-created Super-Admins)

### 0.6 Provider adapters (mock-first)
- `lib/payments.js` — `createOrder`, `verifyCheckoutSignature`, `orderOwnerPhone`, `getCheckoutConfig`, `verifyWebhookSignature`, `normalizeWebhookEvent`, `applyCapture`; mock provider with real-shaped IDs/payloads; Razorpay Checkout in Live mode; **dev-only mock capture panel** (success/fail/expired-hold) in Mock mode, never available with Razorpay. **[ENG]**
- `lib/notify.js` — `sendOtp`, `verifyOtp`, `sendBookingConfirmation` (player + admin); **mock inbox page** (dev-only route), rate-limited, template-shaped. **[ENG]**
- `lib/media.js` — `uploadMedia`, `mediaUrl`; local uploads volume + `sharp` variants (`lib/local-media.js`), served by `app/media/[...path]/route.ts`. **[ENG]**

### 0.7 Docker & deploy skeleton
- Multi-stage Dockerfile (non-root); `docker-compose.yml` (Phase 1: app + Caddy); `Caddyfile` (TLS, zstd/gzip, security headers, proxy). **[ENG]**
- GitHub Actions → GHCR → VPS health-gated pull. **[ENG]**
- `/api/health`: reports DB connectivity + migration version. **[ENG]**

### 0.8 Contracts **[ENG]**
- API response shapes, status codes, error taxonomy. **[ENG]**
- Route tree + layout nesting. Public (no login): `/`, `/about`, `/enquiry`, `/events`. Player dashboard (login required, gate lands in Phase 2): `/dashboard` (slot-booking landing), `/pending`, `/profile`. Staff (role-gated): `/admin/*`, `/super-admin/*`. **[ENG]**

**Exit gate:** boots from mocks; installs as PWA; bottom nav works; hydration lint enforced; CI green; health reports DB + migration state.

---

## Phase 1 — Static pages **[BRIEF §3]**

- Shared `CloserCta` component (`components/closer-cta.tsx`) closes every public page **except Enquiry** (form pages end in the form, not a CTA). Each page passes its own copy.

- **Home** (brand advertising only: hero, venue showcase, sports showcase, how-it-works, CTA → login/dashboard — no booking interaction), **About**, **Enquiry** (Name, Email ID, Phone, Question → mock store), **Events** (Super-Admin-managed public page with full CRUD; no booking action; excluded from availability logic). **[BRIEF]**
- All copy via `getSiteContent()`; Enquiry POST with zod + error states. **[ENG]**
- **Language: English only** — all UI, content, and messages are English; no i18n layer. **[BRIEF]** (§1.1, §3)
- ISR + `revalidateTag`; metadata/sitemap/robots/JSON-LD; contrast fixes. **[BRIEF]** (SEO/a11y from STACK §11)
- **About** carries an Install-the-app guide (`#install-app`) with iOS (Share → Add to Home Screen) and Android (Install prompt) steps — the mobile hero download fallback links here. **[ENG]**
- Native feel: skeletons, press states, sticky CTAs, bottom sheets, reduced-motion. **[ENG]**

**Exit:** Lighthouse mobile >90 + axe a11y check on all pages; zero content literals in JSX (grep audit); Enquiry submission visible in mock super-admin feed (listing lands in Phase 7).

---

## Phase 2 — Auth & player profile **[BRIEF §4, §5.2]**

- **Register:** username (free text), phone + **WhatsApp OTP via mock inbox**, password, **tagline** (free text), **security question chosen from a list + answer**. **[BRIEF]**
- **Login:** phone + password. **Forgot password:** security-question recovery. **[BRIEF]**
- Security-question answers hashed (treated as a second password); attempt limit + temporary lockout; audit log. **[ENG]** (brief requires the flow; hashing/lockout are security decisions)
- **Profile:** avatar picker (14 transparent game-art portraits,
  `public/avatars/fighter-01..14.webp`), details, **phone editable +
  re-verification via mock OTP**, password + security question editable. **[BRIEF]**
  (Supersedes the 12-SVG draft — owner directed the fighter set.)
- JWT access (15 min) + rotating `__Host-` refresh (30 days, prod-only
  prefix) + **reuse detection → revoke all sessions**; RBAC claims; audit
  log; rate limits with retry-after messaging; CSRF double-submit. **[BRIEF]** (auth rules from STACK §5)
- Rate-limit + lockout reset on restart is a known limit (in-memory, one instance). **[ENG]**
- Super-Admin/Admin accounts are login-only (register can never create them);
  the Main Super-Admin is bootstrapped once with `npm run main-admin`, then the
  console creates the rest. Separate doors ship: `/super-admin/login` (email)
  and `/admin/login` (phone). Password viewing via encrypted vault + audit log
  remains with the Phase 7 users list. **[BRIEF]**

**Exit:** auth E2E on mocks; rotation/reuse tests pass; numeric keypad attributes (`inputmode`, `enterkeyhint`) on phone/OTP.

**Status (2026-11-17): Phase 2 COMPLETE except the super-admin sign-in
route (moved to Phase 3).** Register / login / recovery / profile
(avatar + details + phone + password + security), lockout, audit,
rotation + reuse, CSRF, `Retry-After` everywhere, keypad hints, and the
7-test E2E suite are all live and green (unit 14 + E2E 7).

---

## Phase 3 — Catalog + settings **[BRIEF §8]**

- Super-admin login route ships here (owner call): email + password,
  login-only, role-gated — the key to the settings area below.
  (Accounts are seeded since Phase 0; register can never create one.)

- Sports CRUD (add/edit/remove cards); court counts; slot timings/operating hours per sport; slot length per court (**default 30 min**); **court base price applies to all slots of that court**, with **per-slot price increase/decrease** and **"Apply to all"** resetting every slot to the common price. **[BRIEF]**
- Advance % **per sport + per court**. **[BRIEF]**
- **Booking window default 7 days**, Super-Admin controlled. **[BRIEF]**
- Disabled days + notes; **note visible to players, admins, and Super-Admin**. **[BRIEF]**
- **No offers/discounts feature** — price edits are the only lever. **[BRIEF]**
- **No per-sport/per-admin restriction** — state explicitly; RBAC tests assert absence. **[BRIEF]**
- Security-question list is content (mock); whether it is editable is an **[ENG]** decision — default: editable via Super-Admin settings.
- Server-side price/advance computation; cache allowlist + tag invalidation on every save. **[ENG]**

**Exit:** config edits propagate with zero code changes; disabled day blocks booking with note visible everywhere.

---

## Phase 4 — Booking core **[BRIEF §2, §5.1, §6]**

- **Dashboard** slot-booking tab: sport cards → date strip (**"Mon 9 Nov" format**, 7-day window) → per-court timelines (**"Pick a time slot" heading**, **grid/list toggle**, **3-hour rows** driven by operating hours, **red current-time marker with time label**, hatched past, blue-outline available, **"Court 1" / "Court 2" block headings per court**) → multi-slot/multi-court, **single-sport + single-date per session** → 5-min hold (partial unique index + transaction + idempotent "slot taken"). Booking screen has a **back arrow** in the header. **[BRIEF]**
  - **Owner deviations (directed, logged):** single continuous rail per
    court instead of 3-hour rows; grid/list toggle removed with its dead
    copy; SSE never built — freshness is refetch on date change + after
    every booking, polling/SSE deferred. **[ENG]**
- **Advance % weighted by slot price per court** for multi-court bookings. **[BRIEF]** (owner answer)
- SSE availability + refetch-after-mutation; slot grids never lazy/cached; pending-payments summary on landing page. **[BRIEF]** (pending summary required)
- **Player dashboard tabs:** Slot Booking, Profile, Pending/Active Payments. **[BRIEF]** (§5 lists all four) — ~~Events ("Coming soon" placeholder)~~ **removed on owner order (2026-11-20): events are a Super-Admin-managed public page with full CRUD, not a player tab.**
- Native feel: instant `useOptimistic` selection, sticky selected-slots bar above bottom nav, bottom sheet for payment option. **[ENG]**

**Exit:** k6 same-slot race — exactly one winner; hold expiry releases cleanly; one-handed mobile booking.

---

## Phase 5 — Payments + pending **[BRIEF §6]**

- Razorpay **advance / full** via mock adapter (success/fail/expired-hold paths). **[BRIEF]**
- Webhook verify + idempotency + fast-200 + `after()`. **[ENG]** (STACK §4)
- Mock confirmations to **player + admin** via Meta-template-shaped messages; retry + failure-log + staff-alert. **No other WhatsApp activity** — OTP + booking confirmation only. **[BRIEF]** (confirmation to both required; two-uses-only rule; brief §6: "sent to the player and to the Admin")
  - **Recipient rule (owner correction, brief §6 beats adapter convenience):** the admin recipient is the Admin side, not a fallback. Admin accounts now exist, but confirmations still use the venue admin phone saved in Integrations; routing to every Admin phone is a later enhancement. **[ENG]**
- Pending balances; player pays remaining from Pending Payments page. **No payment deadline** — the balance stays payable until settled or the booking is cancelled. **[BRIEF]** (§1.1 "Payment deadlines: None")
- Extra charges: added manually by Admin/Super-Admin; **no equipment price list — every
  charge is free-entered (what, how much, who, how paid)**; **two settlement modes** — (a) pending payment the player pays online, or (b) collected in cash and recorded in the player's payment record, noting it is an extra charge. **[BRIEF]**
- Extra charges editable in **pending and completed** orders; record **what, how much, who recorded it, how paid**. **[BRIEF]**
- **Cancel:** paid no-show booking cancelled by Admin/Super-Admin; amount not refunded; **pending balance removed from player's Pending Payments**. **[BRIEF]**
- **Whole-day cancel:** bookings kept; manual refund; Super-Admin marks each **"Refund done"**; booking + payment record stay in history; pending balance removed. **[BRIEF]**
- **No invoice/receipt** — Meta-template confirmation only. **[BRIEF]**
- Daily reconciliation vs mock settlement export. **[ENG]**
- Live-key swap (Razorpay) logged as pre-launch task. **[ENG]**

**Exit:** register→book→pay→pending→cancel/refund-done E2E; duplicate webhook books once; cancel removes pending balance; "Refund done" keeps history.

---

## Phase 6 — Admin dashboard **[BRIEF §7.1]**

- Ongoing orders / pending payments entry. **[BRIEF]**
- **Weekly calendar (Admin-only):** bookings + pending orders for each day, **today up to 7 days ahead**; weekly view. This is an Admin operations screen, **not a Super-Admin requirement** — the Super-Admin gets the transactions + editable calendars in Phase 7. **[BRIEF]**
- **Walk-in booking:** player name + phone, **no account created**; booked slot reflected in player's dashboard. **[BRIEF]**
- Manual payments; cancel paid no-show bookings (no refund). **[BRIEF]**
- **Walk-in payment:** created unpaid → settled via manual payment (cash recorded) or a Razorpay payment link. **[ENG]** (brief does not specify walk-in payment collection)
- Cash-settled extra charge recorded in the player's payment record, noting it is an extra charge. **[BRIEF]**
- Admin scope: no restriction per sport or per Admin. **[BRIEF]**
- Must stay in sync with players' calendar and slots. **[BRIEF]**
- **Admin profile:** own details, "nothing fancy". **[BRIEF]** (§7.1)

**Exit:** walk-in E2E; manual payment and cancellation rules verified.

---

## Phase 7 — Super-Admin **[BRIEF §7.2]**

- **Pending orders:** view + add additional charges; editable in pending and completed orders. **[BRIEF]**
- **Transactions calendar (read-only "forever" history):** filters on all fields; **CSV download with all columns, filters applied to export, cursor-streamed** (never truncated). **[BRIEF]**
- **Editable calendar (separate from transactions; no separate weekly board):** book manual slots; cancel paid no-show bookings; **disable all slots on a day + note visible to all stakeholders**; whole-day cancel keeps bookings, manual refund, "Refund done" marking. **[BRIEF]**
- Create admins / additional super-admins. **[BRIEF]**
- Settings: all §8 items. **[BRIEF]**
- ~~Public page CRUD (Home/About/Enquiry/Events).~~ **Done 2026-12-04** — Home/About/
  Enquiry/Footer/Events editors with live previews, APIs, schema validation, audit and
  mock + Atlas persistence. **[BRIEF]**
- ~~Enquiries: submissions listed.~~ **Done 2026-12-05** - `/super-admin/enquiries` lists
  every public submission with search, status filters, detail sheet and read/archive
  actions. **[BRIEF]** *(Player/admin password-viewing policy remains open.)*
- Users list: all players + admins; Super-Admin can view any user's details including passwords via encrypted vault + audit log. **[BRIEF]** (password viewing required; vault is the secure implementation)
- ~~Events page content managed here (placeholder now, changed later).~~ **Done
  2026-12-04** — sections/events CRUD, exactly 3 reels (10s max), exactly 6 photos,
  duration probing, bulk image upload, image compression, default media and live preview.
  **[BRIEF]**

**Exit:** CSV completeness + filter-application check; RBAC tests prove admins can't reach super-admin routes; every mutation audit-logged.

---

## Phase 8 — PWA polish + hardening + launch

- SW strategies (NetworkOnly `/api/*`); deferred update prompt during holds/payments; **offline shell scope: shell + static pages + fonts + icons only; slot/availability data never offline-cached**. **[ENG]**
- Security headers, Docker hardening, backups, uptime alerts with thresholds (RAM >85%, disk >80%, CPU >90%). **[ENG]**
- Full Vitest + Playwright + k6 suite vs budgets (JS <150KB, CSS <30KB, LCP <2.5s, CLS <0.1, INP <200ms, TTFB <600ms, Lighthouse mobile >90, PWA 100). **[ENG]**
- **Backup restore drill before launch, then monthly.** **[ENG]** (STACK says monthly; pre-launch drill added)
- Live-key swap: Razorpay, WhatsApp templates — functionality already proven on mocks. **[ENG]**

**Exit:** all suites green; restore drill done; live payments + OTP verified in production.

---

## Brief-to-roadmap coverage

| Brief item | Phase |
|---|---|
| Register: username, phone+OTP, password, tagline, security Q&A | 2 |
| Login / forgot password via security question | 2 |
| Profile: 14 fighter avatars, details, phone re-verify, password/security edit | 2 |
| Booking UI: sport cards, date strip, per-court timelines, grid/list, markers | 4 |
| Multi-slot/court, one sport+date, 5-min hold | 4 |
| Advance/full payment, pending balance, extra charges (2 modes, editable) | 5 |
| Cancellation/refund rules, "Refund done" | 5 |
| WhatsApp: OTP + confirmation (player + admin), no invoice | 2, 5 |
| Admin: orders, weekly calendar, walk-in, manual pay, cancel | 6 |
| Super-Admin: 8 pages incl. forever CSV, editable calendar, enquiries, users | 7 |
| Settings: all §8 configurables, no offers, no per-sport admin scope | 3 |
| Public pages: Home/About/Enquiry/Events, install app | 1 |
| PWA, SEO, contrast, budgets | 1, 8 |

## Out of scope

- **VPS migration** (Atlas → self-hosted Hostinger + local media) — completed 2026-12-21; Atlas frozen as cold backup. Remaining: switch Razorpay webhook URL to the VPS app URL when live payments are enabled, and point the custom domain when purchased.
- Real payment/OTP delivery until live keys are swapped in Phase 8.

---

## Build log

> The 2026-11-11 header below covers the first build run; later entries were
> appended under it as the build moved through Phases 4-7. The **2026-11-29**,
> **2026-12-04** and **2026-12-05** sections at the end are the current passes
> and supersede any earlier claim they contradict. The **2026-12-21** entry at
> the end is the latest.

### 2026-11-11 — Home page complete + site chrome overhauled (owner-directed, section-by-section)

- **Home = 5 sections + 1 shared closer** (owner framing): video hero carousel →
  experience band → booking steps (3 cards + Visit card) → 12-card testimonial
  marquee wall → First Visit alternating rows → shared `CloserCta`. No footer
  by original brief decision; no events section on home. **[BRIEF §3]**
- **First Visit slabs**: flat navy "sliced slab" polygons (matte / sheen / hairline-grid
  finishes cycling by row, folded back-slab, hover rotate) behind clean rectangular
  photos; red dot dropped on owner order. All copy via `data/mock/home.js`. **[ENG]**
- **Closer** extracted to shared `components/closer-cta.tsx` (all public pages except
  Enquiry pass their own copy); reverted one unapproved enhancement pass. **[ENG]**
- **404** rebuilt (~100 lines): ambient stage, solid numeral + red full stop, dual CTAs,
  nav-destination recovery grid from `ui.navigation.links`; copy in `ui.stubs.notFound`
  (+ `eyebrow`). Screenshot-verified. **[ENG]**
- **Navbar rebuilt from scratch** (`components/nav/navbar.tsx`, 575 lines, single-file
  system; old `install-button.tsx`/`mobile-menu.tsx` deleted): raw transparent lockup
  as a huge logo-home-link (no chip/ring/crop, brightness-corrected), Home tab removed,
  absolute-centred editorial links (natural case, red sweep hover, measured sliding
  active bar), red login pill desktop-only, hero-language compact install button
  mobile-only, full mobile drawer (stagger, numerals, real hero `PwaInstallButton`,
  Escape/backdrop/route-close, scroll-lock, focus return). Menu open/close labels added
  to `ui.navigation` (no hardcoded copy). **[ENG]**
- **Scroll progress** (`components/ui/scroll-stroke.tsx`): bright track + vivid
  glow-free gradient fill, re-seated under the taller bar (top-28). **Removed
  2026-12-06 on owner request** — the progress line is gone from the public pages. **[ENG]**
- **Footer created** (`components/nav/footer.tsx`, ~513 lines — reverses the earlier
  no-footer stance on explicit owner order): enlarged raw logo, tagline removed
  (lives inside the mark), labeled Instagram/YouTube/Facebook pills with hand-drawn
  stroke glyphs (installed lucide has no brand icons), canonical social URLs
  (IG redirect wrappers + tracking params stripped), venue address card set as a
  stacked signboard with Maps deep-link derived from the mock address, Explore links
  with numerals + active-route state, watermark, centered copyright. New `ui.footer`
  block (headings, directions/rights labels, address, socials) in mock + zod schema;
  flows through `getUi()` with zero call-site changes. Rendered globally in
  `app/layout.tsx` (`#contact` anchor, `print:hidden`). **[ENG]**
- **Date-strip approach confirmed** (owner question): no date library in the tree
  (no date-fns/dayjs) and no booking-date code exists yet — booking UI lands in
  Phase 4. Dates will be a runtime-computed rolling window from
  `settings.bookingWindowDays` (7, admin-tunable 1–30) minus `disabledDays`
  (`isDateDisabled()` already exists), using plain `Date` + YYYY-MM-DD. Nothing
  manual, nothing to install. **[ENG]**
- Checks: `typecheck` + `lint` + 14 unit tests green (mock files live in
  `pages/`/`catalog/`/`booking/`/`people/` folders + root globals; only
  `data/site.js` imports them); navbar/footer screenshot-verified
  (desktop + mobile) via temp Playwright spec (deleted after).
- **Remaining dead code:** `components/ui/count-up.tsx` is unconsumed scaffolding —
  removal pending owner call.
- **Pending nits & assets:** `#install-app` anchor section missing — the mobile
  install fallbacks (hero pill + navbar button) link to `/about#install-app`, which
  renders nothing today (proposed, never approved); `owner.png` is 84×252px and soft
  at display size — bigger export pending from owner; home hero's accent-word rotator
  has the same width-follows-word issue fixed on About (one-line port, unapproved).
- **Phase 1 exit gates still open:** no `robots`/`sitemap` routes, no JSON-LD, no
  Lighthouse/axe pass yet (metadata + ISR + contrast are in; the audit gates wait
  for all public pages to settle).
- **Second roadmap audit fixed its own overclaims:** `output: 'standalone'` was missing
  from `next.config.mjs` while the Dockerfile deploys `.next/standalone` (image build
  was broken — now enabled); Husky/lint-staged, k6 scripts, and loading/toast/
  empty-state/error-boundary patterns were claimed but never built — roadmap now marks
  each pending instead of pretending (toast system since built for real — see below). Stale `date-fns` mention removed from the
  `optimizePackageImports` comment (no date library in the tree).
- **Font self-hosted** (owner: brand type failed offline): Google serves Plus Jakarta
  Sans as a single variable file — committed it as
  `public/fonts/plus-jakarta-sans-latin-variable.woff2` and switched `app/layout.tsx`
  from `next/font/google` to `next/font/local`. Zero Google fetch at build or runtime
  (verified: no gstatic/googleapis refs in the bundle); type renders offline and in the
  installed PWA. Variable range covers all used weights (400/600/700/800).
- **Mock folder reorganized** (owner: was confusing): `site-content.js` held stale
  home/about copies contradicting the live `home.js`/`about.js` — removed, with a scope
  header so only module-less pages (enquiry, events) live there; dead `sportsIntro`
  block + schema removed (zero consumers); `numbers` kept and documented as reserved
  for the About stats strip; tests updated (enquiry content, home/about null-split,
  new About hero+closer test). (`numbers` later removed entirely with the rejected
  stats strip.)
- **About page complete** (owner-declared done, 5 sections, one-at-a-time review):
  image hero carousel (`components/about/about-carousel.tsx`, full-bleed cover biased
  to frame tops, mobile arrows, width-follows-word accent rotator) on owner shots from
  `public/about-images/` → paused portrait walkthrough (`about-video.tsx`,
  metadata-only preload, red-core play, labeled mute pill, click/arrow-key seek, live
  duration badge) on `public/videos/about/about-portrait-video.mp4` → owner spotlight
  (`about-owner.tsx`, compact framed `owner.png` + placeholder quote attributed to
  Mr MK pending his real words) → FAQ accordion (`about-faq.tsx`, single-open,
  grid-rows animation) → shared `CloserCta` with About copy. New
  `data/mock/pages/about.js` module + `about*` schemas + `getAboutHero()` doorway
  (hero/video/owner/faq/closer). Rejected along the way: stats strip, story card
  (both fully reverted). Shared CTA now closes every public page that exists (Home +
  About; Enquiry excluded per brief).
- **Zero-hardcode audit** (owner order, scanner-written-then-deleted): every user-facing
  literal now flows from mocks — skip link, both "Public pages" nav labels, bottom-nav
  "Primary", 404 "Popular destinations", all five carousel a11y labels, testimonial
  `@Saif Sports` mention (new `testimonialsMeta.mention`), manifest shortcuts
  (fallback literals removed, mapped from `ui.tabs`). Retained and disclosed as
  non-content: aria-hidden "LOST" watermark, `aria-roledescription` taxonomy terms,
  API/technical attributes, glyphs/symbols/numerals.
- **Enquiry page complete** (owner review loop, form-first build): `data/mock/pages/enquiry.js`
  + `enquiryPageSchema` + `getEnquiryPage()` doorway; `POST /api/enquiries` (zod
  re-validation, 10/hour per-IP limit, saves to mock rows / Atlas collection — the same
  rows the Phase 7 dashboard feed will list; proven live: valid → 201 with unique id,
  garbage → 422); `EnquiryForm` (Name / Phone / Email ID / Question, inline mock-worded
  errors, sending/success/slow-down states, toast on success + form reset); `EnquirySide`
  rail (social pills + stacked address card reusing `ui.footer` rows, sticky desktop);
  page excludes the shared CTA per the brief (form pages end in the form). Platform
  glyphs extracted to shared `components/ui/brand-glyphs.tsx` (footer imports them —
  visuals identical).
- **Enquiry email via Web3Forms adapter** (`lib/email.js`, mock-first): route saves
  first, then `notifyEnquiry()` (never throws — mail can never lose a submission);
  mock outbox today, live from the Web3Forms access key saved in
  `/super-admin/settings`; the owner email field is reference-only because
  Web3Forms delivers to the address linked to the access key.
- **Toaster system** (`components/ui/toaster.tsx`, mounted in root layout): dependency-free
  pub/sub, dark glass pills, green success tone (theme `#15803D` family), 4.5s
  auto-dismiss, tap-to-dismiss, reduced-motion safe. Copy always from the caller.
- **Events page rebuilt to owner spec (approved):** hire banner (rent-the-turf +
  Enquire CTA) → always-rendered Ongoing / Upcoming / Past sections (empty shows an
  honest mock-worded line, never a hole) → per-event cards (title image, name,
  date-range chip, photo count, hover View pill) → per-event lightbox (that event's
  photos only, caption + details, no cover badge, arrows/counter/Escape/keys,
  scroll-lock). Dates are display-range strings (`Nov 2`, `Dec 20 – 21`) — never Date
  types, schema annotated. Title image = `photos[0]` by backend contract (no separate
  `cover` field); UI shows nothing extra. New `data/mock/pages/events.js` + schemas +
  `getEventsPage()`; old `siteContent.events` removed (empty-holder rule).
- **CTA governance confirmed:** per-page closer blocks stay (Home/About/Events each own
  their words; Phase 7 page-CRUD edits each with its page) — centralization offered and
  declined. Enquiry stays CTA-free.
- **Enquiry GET viewer** (dev-only, refused in production): lists saved rows so
  submissions are inspectable before the Phase 7 dashboard exists. Owner-verified
  live with his own trial submits.
- **Navbar label:** `Login / Register` (single mock string, all placements follow).
- **Atlas linked + verified:** cluster reachable (`ping=ok`, `db=saif-sports`), `migrate`
  indexes created across 15 collections, `securityQuestions` seeded (5 rows, upsert by
  id). ~~App still runs `DATA_PROVIDER=mock`~~ — **flipped: `DATA_PROVIDER=atlas`
  in `.env` (Phase 2), all reads/writes live on Atlas.
  Stacking rule: no bulk mock seeding — each collection gets created in its proper
  shape going forward as its feature ships (schemas + doorway readers already fix the
  shapes).
- **Register data layer (separate `/register` route, owner call):**
  `data/mock/pages/register.js` + `registerPageSchema` + `getRegisterPage()`
  (mock now, Atlas `register-page` slug later). Password minimum stays 8+
  (`registerInputSchema`); login stays hash-check-only.
- **OTP + register endpoints (proven live):** `POST /api/otp/send` (taken → 409,
  5/hr/IP) → `POST /api/register` (inline single-use verify, bcrypt 12, Atlas
  `users` insert / mock push, access + refresh JWT cookies). A standalone verify
  endpoint was built then removed — it consumed the code before register could,
  contradicting the single "Verify & create account" action. Dev-only
  `GET /api/otp/inbox` peephole (refused in production) completes flows without
  reading the server terminal.
- **WhatsApp branch ready in `lib/notify.js`** (researched from Meta docs):
  template send per the auth schema, env-driven name, never throws; activation
  is token + phone ID + approved `saif_otp` + provider flip. Account-side gate
  stands: auth-template creation denied (`code 10 / 2388185`,
  `is_transient: false`), utility creation works but OTP content is review
  rejected, Direct Send not enabled — all evidenced, nothing left to probe.
- **Persistence flip (owner: register must save):** missing Atlas collections
  seeded in proper shapes (`siteContent` 5 slugs, `settings` site+ui, 12
  testimonials, 12 avatars (later swapped to the 14-fighter set),
  sports/courts/slotPrices, disabledDays),
  `DATA_PROVIDER=atlas` in `.env` (needs dev-server restart). Catalog arrays
  seed only when empty — live edits never overwritten.
- **Login built (owner: gate + forgot password):** `login.js` mock +
  `loginPageSchema` + `getLoginPage()` (Atlas `login-page` slug);
  `POST /api/login` (bcrypt check, same session cookies), recovery
  `start`/`reset` via security question (5/hr reset limit); login form with
  forgot flow + register switch; `/login` gated like `/register`.
- **App chrome split (SUPERSEDED — see "Chrome single mechanism" below):**
  ~~middleware flags `/dashboard|/pending|/profile`~~ — `middleware.ts` deleted;
  every chrome piece self-guards by pathname. Public pages untouched.
- **Phone E.164 (`lib/phone.js`):** 10 digits → `+91`, UI shows a `+91` chip
  on all phone inputs; every auth route normalizes before lookup/save.
- **Dashboard sidebar (desktop, current design):** `DashboardSidebar` (gradient-border
  identity card with huge avatar + name + tagline, no role pill per owner call,
  icon-chip tabs with active glow, tap-active-tab refresh) mounts on app routes md+;
  mobile keeps the bottom tab bar + sticky top bar (mini identity + refresh button).
  Same `ui.tabs` source as mobile. (Supersedes the early brand-medallion draft.)
- **Logout:** `POST /api/logout` kills the refresh token server-side and
  clears both cookies; sidebar button toasts + routes to `/login`.
- **Layout cookie-free (owner call):** navbar probes `GET /api/me` client-side
  and swaps to a Dashboard CTA when signed in; gates stay server-side per page.
- **Chrome self-guards (single mechanism):** navbar, footer, sidebar, and scroll
  line each hide on app routes by pathname (BottomNav pattern) — instant on
  client navs, no refresh lag, no layout conditionals, no middleware.
- **Auth hardened (owner: deleted user stayed logged in):** `sessionUser()`
  verifies signature AND account existence — deleted users drop out on next
  load. Wired into all 5 page gates + `/api/me`.
- **Avatar picker (owner: wire the fighters):** 14 transparent game-art
  portraits (`fighter-01..14.webp`, bg stripped in-house) replaced the 8 SVG
  emblems — mock + Atlas swapped. Picker grid on `/profile` (tap + save,
  toast on persist), `POST /api/profile/avatar` (session + allowlist
  validated, mock + Atlas). Gate proven live (anon → 401).
- **Login parity:** show/hide on both password fields, login success toast,
  card hairline + glow, gradient CTAs.
- **Register polish (owner call):** integrated `+91` prefix with divider (input
  sanitizes to digits, pasted prefixes stripped), show/hide password toggle
  (mock-worded labels), card hairline + red glow, gradient CTAs, section
  dividers, richer success panel. `avatarId` stays null at signup — picked
  later in profile (picker shipped — see "Avatar picker" above).
- **Seed-before-code rule:** page-doc seeds land in Atlas before the schema
  that requires them ships (old schemas strip unknown keys; new schemas on
  old docs throw). Kills the stale-read Zod window.
- **Taken path honest (owner: 409 confusion):** registering with an existing
  phone now shows a banner ("already has an account" + Log in link), not a
  field scribble — same on send and on submit. Owner's own account confirmed
  in Atlas `users`, which also proved persistence end to end.
- **Toast redesign (owner: size + beauty):** content-hugging width, tone ring
  + edge glow (green/red), top hairline, 4.5s lifetime drain bar, red error
  medallion; entrance motion untouched.
- **Chrome single mechanism (owner: sidebar refresh lag):** layout mounts all
  chrome unconditionally; navbar/footer/sidebar/scroll-line self-guard by
  pathname. `middleware.ts` deleted — nothing stale on client navs, any direction.
- **Login +91 parity:** both login phone inputs got the integrated chip,
  divider, sanitize-to-digits, and 10-cap, mirroring register.
- **Mobile tab bar on palette:** dark navy glass, red pill + glow on the
  active tab, hairline top accent — desktop sidebar language, thumb size.
- **Profile details (owner: make it godlike):** `ProfileDetails` card on
  `/profile` (display name + tagline, same gradient-border language as the
  avatar picker, live 200-char counter, red-ring validation, pristine-aware
  gradient save, success toast). `POST /api/profile/details` (session +
  trim + 1–100/0–200 validated, mock + Atlas). Saves merge into the
  `saif-me` tab cache + fire `saif-me-changed` — sidebar + mobile top bar
  repaint instantly, no reload. Gate proven live (anon → 401).
- **Username is one word (owner: no spaces):** `registerInputSchema` +
  `profileDetailsInputSchema` enforce `^\S+$` server-side; register details
  step + profile card show mock-worded errors before submit. Live-proven
  (`Anish The Man` rejected, `AnishTheMan` accepted, both pages 200).
- **Phone change + re-verify (owner: add these):** `ProfilePhone` card on
  `/profile` (current number display, +91-chip new number, send-code →
  6-digit verify, resend/back, taken banner). Reuses `POST /api/otp/send`
  (409 on taken) + new `POST /api/profile/phone` (session, single-use OTP,
  re-checks clashes, 5/hr). Old number stays live until the swap. Gate
  proven live (anon → 401).
- **OTP glitch hunt (owner: pasted code rejected):** server flow re-proven
  end to end (register 201 → swap 200 → session intact). Three hardenings:
  dev OTP hashes spill to a temp file so a restart/HMR between send and
  verify can't orphan a correct code (dev-mock only, hashes only, expiry
  enforced); code screen shows which number it went to (`sentToLabel`);
  429 slow-downs map to an honest message instead of "invalid".
- **Password & security (owner: proceed):** `ProfileSecurity` card on
  `/profile` — password rotate (current + new, show/hide, bcrypt-checked)
  + recovery swap (own current-password gate, allowlisted question,
  answer re-hashed at 12). Full chain proven live: register 201 →
  wrong-current/weak rejected → 200 → login with new 200 → security
  swap 200 → recovery with new answer 200 → login 200.
- **Audit log + login lockout (owner: finish phase 2):** `lib/audit.js`
  (Atlas `auditLogs`, 365-day TTL already in migrate; mock memory; never
  throws) wired into register/login/logout/recovery/profile routes.
  5 wrong passwords per phone → 15-min lock (423 + Retry-After, `locked`
  copy), proven live: 4×401 then 423 locked, correct password stays
  locked. In-memory like the rate limits (restarts clear it; lock events
  persist in audit).
- **Bug + roadmap sweep (owner: check everything):** tsc/lint/14 tests
  green; no TODOs; no dangerous HTML; dev peepholes refused in prod.
  Fixed on the spot: all 7 rate limiters now return `Retry-After` +
  `retryAfterSecs` (brief asked for it); `enterKeyHint` on every
  phone/OTP/password input (exit criterion).
- **Rotation + reuse + CSRF (owner: finish phase 2):** `POST /api/refresh`
  (single-use rotation, valid-JWT + unknown-hash → revoke-all + 401
  `reuse`), `GET /api/me` self-heals (dead access + live refresh rotates
  inline), page gates accept a refresh boost (no more 15-min idle kicks),
  `lib/csrf.js` double-submit on all 12 POST routes (+ `GET /api/csrf`
  bootstrap), `__Host-` refresh cookie in production, `authedFetch`
  client helper (CSRF attach + one silent rotation + login redirect on
  death) wired into all 24 client call sites. Live proof: no-token 403s,
  rotate 200 with a fresh token, old-token replay → 401 reuse, sessions
  revoked. Caught + fixed live: refresh JWTs needed a `jti` — same-second
  mints were byte-identical and rotation couldn't tell them apart.
  Still open: super-admin login path (seeds are email-only, login is
  phone-only — moved to Phase 3 with the settings area).
- **Auth E2E exit (owner: proceed):** `tests/e2e/auth.spec.ts` — 7 tests,
  all passing in CI mode against the live server: happy path + gates,
  taken 409, lockout 423 + Retry-After, rotation + replay → 401 reuse +
  revoked, CSRF 403, rate-limit Retry-After, full profile chain through
  recovery. Isolated phones + IP buckets per test; output dir outside the
  project. Unit 14 + E2E 7 green.
- **Super-admin login route (owner: phase 3 starts now):** `/super-admin/login`
  (email + password, login-only — register can never create an admin) +
  `POST /api/super-admin/login` (staff-only email lookup, IP limit, per-email
  15-min lockout, audit, CSRF, rotating cookies with role claim) + gated
  `/super-admin` shell. Live proof with a temp Atlas admin (since removed):
  no-token 403, unknown 404, wrong 401, login 200 super-admin, shell 200,
  authed door 307 → console, 5 wrong → 423 locked. Caught live: Atlas
  `_id`s must be strings (ObjectId never equals the JWT sub — login 200s
  then bounces); migrate seeds string ids now + `getUserById` has an
  ObjectId fallback for hand-made docs. Old `/api/admin/*` removed —
  that namespace stays free for the Phase 6 Admin stakeholder.
- **Staff hamburger console (owner: player layout + hamburger here):**
  `/super-admin` routes hide the public navbar/footer and mount the staff
  chrome — desktop gets a player-twin sidebar (`StaffSidebar`: identity
  card + icon-chip tabs + logout), small screens get a hamburger top bar
  + left drawer with the same identity card inside (`StaffChrome`, no
  bottom tab bar here). Role pills from `ui.staff`, identity from
  `/api/me`. Live: demo chief login 200 → shell 200 with hamburger +
  Console, anon 307. (First pass was hamburger-everywhere with a plain
  bar — owner rejected, rebuilt to the split above.)
- **Demo chiefs seeded (owner: need 2 demo accounts):** `superadmin1@gmail.com` /
  `superadmin2@gmail.com` live as `admin-1`/`admin-2` super-admins
  (passwords `superadmin1` / `superadmin2` in the local `.env` only —
  deliberately guessable dev toys, must be replaced before launch). Two real migrate bugs fixed on the way: it never read
  `.env` (now loads it without overriding production env), and the partial
  hold index broke idempotency with a fresh timestamp every run
  (now create-once, skip-after).
- **Role gates + separate profiles (owner: super-admin was showing in
  /dashboard):** player pages demand `role === 'player'` (staff → console),
  staff areas bounce players to `/dashboard`, login doors cross-route by
  role. Preview mode and hat-switching were built, then deleted same day
  as over-engineering — testing across hats is separate browser profiles,
  one login each. Proven live both ways.
- **Phase 3 catalog console (owner: step by step, then rebuilt twice):**
  `staffTabs` gains Sports (Trophy icon). `/super-admin/sports` is a
  linked cards grid (full-bleed cover, price, hours/slot/advance/peak
  glass chips, courts pill, hover lift + red glow) with a dashed + card
  opening the add modal (pushes to the new sport page on save).
  Tapping a card opens `/super-admin/sports/[slug]` — cinematic cover
  with identity panel (name, description, big price, AM/PM stat chips),
  landscape details (Identity | Cover, Pricing | Timing | Rules), courts
  as managed cards below, a "How this sport works" note with live values
  at the foot, danger zone folded into the details panel. Anonymous
  detail → 307.
- **Sports CRUD (owner: full §8):** `POST|PATCH|DELETE
  /api/super-admin/sports` (super-admin only, CSRF, 30/hr, audit; slug
  server-derived and immutable; cover `image` stored; DELETE cascades
  courts + slot prices but 409s on live bookings).
- **Courts CRUD (owner: cards + add card):** `POST|PATCH|DELETE
  /api/super-admin/courts` (same gates; ids `<sport>-cN` immutable;
  DELETE cascades slot prices, 409s on live bookings). Court cards show
  resolved price/advance/slot with `· default` markers; forms pre-fill
  sport values (clear to inherit); per-field hints + advance-money math.
- **Pricing model (owner: sport = reference, timing = limit):** sports
  carry `basePricePaise` + `peakStart`/`peakEnd`/`peakPricePaise` (peak
  window must sit inside opening hours — picker min/max, client clamp,
  server 422). Courts carry nullable `basePricePaise`,
  `advancePercent`, `slotLengthMinutes`, `peakPricePaise` — empty means
  follow the sport (`lib/pricing.js`: `resolveBasePrice`,
  `resolveAdvancePercent`, `resolveSlotLengthMinutes`,
  `resolvePeakPrice`/`isPeakSlot`/`priceForSlot`,
  `resolveCourtView`; 23 unit tests + 3 merge tests = 26 green).
  Discounts were built on owner order, then removed on owner order —
  no discount fields anywhere. Per-slot override UI was started
  without orders and fully reverted (routes, lib, tests, UI gone).
- **Forms (owner: no lazy fields):** explicit labels (Opening time,
  Base price per slot, Advance percentage…), helper line + live
  `Current:` value under every input, ₹ adornments, per-field error
  messages (never a generic blob), AM/PM everywhere, peak picker
  clamped to opening hours. All copy in `ui.staff`, plain simple
  English, zero jargon verified.
- **Cover uploads:** `POST /api/super-admin/uploads` (chief-only, CSRF,
  30/hr, JPG/PNG/WebP/AVIF ≤5MB) to ImageKit at
  `/saif-sports/sports/sport-NN-<stamp>.<ext>`; `MEDIA_PROVIDER=imagekit`;
  browser shrinks big photos to 1600px JPEG first; failures name the
  cause (too large / type / connection / session expired).
- **Sessions (owner: dead session must log out):** `SessionGuard` on all
  signed-in routes (mount, focus, visibility, 60s) clears cache and
  redirects to the right login door; `authedFetch` single-flights
  refresh (kills the self-race that wiped the chief's session) and sends
  staff to `/super-admin/login`. Proven: 0 live tokens + 5 reuse audits
  diagnosed from Atlas, then covered.
- **Copy pipeline (owner: seed-before-code):** mock → Atlas → schema, in
  that order, every time. `getUi` deep-merges Atlas over mock defaults
  (`mergeUi`, tested) so a missing key renders the mock word instead of
  500ing the site — the ZodError class is dead.
- **Phase 3 data layer (owner: step by step):** catalog gaps closed —
  sports gain `advancePercent`, `basePricePaise`, peak window/price;
  courts gain nullable price/advance/slot/peak (all inherit). Atlas
  backfilled before schemas required them. Public pages still 200.
- **Parked (owner calls):** avatar portraits 10 + 12 re-roll when the free
  image cap resets; demo + E2E test accounts wiped pre-launch; Phase 1
  exits (robots/sitemap/JSON-LD, Lighthouse/axe); `count-up.tsx` removal;
  `#install-app` anchor; bigger `owner.png`; home accent-word rotator port.
- **Court save 404 root-caused (owner: edit kept failing):** hand-seeded
  Atlas courts carry ObjectId `_id` plus a legacy `id` (`bd-1`/`bd-2`/`ctf-1`)
  while the UI addresses courts by `id` — `updateCourt`/`removeCourt`
  matched `_id` only, so every save 404d. Both now try string `_id`,
  then legacy `id`, then ObjectId fallback. Proven live: `PATCH bd-1`,
  `bd-2`, `ctf-1` all 200; temp-court POST 201 + DELETE 200.
- **Mocks retired (owner order):** `mock/catalog/courts.js`,
  `mock/catalog/slot-prices.js`, `mock/booking/bookings.js` emptied —
  repo-wide zero `ctf-1`/`bd-1`/`bd-2` in `data/`; Atlas is the only source.
- **Slots layer step 1 (owner: step by step):** `lib/slots.js`
  (`buildSlots` — hours ÷ length, short tail dropped, bad input rejected)
  + `tests/unit/slots.test.js` (3 tests; suite 26 → 29 green).
- **Slots read API (owner: backend-connected):** `GET
  /api/super-admin/slots?sport=&date=` (super-admin only, no writes;
  optional `&court=` filter) — resolves length court → sport → settings,
  builds blocks, prices each (override → peak → base) with peak flags,
  returns disabled-day state + note. Proven live: badminton 2 courts ×
  18 blocks, Court 1 ₹900 base honors the owner edit.
- **Slots grid (owner: per-court pages):** `SlotsGrid` read-only section
  on the sport page (date picker + live `Current:` + per-court blocks
  with price + peak markers, closed/failed/empty states); auto-reloads
  on any sport/court save (`saif-catalog-changed`) so sport length edits
  repaint at once. Court cards gain **Open slots** → new court page
  (`/super-admin/sports/[slug]/[courtId]`) with court summary + its own
  grid. Copy via `ui.staff` slots keys, seeded to Atlas. Proven live:
  court page 200, court API 200 (1 × 18).
- **Scoped closures spec (owner-designed, approved to build):**
  one closure store, four levels — picked blocks, full court, full
  sport, entire day (all sports). Row shape: date + note + optional
  sport + optional court + optional time window; blank means wider.
  Narrower scope wins the display; prices underneath never change.
  Homes: court page (blocks + full court), sport page (full sport),
  sports list page (entire days). The existing venue-wide
  `disabledDays` row (Nov 15 maintenance) migrates into the new
  store as an all-sports row; old readers switch to the new reader.
- **Closures write API (step 3a):** `GET|POST|DELETE
  /api/super-admin/closures` (super-admin, CSRF, 30/hr, audit;
  venue/sport/court/window scopes; target must exist; no past dates;
  exact-duplicate 409). Proven live: court-scope 201 → dupe 409 →
  bad court 404 → past 422 → day-read 1 → remove 200, zero residue.
- **Scoped display + court-page shut UI (step 3b, careful):**
  blocks carry closed + note (narrower wins, tested); shut blocks
  render dimmed with note; full-shut courts get a banner. Block
  editor shuts one block with a note or reopens it; per-court panel
  lists the date's shuts with Reopen + shuts the full court. Price
  writes on shut blocks refused server-side. Proven live: 2 blocks
  shut with note, price 422, sister court 0 shut, reopen clean.
  33 tests green. Sport-page + list-page shut UI next.
- **Venue shut days (list page):** Shut days section under the sport
  cards — venue dates + notes, add with confirm-free form, two-tap
  reopen. Proven live: add tomorrow → whole venue shut on every
  court, reopen clean, only the Nov 15 row remains.
- **Sport shut UI:** sport page grid gains a Shut sport days panel
  (note + close, active rows with Reopen). Proven live: whole
  badminton shut 18/18 on both courts, cricket 0, reopen clean.
- **Two UI bugs (owner eyeball):** peak hint called itself Special
  price — reworded to Busy-hours price (Special now means only
  per-block overrides; verified on the live sport page); clear
  buttons stay disabled at 0 specials so empty confirms are gone.
- **Trap audit (owner: check for traps):** two real finds, both
  fixed and proven — closures had no uniqueness guard (exact dupes
  possible under race; now a unique date/sport/court/window index,
  old duplicate index dropped, verified in Atlas), and the shut-note
  box state was shared between editor and panels (now split).
  Checked clean: scope resolver ranks, id preservation for Reopen,
  elapsed/venue guard order, mock parity, no TODOs. 33 green.
- **Phase 4 availability read:** `GET /api/availability?sport=&date=`
  (signed-in users, 120/min; window-bounded, past refused) — every
  block with free/held/booked/past/closed + price + note. Proven
  live: 2 courts × 18 free with correct prices; 404/422/401 guards.
  Held/booked light up once holds/bookings exist.
- **Booking screen shell (Phase 4):** `/dashboard/[slug]` with back
  header + date strip (window days, `Mon 9 Nov` style, shut dates
  hatched unpickable, today preselected); unknown sport bounces to
  the cards. Proven live as a temp player: 7 pills, strip, back;
  account wiped. Timelines next.
- **Dashboard landing rebuilt (owner: godlike):** cinematic dark
  sport cards (cover or gradient, hours/courts/advance chips, From
  price hero, Book pill) + pending-payments strip (owed total or
  All-clear empty state). Proven live as a registered temp player:
  200 with hero, strip, both cards, booking links; account wiped
  after. Two self-inflicted false trails on the way (truncated
  output hid courts; question ids are sq1-style, not hex) — app was
  right both times.
- **Still open in Phase 3:** cache allowlist on save (no calls exist;
  moot today — every page is `force-dynamic`, real work when static
  caching lands).
- **Closures store step 1 (owner: four levels, careful):**
  `closures` collection (date + note + optional sport/court/window;
  court needs its sport, window needs both ends) + schema tests
  (suite 29 → 31) + one-time migrate from `disabledDays`.
  Proven live twice: Nov 15 maintenance moved as an all-sports row,
  old list untouched, re-run makes no duplicate. Readers switch next.
- **Closures readers switched (owner: don't disturb flow):** staff
  grid + price guards now read the new store; venue whole-day rows
  keep the exact old meaning, mock store carries the same row.
  Proven live on Nov 15: grid reads closed + note, price write still
  refused. Nothing visible changed. Scoped display + writers next.
- **Recovery questions CRUD (Phase 3 leftover):**
  `GET|POST|PATCH|DELETE /api/super-admin/questions` (super-admin,
  CSRF, 30/hr, audit; ids frozen, wording edits; hand-made ObjectId
  rows matched like courts) + Recovery questions section on the
  settings screen (numbered list, add/edit in place, two-tap
  remove, toasts). Proven live: 5 → add → edit → remove → 5.
- **Per-slot write API (owner: all properties apply):** `POST|DELETE
  /api/super-admin/slot-prices` (super-admin, CSRF, 30/hr, audit; set
  one block, clear one block, Apply-to-all clears the court's specials
  court-wide). Each write is checked against the live properties: court
  + sport exist, date not closed (422), block is a real derived block
  from sport hours ÷ resolved length (422). Proven live: set 50000 →
  reads back with override flag → clear → back to sport price →
  apply-all cleared 1; off-grid 422, unknown court 404. UI editing on
  the court page is next.
- **Per-block editing UI (owner: on the court page):** the court's
  blocks are touchable — tap a block to set its price (₹ in, paise
  out, pre-filled + Current shown) or clear it back; specials wear a
  violet marker, peak keeps amber. Apply-to-all bar with live special
  count + two-tap confirm clears the court's specials court-wide.
  Closed dates refuse with their own message; bad prices red-ring.
  Sport-page grid stays read-only. Proven live: court page 200.
- **Elapsed-block guard (owner: past dates were writable):**
  past dates and already-ended blocks refuse with `elapsed` (422);
  grid date picker starts at today and passed blocks are untappable
  with the reason on them. Proven live: yesterday 422, today 200.
- **Settings write route (numbers only, venue words excluded):**
  `GET|PATCH /api/super-admin/settings` (super-admin, CSRF, 30/hr,
  audit; window 1–30, length 15–240, advance 0–100, hold 1–30).
  Proven live: 7 → 10 → 422 on 31 → back to 7. UI field next.
- **Settings screen (numbers only):** new Settings tab in the console
  (sidebar + drawer, gear icon) → Booking numbers page: hero numeral
  with live pickable date range, one icon card per number with helper
  + Current pill, per-field errors with red ring, toast on save.
  Proven live: page 200, save 200.
- **Fallback cards removed (owner: why complicate):** audit proved the
  fallbacks unreachable — every sport carries its own length (schema
  requires it) and its own advance (both live sports do). Screen is
  now days-ahead + hold only; stored values stay as a silent safety
  net, shown nowhere. Page 200 live with zero `Fallback` text.
- **Loose ends flagged (not hidden):** `otpExpiryMinutes` sits in
  storage but no code reads it (login flow uses the server env);
  mock-mode catalog is hollow (courts/slots/bookings emptied);
  hand-made court docs carry dual IDs (ObjectId + legacy string).
- **Clear scope + wording (owner: Apply-to-all confused):** the
  card now says Special prices on this court with two plain buttons —
  Clear this day (this date only) and Clear all dates (whole court) —
  each with its own confirm and a count in the success toast. Proven
  live: day-clear kept tomorrow's special, all-clear removed it.
- **Infinite-loading root-caused (owner: every file save stuck the
  page):** only 2 calls in the app had timeouts — every data fetch
  could hang forever with no message while the dev server recompiled,
  and the grid showed blank while waiting. Now every `authedFetch`
  call caps at 25s into the normal failed + Retry path, and the grid
  shows Loading first. Refresh 8s + probe 10s caps stay.
- **Questions save label:** edit button wrongly reused Save sport —
  dedicated Save question key, seeded, page 200 live.
- **Closures write + display + all three homes (owner: careful):**
  write API with scope/target/past validation (proven 201/409/404/
  422 matrix); grids flag shut blocks with notes (narrower wins,
  tested); court page shuts blocks + full court; sport page shuts
  the sport (proven 18/18 shut, other sport 0); sports list page
  Shut days for venue days (proven add → all shut → reopen clean).
  Past means started (owner catch): started blocks read past and
  refuse writes on both dashboards.
- **Settings screen + trim:** console Settings tab with hero numeral,
  live date-range preview, icon cards; fallback cards removed after
  audit proved them unreachable (screen is window + hold only).
- **Dashboard landing:** cinematic name + image cards (several
  owner-directed passes: chips version → minimal → ghost text
  (rejected) → clean pro cards), pending strip shown only when owed.
- **Booking screen:** shell + windowed date strip (rectangular day
  cards, hidden scrollbar rail, shut dates hatched); reference-style
  timelines rebuilt twice (chart prototyped then fully reverted;
  rails → single continuous rail per court, no snapping, scroll-spy
  day chips fixed to viewport rects after a small-screen failure);
  list view removed with its dead copy; peak blocks glow amber with
  tags; taken blocks open a reason sheet; empty-part courts hidden.
- **Repo:** local git on main (secrets excluded, verified — only
  `.env.example` is tracked), every finished step committed; gitignore
  hardened (all env variants, windows, editors); CI workflow kept
  deliberately. Remote exists (`origin`, thesoftwarebase-ops) but sits
  at the 3-commit base — local is 65 ahead, nothing pushed yet.
  Push + branch protection are owner calls.
- **Fixes worth remembering:** availability batched to 3 reads after
  an N+1 hunt (36+ hits per call before); hidden scrollbars must use
  the app's `.no-scrollbar` rail class — the global scrollbar styling
  repaints utility-class attempts.
- **State (2026-11-22):** Phase 4 closed (k6 script still unwritten).
  Booking flow complete: availability, landing, shell, strip,
  timelines, picking, pay sheet, hold + create, mock capture +
  webhook seam, pay-remaining, receipt, Upcoming/history pending,
  staff bookings home (calendar, tabs, pages, search, identity),
  session hardening (fan-out, rotation, grace ring, parsed sharing).
  Phase 5 done: confirmations (admin side), pending balances +
  pay-remaining, receipt. Phase 5 open: extra charges, cancel/refund,
  reconciliation, test-key E2E.
- **Pay sheet (owner: step by step, Razorpay swap must stay easy):**
  `quoteForSlots` pure helper (per-line price × advance, tested —
  suite 33 → 37); availability carries resolved `advancePercent` per
  court; bottom sheet from the picked bar (slot rows, total, advance/
  full radios with live amounts, Pay → order id inline, failed +
  retry); `POST /api/payments/orders` (player-only, CSRF, 30/hr,
  audit; recomputes every paise server-side, refuses closed/elapsed/
  taken/off-grid; mock order via the adapter). Razorpay seam: this
  route is the only `createOrder` caller — live swap is
  `PAYMENTS_PROVIDER=razorpay` + keys, zero call-site changes; no
  SDK import outside `lib/payments.js` by contract. Proven live as
  a temp player: advance 201 (38000 on 190000 @20%), full 201,
  bad slot 422, unknown court 404, page 200 with pay copy; account
  wiped. (Folded into `POST /api/bookings` next — no dead route.)
- **Hold + create (owner: what next after the order id):** `POST
  /api/bookings` does the whole reservation — shared `lib/quote.js`
  (server-side re-price, both money routes validate through it), 5-min
  holds tagged by batch, mock order via the adapter, pending bookings
  (paid 0) + created payments (one per booking, `orderId` added as an
  optional payment field), then holds consumed. One-winner without
  transactions (M0-class clusters can't run them): `active_hold_unique`
  + new `booked_slot_unique` partial indexes serialize racers, sequential
  writes with batch cleanup. Quote endpoint folded into this call and
  deleted — no dead route minting order ids. Sheet Pay now books for
  real: success shows order id + saved line, close clears picks and
  repaints rails. Live race as two temp players: book 201 → rails read
  booked → same slot 409 → concurrent race exactly one 201 → bad slot
  422 → expired hold ignored → landing 200 with owed strip → wiped to
  zero. Date-vs-string trap caught live (`createdAt` Date broke the
  landing parse — ISO strings now).
- **Mock capture (owner: stick with the phase):** `applyCapture()` in
  `lib/payments.js` is the only money-state writer — mock-capture route
  (dev-only, 404 in production) and the real `POST /api/payments/
  webhook` (signature verify → normalize → persist raw → apply →
  audit, always fast-200 on verified deliveries) share it. Captured:
  payments flip, bookings gain paidPaise, fully-covered flip to paid,
  advance leftovers stay pending with the smaller balance (no deadline).
  Failed: payments fail, bookings stay pending with the balance owed.
  Settled/unknown orders are 200 no-ops — idempotency lives in the
  applier. Sheet gets dev-only Mark paid / Mark failed under a test
  note (hidden in production via server `dev` flag), Paid / failed
  states, Pay button gone once ordered. Live: full booking → paid
  90000/90000; re-capture 200 applied 0; advance booking → failed stays
  pending 0/100000; bad webhook sig 403, good sig 200 noop; landing
  200 with owed strip; wiped to zero.
- **Pending fill step 1 (balances true):** `/pending` is a real page —
  owed hero (total remainder, tabular), per-booking cards (sport ·
  court, date, time range, paid vs balance), paid/cancelled history,
  honest empty state. No Pay buttons yet — pay-remaining is the next
  slice. Live: advance booking keeps its remainder in owed, full
  booking settles into history; wiped to zero.
- **Failed payments release unpaid slots (owner: cancelling payment
  still showed the charge):** `applyCapture()` failed path now cancels
  the order's bookings where paid is 0 (slots go free, history kept
  as cancelled); bookings holding money are never touched. Sheet
  failed line reworded to match. Live: book → fail → cancelled, slot
  free, landing owes nothing, same slot re-books 201; wiped to zero.
- **Taken message (owner log read: 1× 201 then 3× 409):** the 201 was
  real — two cricket-football blocks booked pending, zero orphan holds.
  The 409s were re-book attempts on taken slots, but the sheet showed a
  generic error + Retry, inviting the loop. The sheet now reads the
  `taken` code and shows its own amber line with no Retry; Pay hides,
  close clears picks and repaints. Live: foreign slot → 409 taken,
  page 200 with the line; temp account wiped (owner's two pending
  bookings left untouched).
- **Pay sheet + picked bar UI passes (owner-directed, four commits,
  previously unlogged):** sheet leads with due-now hero instead of the
  whole total; picked bar split into eyebrow + hero numeral, then
  rebuilt time-first (range hero, date/count/total eyebrow); flagship
  sheet (drag handle, X close, receipt list, glowing radio dots,
  sticky Pay footer, success medallion); entrance motion
  (veil-fade/sheet-rise, reduced-motion safe) + "Left to pay" balance
  line; tabular numerals throughout. No copy invented beyond one
  balance key; logic untouched.
- **Pay-remaining (owner: redirect to Pending after payment is a
  must):** `POST /api/payments/balance` mints a fresh order for exactly
  the owed balance (+ one created payment; settles through the same
  capture path, never moves money itself). Fresh checkouts refuse with
  409; attempts older than the hold window are voided (audited) and a
  new order goes through — an abandoned sheet can never dead-end
  Pending. Pending cards carry a Pay button (dev settles inline, prod
  waits for the webhook); the sheet redirects to `/pending` ~1.4s
  after a capture so the Paid moment still lands. Live: fresh 409 →
  stale 201 (full balance) → settle paid → re-pay 422 → unknown 404 →
  Pending shows history, no Pay button; wiped to zero.
- **Advance-only redirect + pending progress bars (previously
  unlogged):** sheet redirects to Pending only on advance-with-remainder
  captures; full captures stay for the Paid moment (receipt landing came
  later). Owed cards gain paid-fraction progress bars.
- **Booking receipt (owner: full payment needs its own page — yes):**
  `/orders/[orderId]` — status hero (Paid/Pending/Cancelled medallion
  + hero amount), slot receipt list, Total/Paid/Balance, mono order
  id, Pay-balance CTA into Pending when money is owed. Keyed by order
  so multi-slot checkouts read as one receipt. Sheet redirects full
  captures there (advance still lands in Pending); history rows link
  to their order. Ownership enforced (foreign orders 404). Live: 2-slot
  full order → Paid receipt; advance → Pending receipt with Pay
  balance; unknown 404, anon 307; wiped to zero.
- **Receipts live inside the dashboard (owner: orders page was
  chrome-naked):** all six chrome guards (bottom nav, sidebar, top
  bar, scroll line, navbar, footer) now treat `/orders/*` as app
  routes, with the Pending tab lit underneath. Receipt goes
  two-column on desktop (sticky summary left, slots right); Pending
  upcoming cards grid two-up. Pending also gains its Upcoming section
  (overdue-unpaid first, then today onward; paid upcoming included;
  every row links to its order receipt; settled past stays in
  history). Live: receipt 200 Paid, pending 200
  with Upcoming; wiped to zero.
- **Identity fan-out fixed (owner log read: /api/me ×14 per load,
  PC choking, dashboard spinning):** navbar, sidebar, top bar, staff
  chrome, and the guard each fired their own uncached probe on mount
  (StrictMode doubled it; navbar fetched even where hidden). New
  `components/lib/me.ts` — one 30s memory cache + one shared
  in-flight request for all five; navbar skips hidden routes; guard
  probes through the same flight and only logs out on authoritative
  dead (never on unknown). Single `/api/me` call site repo-wide.
- **Rotation race fixed (owner log read: /login 307 ping-pong with a
  live session, dashboard spinning):** parallel `rotateSession` calls
  with one refresh token interleaved lookup/delete, read as replays,
  and tripped the reuse nuke — sessions flapped dead-alive-dead while
  guards and gates bounced the tab. Rotations now single-flight per
  token hash server-side; genuinely sequential replays still nuke, as
  theft defense requires. Auth E2E 7/7 green with the change (replay
  revocation intact).
- **Cancel reason (owner: optional note, never an empty box):**
  cancel takes an optional ≤500-char reason onto the booking +
  audit; receipt and staff room render it only when present. Live:
  with-reason stored + shown, blank stored nothing + hidden; wiped.
- **Total balance field (owner: 960 must read 1060):** receipt
  keeps slot Balance and adds Total balance (remainder + open
  charges) beneath the charge lines. Live: Balance ₹1,200,
  Total balance ₹1,300 with a ₹100 charge; wiped.
- **Charge cancel (owner: in the edit options):** per-row Cancel
  with two-tap confirm on the detail form — pending charges delete
  (uncaptured payments voided, flag recomputed), paid money refuses
  (edit instead). Live: pending 200 gone + flag cleared, paid 422,
  unknown 404; wiped.
- **Cancel paid no-show (owner: next):** `POST
  /api/super-admin/bookings/cancel` (paid money only, no refunds,
  balance dies with the row, slot frees via the live index) +
  two-tap button on the detail room (unpaid rows get no button, route
  422s them anyway). Live: paid 200 → cancelled with money kept,
  slot free; unpaid/unknown/repeat refused; wiped.
- **Manual money in the payment record (owner: ₹500 cash missing
  from payments):** settled charges now write captured payment rows
  too (cash/GPay methods, charge-linked) on add and on settle-edits;
  reopening voids the manual rows. Existing settled charge
  backfilled. Live: cash add → captured row; pending → settle edit
  → captured row; reopen → voided; wiped.
- **Charged-paid stays Active (owner: extras after full pay must
  sit under active; cash/GPay record-only):** paid bookings with
  open charges count as Active via a maintained `hasPendingCharges`
  flag (written on charge add/edit/capture, backfilled); settled
  charges never count. Online mode renamed GPay. Live: paid+charge
  → active-only → pay → completed-only; wiped.
- **Charges on paid bookings (owner: ₹500 after full payment was
  invisible and unpayable):** charge map, hero total, and balance
  route now cover fully-paid upcoming bookings. Live: full pay →
  ₹500 charge → Pending shows note + hero → pays exactly 50000 →
  charge paid, booking stays paid; wiped.
- **Receipt pays in place (owner: receipt Pay bounced to Pending
  for a second Pay):** balance route takes an order id and settles
  the whole order under one fresh order; explicit taps void open
  attempts and mint — the 409 dead end is gone. Live: receipt Pay
  on a fresh order → 201 → settle → paid hero; wiped.
- **Charges on staff side too (owner: same in console):** list JSON
  + cards carry pending charge totals, detail money block lists
  charge lines with an all-in due. Live: charge 201 →
  chargesPaise 5000 → staff list + detail show it; wiped.
- **Charges flow into totals and settle (owner: ₹100 added but
  total never moved):** pending charges join every figure — Pending
  hero, card lines (`+ Racket`), progress base, Pay amount, receipt
  money + receipt lines. Balance orders cover remainder + charges
  (per-item payments); capture settles charges without touching slot
  math. Live: charge 201 → Pending shows note → due 82000 (72000 +
  10000) → settle → booking paid, charge paid, receipt lists it;
  wiped.
- **Special prices glow + next-day escape (owner: peak treatment
  for specials; dead-end at end-of-day — not too much, honest):**
  availability flags per-block overrides; special blocks wear the
  violet glow + tag (peak keeps amber, meanings stay distinct). When
  zero blocks are bookable, a Next-day card jumps to the next open
  date. Live: set 50000 → special/price true → clear → false; page
  200 (copy keys parse); wiped.
- **Player pending mirrors staff (owner: same pagination, ongoing
  on top, godlike):** Upcoming (overdue-first) + History with
  independent numbered pages (5 each), counts in headers, receipt
  links, Pay buttons, progress bars, light design system. Live: 7
  bookings paged 5+2 with current-page state; wiped.
- **Cancelled-paid truth (owner: paid bookings read Cancelled):**
  forensics showed 7 fully-paid rows flipped by my own test-time
  cancel-all script — money trail perfect, status artifact. Paid>0
  rows restored to paid/pending from money (2 genuine failed-payment
  cancels stay). Lesson: test wipes delete, never mass-cancel.
- **Payment times + detail redesign (owner: no time on payments,
  both pages):** receipt gains a payment timeline (amount, method,
  status, exact stamp); staff room matches it; heroes elevated.
- **Staff phone search (owner: type the number, find the player):**
  search bar over the calendar (10 digits in, exact E.164 on the
  indexed field — +91/91/0 prefixes tolerated); global hunt across
  dates with tabs + pages intact, clear chip exits, shareable URL.
  Live: 10-digit hunt finds the booking with its name, nobody gives
  zero rows, junk 422s, counts feed the dots; wiped.
  **Superseded 2026-11-29:** staff can search one-or-more digits, a name,
  or the full number across every date; the list reads bookings, not the
  empty orders table. See the 2026-11-29 build-log entry.
- **Staff calendar picker + sleek pass (owner: year/month jump,
  less heavy):** tappable month title opens a year pager + 12-month
  grid (server links, no JS); calendar and cards lightened — hairline
  rings, tighter type, glowing dots, weekend tint, 44px targets kept.
- **No-reload island + open-today + year grid (four commits,
  previously unlogged):** the room is one client island on two JSON
  routes (rows + month counts) — month moves, day picks, tabs, pages,
  search all repaint in place with shareable URLs; collapsible
  calendar (auto-folds on pick, date chip header); opens on today;
  12-year jump grid; today gets its own glowing disc.
- **Staff bookings calendar (owner: days as a calendar, numbered
  pages, 5-per-page sample):** month grid (Mon-first, month chevrons,
  today ring, red/emerald booking dots from one monthly count query)
  → day → Active/Completed tabs → identity cards → numbered
  pagination (`1 … n`, prev/next, offset on the date+status index).
  Page size is one constant (5 now). Live as chief: 7 rows → day
  filter + numbered page 2; wiped.
- **Staff bookings by day (owner: days first, then pending vs
  completed inside, godlike):** day rail (booking dates only,
  newest default) → Active/Completed tabs with per-day counts →
  cursor pages of identity cards. New indexed query
  (`date + status + _id`), `getBookingDates` doorway. Live as chief:
  2 dates → 3 day pills, day filter + face + completed tab all 200;
  wiped.
- **Staff bookings tabs + pages + identity (owner: layout, 1000s of
  rows, user details, godlike):** Active/Completed segmented tabs with
  live counts; cursor pages of 20 on an indexed query
  (`status + _id`, new migrate index) with Older/Newest; every card
  carries the player — fighter avatar in a red ring (initials
  medallion for walk-ins/deleted), name, phone, status pill, slot,
  amount; desktop grids two-up. Live as chief: 12 seeded rows paged
  5+5+2 (forced size) with Older dying on the last page and zero
  overlap; restored to 20; wiped.
- **Reuse ring + agreeing gates (owner log read: full-reload
  login↔dashboard ping-pong on a fresh server):** single-hash grace
  couldn't cover background tabs waking with older tokens, and gates
  read the still-valid JWT while /api/me read the store — dead vs
  alive forever. Rotations now keep an atomic 5-deep grace ring (10
  min); gates check the token store, so a true death ends in one
  login redirect instead of a loop. E2E aged to the ring contract —
  full 7/7 green on a clean server.
- **Grace missed hand-made docs (owner audit read: 414 reuses/hr
  with grace live):** the write targeted string `_id`s, but chief
  docs carry ObjectId `_id`s under string JWT subs — grace never
  landed for them, so every chief rotation race still nuked. Writes
  now fall back to ObjectId in users + admins. Rotation E2E green
  in isolation; one full-parallel run flaked under load (weak dev
  server + owner traffic, not the change).
- **Shared-response bug (owner symptom: to-and-fro /dashboard loop,
  sidebar identity never loads, infinite load — my regression):** the
  shared helper passed one `Response` to all readers, but a body reads
  once — whoever parsed second got nothing, so the guard read "dead"
  while gates read "alive". Now the flight shares the parsed result;
  E2E 7/7 green again.
- **Reuse-nuke tamed (owner audit read: 256 `refresh.reuse` kills in
  one hour):** the hair-trigger fired on innocent stale retries (tabs
  racing, in-flight requests outliving a rotation) and flapped every
  session dead-alive-dead. Each rotation now graces its consumed hash
  for 120s (`prevRefresh` on the user row): a graced replay dies
  quietly as expired, everyone else keeps working; anything older
  still nukes as theft. E2E rewritten to the contract (stale→expired
  + survivors work, prev-prev→reuse + revoked) — 7/7 green.
- **Staff bookings home (extra charges + cancel will ride here):**
  Bookings tab in the console (new icon, sidebar + drawer) →
  `/super-admin/bookings` (newest-first rows with status pills into
  each room) → `/super-admin/bookings/[id]` (player, slot, money,
  payments, extra charges with honest empty state). Gates accept
  admin + super-admin from day one so Phase 6/7 plug in with zero
  rework. Live as chief: list 200 with the fresh booking, detail 200
  with payments + charges, anon 307; temp wiped.
- **Booking confirmations (owner: admin side receives, brief §6):**
  `notifyBookingConfirmed({ orderId })` resolves the order, sends one
  Meta-template-shaped confirmation to player + env admin number
  (player always; admin skipped + audited when unset), retries twice,
  and on total failure writes a paymentLogs record + `notify.failed`
  audit. Fired from `after()` in both capture routes — webhooks stay
  fast-200, notifications never break money. Live WhatsApp branch
  implemented in-adapter (keys unlock it, no call-site changes). Live:
  capture → inbox entry to both numbers with template + full params;
   `.env` staging reverted; wiped to zero. Suite 37 → 39.
- **Pay-before-book (owner: Rs.0-paid bookings must never exist):**
  reserve (holds + order + intent, zero rows) → capture creates bookings
  paid from the first paise via `applyCapture` (webhook + mock share the
  branch; duplicate deliveries noop on existing rows, races serialize on
  `booked_slot_unique` with cleanup + winner hand-back). Abandoned sheets
  leave expiring holds only. Reserve refuses Rs.0 orders (zero-advance
  config). Taken-at-confirm 409s with no rows; real-money-taken webhooks
  200 + `payment.needs-refund` audit. Sheet warns the hold window (slot
  goes free). Live: reserve 0 rows → capture creates paid → dup noop →
  taken-at-confirm clean → webhook needs-refund flagged → zero-advance
  422; wiped to zero.
- **Per-booking refund ticks (owner: marking is one by one, no bulk):**
  bulk day-cancel/revert removed entirely. Shutting (venue/sport/court/
  block) only blocks - a counted confirm names the workload, booking rows
  stay live. Each handover is one super-admin-only tick: flips that single
  booking to refund-done, stamps the scope, and writes the money row (amount
  within paid, Cash/GPay, note, recorder, timestamp) in a single write.
  A covering shut is required (player-fault bookings can never be ticked);
  dupes 409; unpaid/cancelled/non-covered refused with the field named.
  Refunds checklist (5-per-page) lives under each shut row and auto-opens
  after every shut; detail room is read-only; receipt timeline shows each
  refund. Live: shut-no-mark, tick flips+stamps, dup 409, over/bad-mode 422,
  no-shut/wrong-scope/cancelled/zero-paid refused, edit works, venue-wide
  paging 5+5, room shows line with no form; wiped to zero.
  Refined: no amount entry — the tick shows the paid sum auto-filled and the
  server still caps 1..paid; checklist rows are cards (avatar dot, slot +
  paid); shut reflects back everywhere with a "Shut — refund to follow" tag
  (player Current list, receipt lines, staff list cards, detail room; list
  JSON carries `shut`). Live: paging 5+2, tick flips+stamps+records, dup 409,
  bad-mode/over-paid/wrong-scope/no-shut/cancelled/zero-paid 422s, PATCH edit,
  both lists flag shut, room + pending + receipt show the tag; wiped to zero.
  Fixed: staff bookings list crashed (`courtSport` used before declare) — one
  declaration moved above the loop; verified the same pattern is correct in
  Pending, receipt, and the rows JSON; tsc/lint/tests green.
  Hardened: one shared `RefundExpander` collapsible now fronts the checklist
  on all four shut spots (venue rows, sport rows, court rows, block dialog —
  the dialog previously showed the list always-open). Fresh shuts still
  auto-open; one tap collapses. Sport/court pages render 200 with the menu;
  court grid picks its date client-side so its menu appears once a shut date
  is picked (same component, copy confirmed wired).
  Note shown: the optional handover note now renders under the refund line in
  the staff room and under the refund entry in the player receipt (empty notes
  render nothing). Live: tick-with-note shows in both rooms; wiped to zero.
  Dialog-local confirm: the block "shut with live bookings" confirm used to
  pop at the page top, far from the slot dialog — it now renders inside the
  dialog under "Close this block" (sport/court confirms stay at top).
  De-duped: court page showed two Refunds menus for one shut (list row + slot
  dialog) — the list-row menu now renders only where no dialog exists (sport
  page, venue list); the court page keeps the single dialog menu.
  Refinement: whole-court rows on the court page kept their menu after all —
  only single-slot rows stay dialog-only, so a full-court shutdown still
  lists every slot's bookings in one place.
  Re-sweep: venue auto-open still wired to the same expander state; Pending
  History tags (Refund done / Cancelled) confirmed; sport page keeps its row
  menus (no dialog there). One real miss caught: moving the block confirm
  into the dialog left a stale-confirm trap (confirm for slot A surviving
  into slot B) — the confirm is now cleared on dialog open, close, and
  reopen.
  Pay-after-shut closed: balance top-ups on shut-covered bookings are refused
  (single tap 422 `shut`; whole orders pay on with covered bookings left
  out and audit-noted). Pending cards and the receipt hide the pay button for
  covered bookings (receipt shows the shut tag when nothing is payable, and
  prices the button on the open dues only). Live: shut tap refused, mixed
  order collects the open due only with nothing minted on the shut booking,
  open tap still 201, one pay button on the open card, all-shut receipt has
  the tag and no button; wiped to zero. Fixed en route: receipt declared
  its shut map after first use (same TDZ class as the courtSport crash —
  tsc cannot see it inside callbacks, so declaration order was eyeballed on
  every touched file).
  k6 same-slot race (Phase 4 exit debt, owner: needed): `tests/k6/
  same-slot-race.js` + `npm run test:race`. 25 temp players race one free
  slot (scout picks it two days out); each racer is built serially in
  setup (bcryptjs is pure-JS CPU burn — 25 parallel hashes starved the dev
  box, so sessions are minted up front and the VU phase fires booking
  POSTs only). Thresholds: exactly 1 win, 24 `409 taken`, 0 errors; the
  referee re-reads availability and the slot must be held. Live on :3000:
  1×201, 24×409 taken, 25/25 checks, slot held, 27 temp users + 1 hold
  wiped to zero.
  Money wording + mode filters (owner: "Online" confuses with GPay,
  table must be godlike): app-paid money is now labelled "Through app"
  instead of "Online"; the Money table gained All / Through app / Cash /
  GPay sub-filter chips with live counts on the Money-in, Money-out and
  Failed tabs; rows got avatar tiles, quoted notes with a teal rail,
  staggered rise-in, a breathing verdict halo and gradient numerals; the
  calendar folds away behind a "Pick a day" bar so the table owns the
  screen. Live: filters render with real counts; wiped to zero.
- **Refund rows name both sides (owner: "just GPay" is too blunt — the
  advance was app-paid):** Money out-lines, the staff booking room, and
  the player receipt now read "Through app → GPay" whenever the hand it
  left by differs from the pocket it came from (same method both ends
  stays one word). The origin is the booking's first captured payment;
  needs no new copy. Live: mixed methods ticked, API carries the origin,
  all three surfaces show the arrow; wiped to zero.
- **Refunded bookings link back + plain "Refunds" (owner: in-rows hide
  the refund, "Money out" is vague):** Money-in rows now carry a teal
  "Refund done · ₹X · method" chip naming the handover, and the section
  is renamed Money out → Refunds everywhere (tab, hero, copy). Live:
  full loop proved (pay → tick → in-row links the refund, out-row names
  both sides, gap 0); wiped to zero.
- **Money: uncollectible shut split, Extras tab, gap guidance (owner:
  "does not tally" must say where to look; shut balances can't be
  collected; show extra charges properly):** the tally splits owed money
  sitting on shut bookings (`owedShut` + count) with an amber callout —
  uncollectible while shut, it waits out the auto-cancel sweep; the
  verdict band names the likely culprit when the gap isn't zero
  (over-recorded → look for a duplicate or manual payment; under →
  look for a missing payment row); and a dedicated **Extras** tab lists
  every extra charge — open ones with violet tags, settled ones with
  their settling order. Live: mixed methods, owed/owedShut exact,
  gap guidance both directions, settled charge in expected; wiped to
  zero.
- **Counter booking (Phase 6 walk-in, pulled forward on owner order):**
  `POST /api/super-admin/bookings/manual` — walk-in name + phone
  (attaches to the player on phone match, counter booking otherwise),
  slots across one or several courts in one call, cash/GPay recorded as
  captured payment rows, booking born paid in full. Same quote + one
  -winner guard as player bookings (taken/shut/elapsed refuse with the
  same codes; dup key voids the whole batch with a 409, no orphans);
  admin + super-admin, CSRF, rate-limited, audit-logged. Sport page
  gains the counter picker (free slots only — booked/held/shut/elapsed
  shown but untappable, pick numbers, court-grouped checkout with
  subtotals, name + 10-digit phone validation, cash/GPay toggle); court
  page deliberately untouched; the picker auto-steps to tomorrow when
  today is fully elapsed (viewing never jumps). Live: multi pick 201
  born paid with captured cash row, dup 409 with no double row, bad
  phone/method/sport refused, shut 422, toggles only on sport page;
  wiped to zero.
- **Record-payment (owner: cash/GPay at the counter must land):**
  `POST /api/super-admin/bookings/record-payment` — one captured
  cash/GPay row + paid bump in one write (payment first, booking
  guarded; failure voids the payment), 1..balance bounds, shut bookings
  refused with 422 `shut` like the player wall. Booking room shows the
  form only while a balance is owed on a live, unshut booking. Money
  tally picks the rows up with zero changes (same two writes it reads).
  Live: full cash → paid, partial GPay stays pending, over/bad 422,
  shut 422 + hidden form, tally inCash/inGPay + gap 0; wiped to zero.
- **Orders are a real entity (owner: "one order of 4 slots must stay one
  order", every screen; a sale is a sale):**
  - `lib/orders.js` — order record shape (id, `source: app|counter`,
    customer, phone, sport, date, mode, method, totals, status, `lines`
    = every slot of the sale) + `orderStatus` (derived from the
    bookings, never from a stored flag) + `orderTotals` (live bookings
    only: a cancelled or refunded slot owes nothing, and its open
    charges die with it). `lib/order-list.js` — the staff list, built
    from **bookings + payments** (not from the order rows) so every sale
    ever made shows up exactly once even before orders were stored; the
    order row only adds customer, hand, and counter/app source.
  - `data/site.js` doorways: `saveOrder`, `getOrderById`,
    `getOrdersByIds`, `getOrdersByDate`, `getOrdersByPhone`,
    `getBookingsByIds`, `getPaymentsByOrderIds`, `saveCounterRows`,
    `savePaymentRow`, `bumpBookingPaid`. **One writer:** the manual
    route no longer touches the mock files itself — it writes through
    the doorway (the old alias-vs-relative import split had the route
    writing into one store while the data layer read another).
  - `bookingSchema` keeps `orderId` (it was being stripped on read, so
    a booking row could not say which order it belonged to).
  - App checkout and counter sale now write the SAME order record, and
    the booking rows carry the order id (player bookings born in
    capture already did).
- **One order, one entry, on every screen (owner: "destroy the idea of
  showing 4 slots as 4 different orders"):**
  - Staff bookings console lists **orders**, not slots: one card per
    sale (player + their picture, phone, sport, slot count, order id,
    Total, Paid, Extra charges, Final due, status) → tap opens the
    order. The raw per-slot list stays available for the per-slot tools.
  - Money console `Money in` shows **one row per order** (figures
    summed, Total − Paid = Due still holds on the row); the other tabs
    stay per-item on purpose (owed, failed, and extras are per-payment
    facts). CSV and PDF keep every per-payment row for the auditor.
  - `GET /api/super-admin/orders` — the staff order list: a date, or a
    counter search by name / any run of phone digits (one or more; no
    date needed), with status categories `all | active | paid | pending |
    cancelled | refund-done` and a count for every category. Pages are cut
    out of ORDERS, so an order never straddles a page; `?tab=active|completed`
    is still honoured for older links.
- **Order pages (owner: "the order page is for viewing, the booking
  form is a different page"):**
  - `/super-admin/orders/[orderId]` — **details only**: order id,
    customer, date, sport, source (Counter/App), hand, totals
    (Total/Paid/Balance/Charges/Due), payments grouped by hand (a
    four-slot counter sale reads as ONE payment of ₹2,400, not four),
    read-only slot table, and one button → the booking form.
  - `/super-admin/orders/[orderId]/form` — **the booking form of the
    whole sale**, one of each action (no repeats): ONE extra-charges
    section for the order, ONE cancel-order action (with reason), ONE
    record-payment action for the order balance, and the slots listed
    read-only (per-slot work stays in the single-booking room).
  - `POST /api/super-admin/bookings/order/record-payment` — one payment
    for a whole order, paid down across the slots in slot order (each
    slot takes at most its own balance, one captured row per slot
    touched so the ledger stays per booking); shut slots refuse like
    the single-booking route.
  - `POST /api/super-admin/bookings/cancel-order` — cancels every live
    paid booking of the order under the single-cancel rules (paid stays,
    balance dies); already-closed and unpaid bookings are skipped and
    named, never failed; one audit row per cancelled booking.
  - Extra charges can be raised for a WHOLE order (`orderId` on the
    charge row): the API resolves the order's bookings, hangs the
    charge on the order's first booking, and the single-booking room
    hides order-level charges so nothing shows twice.
- **Counter sale hardening (owner: "4 slots became 4 orders"):**
  one POST = one order (one order id, N bookings, N payments, one
  receipt); a synchronous double-tap guard in the UI plus a per-cart
  idempotency key (a replay answers the stored order instead of
  minting a new one); an in-flight slot lock so a double-tap can never
  write twice (the loser gets 409 taken); the order row is written
  only after the sale succeeds, so a refused sale leaves no order
  behind; the slot limit was removed (owner: no limit) — bulk sales
  are one order of any size; the counter flow ends on the order
  receipt with a "View receipt" button.
- **Money CSV + PDF (owner: "download the entire report for a day, a
  month, a year"; CSV raw data, PDF styled):**
  `GET /api/super-admin/reconciliation/csv` and `.../pdf` — day, month,
  or year scopes, super-admin only, rate-limited, no-store, attachment
  download. The CSV is raw data only (no advice): scope totals, one row
  per day, gap rows, and every order row with every column, one steady
  28-column grid, BOM + CRLF + `sep=,` so Excel opens it correctly. The
  PDF is a styled A4-portrait report (cover with the headline figures,
  day totals, gap rows, every order as a card) written with a
  dependency-free PDF writer — no font files ship, text wraps instead
  of being cut. Both keep every per-payment row so the auditor sees
  the raw detail. A counter payment split across slots is named as
  **one payment, split across N slots** in the CSV and grouped into one
  PDF payment line; the PDF carries a "What each column means" legend
  before the day totals, and the export test rebuilds hand tallies to
  prove both files match.
- **Known limits (honest):** the staff order list reads up to **10,000**
  bookings (10 pages of 1,000) and shows a visible truncation notice when
  the cap is reached — a larger day needs a narrower date/search. Counter
  search is a case-insensitive "contains" match (phone digits or name),
  which scans; fine at venue scale, but tens of thousands of bookings would
  want an Atlas Search index. An order-level charge is stored against the
  order's first booking (counted once, shown once; the Extras tab attributes
  it to that slot). `orders.status` is informational only — the live status
  is always derived from the bookings. Whole-order restore exists: it
  re-checks every cancelled slot through `quoteBooking`, restores the free
  ones, and names the slots it had to skip. The live database still has
  **0 `orders` rows** for its 58 pre-order bookings; the staff list and
  search read bookings + payments, so none of those sales disappear, and
  the order row only adds method/source when present.
  Fixed en route: both new writers stored `createdAt` as a Date object,
  which fails the zod string check on every read — receipts, rooms,
  and the tally 500d anywhere those rows appeared (bisect isolated it
  to the new payment rows). All writers now use ISO strings; one
  orphaned row from the earlier prove cleaned.
- **Money console / daily reconciliation (Phase 5 bullet, owner: godlike,
  full-screen, super detailed):** new staff `Money` tab (`/super-admin/
  money`, super-admin only) with `GET /api/super-admin/reconciliation`
  (?date tally + per-line rows, ?month status dots). One day tallies to:
  money in split online/cash/GPay (plus on-open vs settled), money out
  (refunds handed over, with note + who), expected (paid sums), still
  owed (balances + each open extra charge as its own violet-tagged row),
  refunds still to hand over on shut bookings, failed payments, and the
  gap band (recorded minus expected). Every table row carries player +
  phone, slot, booking status pill, timestamp where one exists, and a
  clickable order id into the new staff order receipt (`/super-admin/
  orders/[orderId]` — hero, money summary, payments timeline with notes,
  bookings linking to their rooms, no pay button). Month calendar with
  green/amber/red dots, collapsible, legend; 5-per-page numbered tables;
  explainer note last; server-rendered first paint via `lib/reconcile.js`
  (shared with the route). Live: 8 in-rows incl. methods, charge +
  recorder rows, gap 0, page 2 renders, order links + pills + stamps,
  staff order 200 with bookings + notes; wiped to zero.

### 2026-11-29 — Smart counter search, status categories, truthful closed charges (owner-directed)

- **Smart counter search (owner: two digits glitched; one is enough):** the
  staff list now reads **bookings**, not the empty `orders` table, so every
  sale ever made answers — including the 58 live bookings whose 50 payment
  `orderId`s have no order row. New `searchBookings` doorway matches a
  **name** (customer name or account username) or **any run of digits** in
  the phone, case-insensitive "contains"; the full number, `+91`, spaces and
  dashes still work. `GET /api/super-admin/orders` takes `?q=` (older
  `?phone=` still accepted), trims/caps the term at 60 chars, and needs no
  date. One rule everywhere: **any non-empty term searches** — one digit or
  one letter is enough; short fragments no longer 422. Search spans every
  date, groups into one card per order, and is shareable in `?q=`.
  UI: letters are kept (no digit stripping, no numeric-only keyboard),
  placeholder is "Name or last digits of the phone", a new search clears the
  old rows first, a failed load says "Could not load bookings. Check the
  connection and try again.", and Clear returns to today/today's month. Live
  copy updated in `settings.ui`; new keys fall back to mock. Proof: `7890`
  and `Veera` both return the 4-slot Veerasaamy sale on 28 Nov (₹2,700, paid
  ₹2,700); before the fix, search returned zero for every phone because it
  read the empty orders collection.
- **Status categories (owner: add refund done, cancelled):** the old
  Active/Completed switch became six count chips — **All, Active, Paid,
  Pending, Cancelled, Refund done**. Counts are **orders**, not slots, for
  the current day/search; filtering runs server-side so it covers the whole
  dataset, and every chip keeps an honest count while the list is narrowed.
  Default stays Active (paid + pending); All shows everything; the choice is
  in `?status=`, survives paging/date/search, and older `?tab=` links still
  map. An empty category reads "No orders in this category." Tests seed a
  paid, a cancelled, and a refund-done sale and prove each chip returns only
  its own orders and that the counts add up.
- **Bookings cards, godlike pass (UI only):** one premium card per order —
  date tile with weekday, a 52/60px avatar (larger than the date tile) with a
  status-coloured corner dot, status pill, sport/slots/method/order-id meta,
  slot chips (first six +N), violet extra-charge and teal refund panels,
  Total/Paid/Final due with a paid/owed bar, a brand "Open order" button,
  and the existing cancel control where allowed. Mobile moves the status
  pill into the meta line so the avatar/name breathe; closed orders get a
  neutral bar; cards lift on hover. Same fields, links, totals, and cancel
  rule — no booking/order data changed.
- **Closed charges tell the truth (owner: refunded order showed Pending):**
  a pending charge on a **closed slot or closed order** is now labelled
  **"Not charged"** (grey), and a fully closed order adds **"Order closed —
  not collected."** It is still excluded from Final due (money-first rule).
  Applied to the bookings card, order details, order form, and slot room; the
  slot room also stops showing the unpaid balance or charge as due on a
  cancelled/refunded slot. Charge records are untouched — display only, so
  CSV/PDF and reconciliation keep their raw pending row. Voiding such a
  charge in the ledger would be a separate accounting change, not done here.
- **Money table + exports:** the Money-in Booking cell renders a grouped
  order as sport + count and one clean per-slot line (`Court 1 ·
  09:00–10:00`), never a pipe-joined sentence. A counter payment split across
  slots is named **"one payment, split across N slots"** in CSV and grouped
  into one PDF payment line; the PDF keeps its A4 cards, legend, and
  no-truncation layout. The export test rebuilds hand tallies and proves the
  files match.
- **Counter extras inside the sale form (owner: same concept as app-order
  extras; registered players can pay in the app, walk-ins pay now):**
  the counter cart now has one **Extra charges** section. On a 10-digit
  phone a staff-only `GET /api/super-admin/bookings/manual?phone=` lookup
  marks the sale **Registered player** (account name shown) or **New
  walk-in**; a lookup failure safely behaves as a walk-in. Each extra is a
  free label + ₹ amount; a registered player's line can be **Cash now /
  GPay now / Pay in app later**, while a walk-in's extras are forced to
  the sale's single hand (cash or GPay) by both UI and server (`no-account`
  / `extras-method` 422s). The rows are exactly the staff extra-charge
  shape: order-level charge on the order's first slot (`orderId`),
  `paymentMode`/`status`, `recordedBy`, ISO time; cash/GPay adds the same
  captured `chargeId` payment row (no second order id); pending adds no
  payment and sets `hasPendingCharges` on the first booking. The sale's
  order row and slot totals stay slot-only — extras remain separate lines,
  exactly like an extra added immediately after an app order. The cart
  shows slots + extras + **Collect now** (pending excluded) and the done
  card names the pending amount. The idempotency fingerprint includes the
  extras (label/amount/mode), so a replay is safe and a changed cart gets
  `409 key-mismatch`; extra rows are validated before writing and a failed
  batch is rolled back. The order row is still the final success marker.
  **Name rule:** the phone decides it — a registered player's account name
  wins, the typed name is optional/ignored and the field is shown disabled
  with the account name; a new walk-in must carry a name (server
  `customerName` field error). New copy keys fall back to mock (no seed).
  Tests cover the registered pending/paid shapes, walk-in refusals, lookup,
  replay and the name rule: **119/119 across 21 files**.
- **Player dashboard: one order card + one owed figure (owner: paid extra looked
  active; dashboard ₹8,210 vs pending ₹8,610; one sale split across pages):**
  `/dashboard` and `/pending` now read the same order rows and the same pure
  `playerOrderView`. Owed = live **non-shut** slot balances + open extra charges;
  shut money is a separate **refund-to-follow** bucket, and fully paid upcoming
  orders sit under **Paid upcoming**, not "To pay". Counts are **orders**, not
  slots. Live result: **₹7,890 across 6 owed orders**; the old difference was the
  ₹720 shut badminton balance (now refund-to-follow) and the still-open ₹400 bat
  charge on 30 Nov; the ₹600 paid extra is not in owed. The 29 Nov 4-slot order
  is one Paid upcoming card (3 paid + 1 cancelled) with **₹4,800 slots + ₹600
  extras = ₹5,400 collected**. The order receipt now separates **Slots total /
  Slots paid / Extras paid / Total collected**, tags the cancelled slot with its
  own reason and **Money kept**, shows "Not charged" for pending charges on
  closed slots, and only shows an order-level reason when every slot is closed.
  Regression coverage: player owed/buckets, paid/shut extras, mixed shut/live
  money, plus the balance-route test. **119/119 across 21 files**.
- **Player could not pay a counter extra when the order had a cancelled slot
  (owner log: `POST /api/payments/balance` 422 twice):** a whole-order pay
  tap resolved every booking from the order's payments and rejected the
  first non-live status, so one cancelled slot blocked the live slots'
  pending bat charge. New pure `payableTargets` filters whole-order taps to
  `pending | paid` slots; a single-slot tap on a closed slot still answers
  422. A route regression test recreates a 3-slot counter sale with one
  cancelled slot and a ₹600 pending charge: due ₹600, only live booking ids,
  one fresh charge payment, no charge on the cancelled slot. The player order
  page now uses the same money-first `orderStatus` and live-only balance/
  charges, so a mixed order reads Paid when its live slots are paid and never
  offers a closed-slot charge. The live order
  `manual-mx0x8o0l-zgv5v53r` matched the shape (3 paid + 1 cancelled; its
  ₹600 charge is now paid). Checks: **119/119 across 21 files**.
- **Player pending page rebuilt (owner: “people scroll too much; use filters,
  handle the exceptions”):** `/pending` is now a filtered app screen, not a
  vertical dump. **To pay / Paid / Shut / History** switch instantly on the
  client with order counts; the filter rail sticks under the 77px mobile top
  bar and at the top on desktop. Pagination is client-side (5 orders for
  To pay / Paid / Shut, 8 compact rows for History), every category has its
  own empty state, past unpaid orders carry **Overdue**, and counts/labels are
  plural-correct. One compact card per sale shows due now, slots paid,
  slot-status chips, extras, cancelled reason + money kept, shut refund-to-
  follow, settled/paid states, one Pay button and one receipt link. The hero
  reads **₹7,890 across 6 orders**; `/dashboard` carries the same figure and
  count. Verified at 320/360/390/1440px with no horizontal overflow, no
  console errors, and no hydration errors.
- **Order receipt polished and made truthful:** the Pay CTA (and unpaid warning)
  now sits directly under the status hero, before the payments timeline; the
  summary has one **Balance** row instead of “Balance” plus “Total balance”;
  **Your slots** is a named section; every pending slot shows **Paid ₹X ·
  Balance ₹Y**; every payment row is labelled with its slot and
  **Advance/Balance** (full payments stay unlabelled), method-friendly
  “Through app / Cash / GPay · Paid”, and refund notes. A paid order with a
  cancelled slot reads **Settled**, a cancelled order shows **Money kept**, and
  a shut order shows **refund-to-follow ₹180**, never “Pending ₹0”. The back
  arrow returns to the exact source tab. Two columns start at `xl` so tablets
  stack readably; the receipt is clean at 320px. The Pay button also states
  **“One payment settles every open slot on this order.”**
- **App orders are now whole-order payment only (server-enforced):** the
  balance endpoint accepts `{ orderId }` for a sale, or `{ bookingId }` only
  for a legacy booking with no parent order. A `bookingId` request for a
  booking with its own `orderId` or any captured non-charge sale payment is
  refused with **422 `order-payment-required`**. A balance-order id or
  charge-order id is refused with **422 `order-mismatch`**, closing the
  loophole where `order_MOCK072…` could pay only the 11:00 slot. Sale-order
  targeting re-checks every booking’s parent order before writing anything;
  no rejected request creates a payment. Legacy no-order bookings still work.
  Order grouping now also falls back to `booking.orderId` for zero-advance
  sales, so the UI always sends the order. Route tests cover: one-slot via
  payments (reject), one-slot via direct order id (reject), balance-order id
  (reject), legacy booking (pay), direct order (pay), and mixed
  cancelled/live order. Live probes: `bookingId` 422 and balance-order id 422,
  with no writes.
- **Booking screen picked-slots bar no longer traps the court rail:** when
  picks are active, the booking screen reserves `pb-40 md:pb-28`, so Court 2
  and Court 3 slots can scroll clear of the fixed picked/pay bar instead of
  sitting underneath it.
- **Live data audit (29 Nov 2026):** independent grouping from raw
  bookings/payments matches the UI: **6 owed orders / ₹7,890**, **1 paid
  upcoming / ₹5,400 collected**, **2 shut (₹180 + ₹500)**, **24 history**.
  The 30 Nov 4-slot sale is ₹3,280 due (₹2,880 slot balances + ₹400 bat); the
  29 Nov 4-slot sale is ₹5,400 collected (₹4,800 slots + ₹600 bat) with one
  cancelled slot and ₹1,200 kept. All 41 player bookings’ `paidPaise` match
  their captured slot payments, and all 6 extra-charge statuses match their
  captured charge payments. Known data hygiene: five old 22 Nov `refund-done`
  bookings have no refund row (₹3,320 collected), and two order rows have stale
  paid totals (₹450 vs ₹1,170; ₹960 vs ₹1,920); player money reads the
  booking/payment ledger, so displayed totals are correct.
- **Holes closed in this run:** #1 order charge vanishing; #2 cancel now
  persists and frees unpaid slots; #3 whole-order restore re-checks each
  cancelled slot via `quoteBooking`, restores the free ones and names the
  skipped; #4 10,000-booking cap (10 × 1,000) with a visible truncation
  notice; #5 "Whole order" labels in Money Extras/CSV/PDF; #6 cart
  fingerprint on replay (same key + same cart returns the order; different
  cart 409s and the client retakes with a fresh key); #8 one PDF card per
  order with its slot table; #9 split-payment labels; #12 smart search; #13
  counter phone exactly 10 digits (client + server). #7 added the Atlas
  indexes + 24h `manualIdem` TTL to `scripts/migrate.cjs` — **not run yet**.
- **Still open (small):** #10 a legacy sale with no payment/order row must
  open its slot room instead of `/orders/<booking-id>` (zero affected rows
  today); #11 the month calendar dots still follow raw bookings/slots instead
  of order/sale counts. Data hygiene: five old 22 Nov `refund-done` bookings
  have no refund row (₹3,320 collected); two order rows carry stale paid totals
  (₹450 vs ₹1,170 and ₹960 vs ₹1,920); player money reads bookings/payments, so
  no displayed total is wrong.
- **Verification (latest):** `tsc --noEmit` + `eslint` clean; **136/136 tests
  across 22 files**; live read-only money audit matched the UI (6 owed /
  ₹7,890, 1 paid / ₹5,400, 2 shut, 24 history); live balance guard probes
  returned 422 for the 11:00 booking id and its balance-order id with no writes;
  the pending/receipt screens were checked at 320–1440px with no horizontal
  overflow or console errors. The earlier search proof remains: intentionally
  broad on one digit (nearly every phone matches) and paged; 2–3 digits narrow
  it. The regex scan is fine at 71 bookings; an Atlas Search index is the
  tens-of-thousands answer.
- **Next actions (owner picks):**
  1. Commit the working tree (no push until owner says).
  2. Decide the legacy data repair: five 22 Nov refund-done rows with no refund
     records, and the two stale order-row paid totals.
  3. Bulk payment option B (settle several pending orders in one hand).
  4. Close hole 10, then hole 11.
  5. Razorpay test keys → Phase 5 exit E2E; live-key swap stays pre-launch.
  6. Say "run migrate" to apply the indexes + `manualIdem` TTL.
  7. Phase 6 weekly calendar.

---

### 2026-12-04 - Site Config page CRUD, Events media system, cross-cutting fixes

> Owner-directed pass. This entry supersedes any earlier "read-only Site Config
> snapshot", "6-7 event photos", "placeholder Events", "153/153 tests" or
> "working tree clean" claim it contradicts. Everything below is **uncommitted
> on top of `1bbe8ba`**; nothing was pushed.

#### Site Config page CRUD (Home / About / Enquiry / Footer / Events)

- **Hub is now a real editor hub.** `/super-admin/site-config` still lists Home,
  About, Enquiry, Events, Navbar and Footer, but every public-page card now opens
  a working editor instead of a read-only snapshot. Navbar was already editable.
- **Shared editor system.** `components/super-admin/home-config-editor.tsx` now
  exports the reusable field, card, item-action, image and video components used
  by the other editors: `TextField`, `TextAreaField`, `ImageField`,
  `VideoUploadButton`, `SectionCard`, `MiniSection`, `ItemActions`, `AddButton`,
  `AccentLine`, `MAX_IMAGE_BYTES`, `MAX_VIDEO_BYTES`, `isImageFile`, `isVideoFile`,
  image/video accept lists. Editors share sticky save bars, dirty/reset state,
  character counters, required-field validation, live previews, toast feedback,
  loading spinners and upload gating.
- **Footer editor - `/super-admin/site-config/footer`.** Full CRUD for Explore/
  Follow/Find-us headings, social links (add/edit/remove/reorder; one per
  network), address, directions label and rights line. Brand name, venue area,
  logo and Explore links are shared with the Navbar editor (not duplicated). New
  API: `GET|PATCH /api/super-admin/site-config/footer`
  (`app/api/super-admin/site-config/footer/route.ts`). Created
  `components/super-admin/footer-config-editor.tsx`. The footer preview reuses
  the real footer language. Fixed the circular logo clipping and reduced the
  displayed logo to 144px mobile / 160px desktop. Test edits were restored.
- **Footer ImageKit de-duplication.** Brand-logo uploads now use the stable
  ImageKit filename `brand-logo` so replacing the logo overwrites the one CDN
  asset instead of creating `brand-logo-<stamp>` copies. Orphan test assets from
  earlier uploads were deleted. The live logo still uses the same URL path.
- **Home editor - `/super-admin/site-config/home`.** Full CRUD for the hero
  carousel (slides, captions, accents, posters, WebM/MP4 sources, labels,
  `slideSeconds`), experience band (image, eyebrow, heading, accent, body,
  points, CTA), booking steps + Visit card, testimonials (quote/name/handle,
  add/remove/reorder) and the closer. API:
  `GET|PATCH /api/super-admin/site-config/home`
  (`app/api/super-admin/site-config/home/route.ts`). Editor:
  `components/super-admin/home-config-editor.tsx`. Playwright edited every
  section, saved, verified the public page, then restored.
- **About editor - `/super-admin/site-config/about`.** Full CRUD for the hero
  image carousel (up to 6 slides, `slideSeconds`, labels), brand film
  (source/description, play/pause/mute/unmute/seek labels), owner spotlight
  (name/quote/image/alt), FAQs (up to 10, add/remove/reorder) and closer.
  API: `GET|PATCH /api/super-admin/site-config/about`; writes `about-hero`
  fields plus `settings.ui.about` labels. Editor:
  `components/super-admin/about-config-editor.tsx`. Tested and restored.
- **Enquiry editor - `/super-admin/site-config/enquiry`.** Full CRUD for the
  intro (eyebrow/heading/subheading), form field labels and placeholders for
  Name/Email/Phone/Question, submit/sending/send-another copy, required/invalid
  email/invalid phone messages, success/failure bodies, slow-down message and
  outcomes. Social links and venue address are shown as shared footer content
  with a direct link to Footer settings. API:
  `GET|PATCH /api/super-admin/site-config/enquiry`; editor:
  `components/super-admin/enquiry-config-editor.tsx`. `enquiryPageSchema` now
  requires non-empty critical copy. Tested and restored.
- **All Site Config APIs** use the same security envelope: Super-Admin session,
  CSRF verification, 30/hour per-IP limiter with `Retry-After`, Zod validation,
  audit log, Atlas `siteContent`/`settings` writes (mock fallback) and
  `revalidatePath` for the public page. `enquiry` and `events` are new API
  directories; `about`, `home` and `footer` complete the set.

#### Events admin, schema and data

- **Data model changed to a strict media contract.** Every event now has exactly
  **3 videos** and exactly **6 photos** (owner changed the old 6-7 photo rule to
  "6 assets max"). `data/schemas.js` enforces:
  - `videos`: exactly 3; each `{id, src, caption, duration}`; `duration` >0 and
    <=10 seconds; unique video ids within an event.
  - `photos`: exactly 6; each `{image, caption}`; non-empty image/caption.
  - Unique section ids and globally unique event ids; non-empty event copy;
    at least one section; gallery labels include `prevEventLabel`/
    `nextEventLabel` with defaults so older documents still parse.
- **DB migrations.** Migrated Atlas `siteContent/events-page` before tightening
  the schema: preserved existing names/dates/details/photos, appended seed photos
  to 6 and added 3 short reels per event. A second migration replaced every
  `/videos/landscape-video-1.mp4` reel (the old gate sign visibly reading
  "SAIF SPORTS CLUB") with `/videos/landscape-video-2.mp4`, the on-brand player
  clip, and set duration to 5.26s. Seven reels were updated across live events.
- **Default media for new events.** `data/mock/pages/events.js` exports
  `eventsDefaultVideos` + `eventsDefaultPhotos`; the server page passes them to
  the editor. A new event starts with 3 default reels and 6 default photos, so it
  is complete and save-ready; the owner can replace any slot.
- **Events editor - `/super-admin/site-config/events`.** New
  `components/super-admin/events-config-editor.tsx`:
  - Page copy: eyebrow, heading, subheading, empty-state line, hire banner
    (heading/body/CTA), gallery labels (close, photo/video previous/next,
    play/limit, seconds suffix, view, close, carousel previous/next event) and
    closer.
  - Sections: add/remove/reorder (min 1, max 8), heading CRUD.
  - Events: add/remove/reorder within a section (max 20), auto-open new events,
    name/date/details CRUD.
  - Videos: exactly 3 fixed slots; caption + source; per-slot upload; browser
    duration probing on upload and on pasted URL; >10s rejected with a toast;
    `Length not checked`, `Length unavailable` and `Check length` states; reorder
    up/down; player hard-caps playback at 10s.
  - Photos: exactly 6 visual cards; photo 01 is the Cover; caption + source URL;
    replace/upload, clear, reorder; multi-file **Upload images** (up to 6 files)
    fills empty slots first, then replaces from photo 01; captions derived from
    file names; empty-slot warning blocks save until all six are filled.
  - Compression: **Compress images** switch (On/Off, default On). The editor
    sends `compress=1|0`; `/api/super-admin/uploads` honors `0` for
    `event-photo` and keeps the original bytes. Other site uploads keep their
    automatic optimisation.
  - Live preview: hero/hire copy, first event card, reel mosaic, carousel labels
    and closer.
  - Sticky Save/Reset/Dirty bar, toast feedback, required-field validation and
    media validation before PATCH.
  - Save route: `GET|PATCH /api/super-admin/site-config/events`; Super-Admin +
    CSRF + 30/hour + audit + `revalidatePath('/events')`; Atlas page write or
    mock `Object.assign`.
  - Labels `Previous event` / `Next event` are editable in the gallery-label
    section (defaults from schema).
- **Uploads.** `POST /api/super-admin/uploads` now accepts `event-photo` and
  `event-video`. Images go to `/saif-sports/events/photos`; videos to
  `/saif-sports/events/videos`. Event videos remain live-only (ImageKit); mock
  event photos return a compact data URL like other site images. ImageKit accepts
  the broad MIME + extension set already added to `lib/media.js` (JPG/PNG/WebP/
  AVIF/GIF/SVG/HEIC/TIFF/BMP + MP4/WebM/MOV/AVI/MKV/M4V/OGV/3GP/MPEG).
- **Tests.** New `tests/unit/events-config.test.js` covers the exact 6-photo and
  3-video rules, duration >0/<=10, unique ids, blank copy and carousel-label
  defaults. Playwright covered the full editor: save/restore, 6->7->6 photo
  boundary, 7-photo API 422, bulk upload, compression on/off request flags,
  new-event defaults, video duration probing (>10s rejection + 5.26s accept),
  and playback cap (an 88.53s source paused at exactly 10s). Test data restored.

#### Public `/events`

- **Page shell.** Hero still carries the eyebrow/heading/subheading and now shows
  live totals (events/videos/photos). The hire banner is a full-width gradient
  card with the Enquire CTA. Sections always render; empty sections show the
  honest empty line.
- **Wide event features.** `components/events/events-sections.tsx` replaces the
  old half-width cards with full-width event panels: large cover, date and media
  chips, title, details, a cinematic video mosaic, and a Photos CTA. The first
  photo remains the cover by contract.
- **Carousel for multi-event sections.** Arrows, `1 / 2` counter, clickable dots
  and touch swipe. Off-screen slides are `aria-hidden` + `inert`; single-event
  sections render the panel directly. The carousel only renders cover images for
  the active slide and its immediate neighbours (`loadCover`); other slides stay
  as gradient placeholders. No autoplay.
- **Professional video mosaic.** The old blank gradient tiles are gone. Each
  event shows one large lead reel plus two supporting reels built from different
  crops/tints of the already-loaded cover, with index (`01`/`02`/`03`), duration,
  play control and caption. It adds **zero extra network requests**. The lead
  tile carries the caption; small tiles get blue/red gradient treatments.
- **Videos/Photos viewer.** Tabs with counts; only the active video or active
  photo is mounted. Videos autoplay only after a reel is opened, are keyed per
  source, and are hard-capped at 10 seconds (`onTimeUpdate`/`onPlay` pause and
  seek to 10). Photos use a progressive thumbnail rail: only the current photo
  and immediate neighbours load images; the rest are numbered placeholders until
  navigated to. Arrows, keyboard left/right, Escape, backdrop close, scroll lock
  and focus management remain. The "10 seconds max" badge only shows on the
  Videos tab.
- **Asset-loading result.** First paint has **0 `<video>` tags** and only lazy
  cover images; the reel mosaic reuses covers; opening Photos added one new image
  beyond the cover; opening Videos loaded exactly one video. Verified with
  `performance.getEntriesByType('resource')` in a fresh browser.
- **Hydration fix.** A dev-server stale SSR snapshot (old section-count badge)
  hydrated against the new carousel client bundle and raised the React hydration
  error. Restarted the dev server so server and client rebuilt from the same code;
  a fresh-context check reports zero hydration/console/page errors. If an already
  open tab still has the old bundle, hard-refresh once.

#### Cross-cutting fixes recorded in this pass

- **Silent 401/refresh race.** `components/lib/authed-fetch.ts` retries a request
  once after an expired access token is refreshed; `refreshBoost` rejects expired
  stored refresh tokens instead of extending a dead session. This stopped the
  login/dashboard 401 ping-pong.
- **Identity/tab chrome.** Staff and player dashboard chrome now refresh
  identity/tabs immediately after login (cache/event path), rather than waiting
  for a reload.
- **Money calendar + report.** `components/super-admin/money-calendar.tsx` now
  uses a professional decade year-grid with a 1900-2100 range;
  `components/super-admin/money-browser.tsx` keeps the report Day/Month/Year
  fields in sync with the calendar-picked date.
- **ImageKit organization.** One tidy folder tree: `/saif-sports/branding`,
  `/home/hero/posters`, `/home/hero/videos`, `/home/experience`,
  `/home/first-visit`, `/about/hero`, `/about/owner`, `/about/videos`,
  `/sports/covers`, `/events/photos`, `/events/videos`, `/site`. New uploads
  land in the surface they belong to.
- **Integration modes.** Payments and Notifications keep independent Mock/Live
  switches. Media (ImageKit) and Email (Web3Forms) are live-only; the API rejects
  a Mock mode for those two. Settings now shows provider details in the test
  results: Payments OK, Media OK, WhatsApp HTTP 400 `"API access blocked."`,
  Email missing the Web3Forms access key.
- **Footer/logo polish.** Circular footer logo clipping fixed; logo display
  reduced to 144px mobile / 160px desktop; brand-logo CDN duplicate fix described
  above.

#### Verification and current state

- `npx tsc --noEmit` clean; full `npx eslint .` clean; **175/175 unit tests
  across 29 files**.
- New/updated unit coverage: `tests/unit/home-config.test.js`,
  `about-config.test.js`, `enquiry-config.test.js`, `events-config.test.js` and
  `integrations.test.js`.
- New editors tested with Playwright against the live dev server; every test
  mutated data then restored it. No `E2E` content remains.
- The last full `next build` was green **before** this pass; production build was
  not rerun after these changes.
- Atlas `siteContent/events-page` currently holds **4 events**: Floodlit League
  Nights, the owner-created **"LOL Events 2"**, Monsoon Turf Cup and Floodlit
  Friendly Cup. Each has 6 photos and 3 videos; all reels use
  `/videos/landscape-video-2.mp4`; no old gate-sign clip remains in mock/Atlas
  data. The unused `public/videos/landscape-video-1.mp4` file still sits on disk
  and can be deleted on owner order. The mock Home hero fallback also moved from
  video-1 to video-2; the live Atlas home hero already uses custom ImageKit
  uploads. The owner's event was left untouched.
- Home/About/Enquiry/Footer test edits were restored. The only data additions
  from this pass are the migrated Events documents and the owner's event.
- Latest commit is **`1bbe8ba`**; the full working tree is uncommitted/untracked
  and **not pushed**. Dev server is running at `http://localhost:3000`
  (after the hydration restart; Next may respawn the listener, so the PID is not
  a stable identity).

#### Decisions locked in this pass

- Exactly **3 videos** and exactly **6 photos** per event; 10-second video cap;
  `photos[0]` is the cover (no separate cover field).
- New events start with 3 default reels + 6 default photos; all slots are
  replaceable. The sample reels repeat because no real event footage exists yet.
- Event image compression is an On/Off editor switch (default On) and is honored
  by the upload API. Event videos are uploaded as-is with the 10-second rule;
  no video compression/transcoding without `ffprobe`/`ffmpeg`.
- Media (ImageKit) and Email (Web3Forms) are live-only; Payments and
  Notifications keep independent Mock/Live switches.
- Public Events loads only the current/neighbour assets: lazy covers, one active
  video, one active photo, progressive thumbnails; the reel mosaic reuses the
  event cover.
- The old gate-sign clip is retired from mock/Atlas event and mock Home data; the
  owner-created "LOL Events 2" event is preserved.

#### Still open / next actions

1. Commit the working tree when the owner asks; do not push without an explicit
   order.
2. Run the full production `next build` before deploy (last green build predates
   this pass) and re-run the Playwright/a11y/mobile checks on the built app.
3. Event **video** compression/transcoding is not implemented. Images have the
   On/Off compression switch; videos keep the 10-second cap and upload as-is
   because the environment has no `ffprobe`/`ffmpeg`. Adding video compression
   would require a deliberate dependency/tooling decision.
4. Replace the repeated default sample reels and sample photos with real event
   media; the current clips repeat because only the player clip remains in use
   (the old gate-sign clip is retired). Delete the unused
   `public/videos/landscape-video-1.mp4` on owner approval if the raw file should
   disappear too.
5. Keep the owner-created **"LOL Events 2"** event unless the owner says
   otherwise; it is live owner content, not test data.
6. Older roadmap items still open: holes #10/#11, five 22 Nov `refund-done`
   bookings with no refund row (Rs 3,320 collected), two stale order-row
   `paidPaise` values, `npm run migrate` for the `bookings.orderId` index + 24h
   `manualIdem` TTL, bulk payment option B, Razorpay test-key exit E2E/live keys,
   WhatsApp/Web3Forms live keys, Phase 6 weekly calendar, and the
   Phase 1 robots/sitemap/JSON-LD + Lighthouse/axe exits.
7. If an open browser tab still shows the old hydration error after this pass,
   hard-refresh once; the dev-server restart fixed the stale SSR/client bundle
   mismatch and fresh loads are clean.

---

### 2026-12-05 - Super-Admin Enquiries inbox + browser-side Web3Forms

- **Inbox shipped at `/super-admin/enquiries`.** New Super-Admin-only page with an
  Enquiries nav tab (Mail icon), hero stats (total / new / last received), live
  search over name/email/phone/question, All/New/Read/Archived filters with
  counts, 8-per-page pagination and polished enquiry cards. Cards show sender,
  status, received time, contact links (mailto/tel) and Open / Mark read /
  Mark unread / Archive / Restore actions.
- **Detail sheet.** Full question, visible Email them / Call them actions,
  received time and status, mark read/unread and archive/restore. Escape,
  backdrop close, scroll lock and close-button focus are wired.
- **Status model.** `new | read | archived` added to `enquirySchema` with a
  default of `new` so older Atlas documents still parse. Public submissions save
  `status: 'new'`; the mock row carries it too. New `enquiryStatusInputSchema`
  guards the PATCH body.
- **API.** New `GET|PATCH /api/super-admin/enquiries` (Super-Admin session, CSRF,
  30/hour, audit, no delete). PATCH updates by `_id` or `id`, 404s unknown rows
  and revalidates the inbox. GET returns the full list newest-first.
- **Missing-email warning.** The inbox reads the live integration config and
  shows an amber warning + direct Settings link when the Web3Forms key is absent;
  live enquiries still land in the inbox either way.
- **Web3Forms: server-side was blocked, browser-side now used.** The saved key
  was valid but the server-side test returned a Cloudflare `403 Just a moment...`
  page (Web3Forms server sends require a paid plan + IP whitelisting). The public
  form now saves to our API first, then posts the notification from the visitor's
  browser (`mode: 'no-cors'`, `FormData`) so dynamic/server IPs are not involved.
  The payload includes `access_key`, `subject`, `from_name`, `name`, `email`,
  `replyto`, `phone`, `message` and `botcheck`; the sender's **name** is now an
  explicit field in the received email. The old server-side `notifyEnquiry` call
  was removed from `POST /api/enquiries`; storage remains the source of truth.
- **Settings email updates.** The Email test now runs in the browser against the
  saved key (same path as the public form) instead of the blocked server call.
  A new hint explains that the Web3Forms access key is a public form key and that
  localhost + the live domain must be allowed on the key. Saving the Email
  section revalidates `/enquiry` so the new key reaches the public form.
- **Tests and proof.** New `tests/unit/enquiry-inbox.test.js` covers old-row
  defaults and the three status actions. **178/178 tests across 30 files**,
  `tsc` clean, full ESLint clean. Playwright drove the real public form ->
  database -> inbox -> search -> detail -> mark read -> archive -> restore
  flow, captured the browser-side Web3Forms request (including the `name` field),
  and cleaned only its own test row. A live public enquiry was already in the
  inbox and was left untouched. No console or hydration errors.

---

### 2026-12-05 - Razorpay Checkout + signed verification

- **Player checkout shipped.** The booking sheet auto-opens Razorpay Checkout
  after the reserve step; the Pending card and receipt Pay buttons open it on
  tap. Both send `order_id`, amount, currency and the player's name/phone
  prefill. The browser only receives the public `rzp_…` Key ID.
- **Independent verification route.** New `POST /api/payments/verify` checks the
  player session, CSRF token, order ownership and the Razorpay
  `order_id|payment_id` HMAC with the server-side Key Secret. A valid handoff
  runs the same `applyCapture()` as the webhook, so a client/server race or a
  duplicate webhook can never double-book or double-charge. If the webhook
  already applied the capture, the route returns a no-op success.
- **Retry-safe failures.** A `payment.failed` webhook is logged but no longer
  cancels the Checkout order; the player can retry another method inside the
  same Razorpay order. The order's holds still expire normally. Mock-capture
  keeps the old terminal failure path and stays Mock+dev-only.
- **Copy/UX.** Payment mode is locked once an order exists. Dismissing Checkout
  keeps the order and shows a Pay retry; a network drop after a successful
  payment retries verification only, never a second Checkout. A captured
  payment whose slot was lost is marked for manual refund and hides the pay
  button.
- **Proof.** Test-key E2E against Atlas passed: Razorpay order creation, full
  payment, duplicate verify, duplicate webhook, advance + balance payment,
  browser Checkout open/dismiss, and the Mock booking + Pending flows. The same
  full/duplicate/webhook flow then passed against the deployed Vercel app. All
  temporary users/orders/bookings/payments were deleted. Payments is now **Live
  with the saved test keys** (`rzp_test_…`) so the owner can test Checkout on the
  real domain; no real money moves until live keys replace them. **217/217 unit
  tests across 39 files**, `tsc`, ESLint and both build modes (**76 routes**) are
  green.

---

### 2026-12-05 - Immersive integration tests + build modes

- **Tested values, not just saved values.** The settings Test button now sends
  the current form values, including typed secrets, to a test-only config
  overlay. Nothing is persisted and no secret is returned. This lets the owner
  prove a new key before saving it.
- **Per-check report.** The UI renders environment, mode and every credential
  check with ok/warn/fail states and provider detail. Payments reports the
  public Key ID (masked), secret presence/use, Razorpay authentication,
  test/live key mode, the real Razorpay webhook config (exact URL, active,
  events, secret existence) and the latest real delivery signature. WhatsApp
  reports token, phone number, WABA, OTP template and confirmation template.
  Media reports private-key auth, endpoint reachability and the public key.
  Email reports the browser-side send.
- **No more self-signed false pass.** The webhook route stores the latest real
  Razorpay delivery (`webhookSamples`, keyed test/live; settings probes are
  marked and skipped). The tester recomputes its HMAC with the tested secret.
  No real delivery is a failure with the exact next action, not a green check.
  The Razorpay webhook destination is read from `GET /v1/webhooks`, so a
  dashboard URL mismatch is caught before a single real event is lost.
- **Failed tests are completed reports.** The API returns HTTP 200 with
  `ok:false` in the body, so a rejected credential does not look like a broken
  request or spam browser console errors.
- **Build modes without `.env` edits.** `npm run dev:mock|dev:prod`,
  `build:mock|build:prod` and `start:mock|start:prod` set `DATA_PROVIDER` for
  that process only; `.env` is the fallback. `build:mock` and `build:prod` both
  pass with 73 routes.
- **Verified in the browser.** An unsaved invalid Key ID produced a clear
  Razorpay auth failure without changing the saved key. The real read caught
  the owner's Razorpay webhook pointing at `https://saif-sports.vercel.app`
  instead of `/api/payments/webhook`, plus the missing real-delivery proof.
  Media passed all 6 checks; WhatsApp accurately reported the current
  `API access blocked` token. **217/217 tests across 39 files**, `tsc` and
  ESLint are green.

---

### 2026-12-05 - Payment completion hardening

- **Explicit payment type.** `payMode` starts `null`; the Pay now button is
  disabled until Advance or Full is selected, and Checkout cannot open before
  that choice. The totals panel appears only after selection.
- **Pull fallback.** New `POST /api/payments/reconcile` asks Razorpay for the
  order's payments and applies a captured one through `applyCapture()`. The
  booking sheet polls it every few seconds while the hold is alive; Pending
  balances poll for five minutes. This rescued a real test-card payment where
  Checkout's success handler was late and the webhook URL was wrong.
- **Callback landing.** New signed `POST /api/payments/callback` receives
  Razorpay's callback, applies the capture, and redirects to
  `/orders/<orderId>` instead of letting Checkout reload the booking screen.
- **Real test-mode proof.** Mastercard `5555 5100 0008 1006`, any future
  expiry, CVV `123`, OTP `1234`: payment succeeded, booking flipped to paid
  (`₹1,000`), and the receipt page loaded. Test-mode QR is deliberately not
  scannable by real UPI apps; use Cards, Netbanking or the test UPI ID
  `success@razorpay`.
- **Tests.** Added `reconcile-route` and `payment-callback` coverage; **217/217
  tests across 39 files**, `tsc`, ESLint and `build:prod` (**76 routes**) pass.

---

### 2026-12-05 - Cancel payment + IST venue clock

- **Cancel is explicit.** A **Cancel payment** button sits under the order id
  while the order is unpaid. The sheet X/backdrop also cancels. The button is
  enabled after Checkout closes (with a fallback that detects an iframe that
  disappeared without `ondismiss`).
- **Safe release.** `POST /api/payments/cancel` verifies player ownership,
  asks Razorpay for the order's payments, and refuses to cancel if anything is
  captured or authorised. Otherwise it runs the failed-capture path: intent +
  holds are deleted and the slot returns to free immediately. Verified:
  `holds 1 → 0`, availability `free`, and the UI button worked on a resumed
  hold.
- **Venue clock.** New `lib/venue-time.js` uses `Asia/Kolkata` explicitly for
  today, minutes, date add and elapsed checks. Quote, availability, player
  dashboard, Pending and booking UI all use it. Vercel UTC can no longer make
  9 AM/8 AM slots look bookable at 10 AM IST.
- **Boundary UX.** A same-day slot is elapsed at its start minute. The board
  refreshes every 60 seconds while the pay sheet is closed; if a selected slot
  expires before submit, the sheet shows `payElapsedLabel`, clears the pick and
  refreshes instead of failing. At 09:59 the 10:00 slot is free; at 10:00 it is
  past.
- **Proof.** Browser availability check returned **zero past slots still
  free**; cancel route and button both released a real Atlas hold. **217/217
  tests across 39 files**, `tsc`, ESLint and `build:prod` (**76 routes**) pass.

---

### 2026-12-05 - Checkout abort race + test-mode QR

- **Cancel race fixed.** If the sheet is closed/cancelled while
  `checkout.js` is still loading, the pending `open()` is aborted. The
  Razorpay instance is also stored so an already-open modal can be closed.
  Reproduced by blocking the script: order → X cancel → release script.
  Before: visible gateway reopened. After: intent/holds 0 and no visible
  gateway (only Razorpay's hidden 0×0 preload iframe).
- **Test-mode QR hidden.** Razorpay's test QR encodes a sandbox VPA that real
  UPI apps reject as invalid. Checkout now hides the UPI QR flow when the key
  starts `rzp_test_`; Cards/Netbanking/Wallet remain. Live keys are unchanged
  and keep the real UPI QR. Verified in-browser: test Checkout shows Cards,
  no `UPI QR`/`Scan the QR`.
- **Tests.** **217/217 tests across 39 files**, `tsc`, ESLint and
  `build:prod` (**76 routes**) pass. The live QR limitation is Razorpay test
  mode, not app code; a real QR needs live keys and UPI/QR enabled.

---

### 2026-12-05 - WhatsApp confirmation hardening

- **Recipient contract.** `notifyBookingConfirmed` now resolves player + admin
  independently. Missing admin no longer suppresses the player message; missing
  player never suppresses admin. Numbers are normalized to E.164 with the plus
  sign (Meta's documented recommendation).
- **Accurate template send.** Graph API `v27.0`; template language from
  Settings (default `en_US`); booking params formatted as sport name, readable
  date, 12-hour time, INR amount/paid and order id; the six positional body
  parameters match the documented utility-template shape. OTP keeps the
  authentication-template body + copy-code button payload.
- **Retries + diagnostics.** Each recipient gets up to three attempts, with
  retries only for network/429/5xx. Meta error code/subcode/message is stored
  in the failure log and audit. Successful recipients are never re-sent because
  of a failure on the other recipient.
- **Template checks.** Settings tester now reads the WABA template list with
  language and components, verifies APPROVED status, and checks body parameter
  counts (OTP 1, confirmation 6). The UI has a Template language field.
- **Current blocker, not code:** the saved Meta token still returns
  `API access blocked`. Notifications stays Mock until a working system-user
  token, phone number ID and WABA id are saved. Test-mode QR now has an explicit
  note that it is hidden because it cannot be scanned; live keys keep the real
  QR. **217/217 tests**, 39 files, `tsc`, ESLint and **76-route** build pass.

---

### 2026-12-05 - Checkout cancel and one-sale grouping

- **Dismissing Razorpay now cancels the order.** Closing Checkout fires
  `ondismiss`; the sheet calls `/api/payments/cancel` instead of leaving the
  hold alive. The server double-checks Razorpay first: captured → captured,
  authorised → processing, unpaid → release. A hold that expires also marks
  the intent abandoned.
- **Late captures cannot book a cancelled slot.** `abandonBookingOrder` keeps
  the intent with `abandonedAt` and releases its holds. `applyCapture` refuses
  an abandoned intent (`cancelled`) and flags a captured payment with no
  intent/payment row as `orphan`; both audit `payment.needs-refund`.
- **Why two slots looked like two orders.** The staff list grouped each slot
  by its latest payment's order id. A balance/top-up payment has its own
  gateway order id, so it split the sale. Grouping now uses the booking's own
  `orderId` (the sale), falling back to the payment only for legacy rows.
- **Why the money looked short.** A unique index on `razorpayPaymentId` allowed
  only the first slot's payment row; the second insert was silently ignored.
  The index is now unique on `(razorpayPaymentId, bookingId)`. The affected
  live sales were repaired: each slot now has its captured payment row, the
  methods say `card`/`upi` instead of `mock`, and the staff card shows one sale
  with both slots and the full paid amount.
- **Verified:** fake-Checkout browser run selected two slots, created one
  order, dismissed Checkout, and produced `{cancelled:true, abandoned:true}`,
  0 holds, 0 bookings, 0 payments. The staff list now returns one card per sale.
  **226/226 tests across 40 files**, `tsc`, ESLint and `build:prod`
  (**76 routes**) pass.

---

### 2026-12-06 - Admin door + Admin profile

- **Admin login.** `/admin/login` keeps the existing `SuperAdminLoginForm` (no fork) in the
  original clean single-column layout. The marketing panel, cross-door copy and back-link
  added in the first pass were removed on owner request; the Super-Admin login page and
  content document are untouched.
- **Phone field.** The Admin door now shows a fixed `+91` prefix and normalizes pasted
  `+91…` / `0…` input to ten local digits before the server's existing `normalizePhone`.
  The live test caught and fixed a `maxLength` paste truncation bug before shipping.
- **Admin profile.** New `/admin/profile`: Admin-only gate, read-only own details (name,
  phone, role, joined, last login, account id), access note and the password-reset policy
  ("ask a Super-Admin"). No player-style avatar/tagline/profile-editing surface — the brief
  says Admin profile is "nothing fancy".
- **Chrome/tabs.** `staffTabs` gains Admin-only `Console` (`/admin`) and `Profile`
  (`/admin/profile`) entries; `TabList` now filters `adminOnly` and no longer lights the
  Console root on every `/admin/*` page. Admin tabs are invisible to Super-Admins.
- **Logout door.** The shared staff logout now routes by role: Admin → `/admin/login`,
  Super-Admin → `/super-admin/login`; the pathname is only a first-paint fallback. Previously
  every staff logout landed on the Super-Admin door.
- **Back-to-home control.** Player `/login`, Admin `/admin/login` and Super-Admin
  `/super-admin/login` now share `LoginHomeButton`, a 44px pill linking to `/`. Its label
  comes from each page document (`backHomeLabel`, defaulted for older Atlas rows). Verified
  on the production build: all three render once, `href="/"`, and the click lands on `/`.
- **Content/schema sync.** `ui.staff.adminProfile` is merged from mock into stale Atlas UI
  docs; the Admin door keeps using the shared staff-login schema, with no extra content keys.
- **Verified:** production build login as a temp Admin landed on `/admin`; `/admin/profile`
  rendered the correct name, phone and both Admin tabs; Admin logout landed on `/admin/login`;
  Super-Admin logout landed on `/super-admin/login`; a Super-Admin session showed neither
  Admin tab. Temp Admin and audit rows were removed. **232/232 tests across 42 files**,
  `tsc`, ESLint and `build:prod` (**76 routes**) pass.

---

### 2026-12-07 - Admin dashboard (BRIEF §7.1)

The Admin role finally has its own console. Everything below was checked line by
line against `resources/project-features.pdf` §7.1 and §6 and against this
roadmap's locked decisions.

| Brief line (PDF §7.1) | Where it lives now |
|---|---|
| 1. Ongoing Orders / Pending Payments (entry page) | `/admin/bookings` (**Bookings**, `/admin` redirects there) — the Super-Admin bookings console UI (month calendar with live dots, day navigation, counter search, paging, order rows with avatar/status/slots/totals/extra charges, inline cancel) scoped to the **Active** and **Pending** tabs; each row opens the shared order room |
| "Override orders to add only extra charges" | The order room (`/admin/orders/{id}/form`) carries the extra-charge form, editable in pending **and** completed orders, recording what / how much / who / how paid |
| 2. Weekly Calendar — bookings + pending orders per day | `/admin/calendar` — a week strip of seven day cards (orders, collected, due, pending badge) with the selected day’s orders in wide console-style cards, **plus an “All pending” view**: every order that still owes money on any date, oldest first, without moving a date |
| "today up to 7 days ahead" | Rolling **today + 6 days** on the venue clock (ROADMAP's locked window) |
| "create a slot booking manually" | The walk-in sheet on every day column and on the bookings console header: date → sport → free slots → name + 10-digit phone → cash/GPay → **extra charges** (what for, how much, collected now or to pay in the app) → `POST /api/super-admin/bookings/manual` |
| "record manual payments" | Order room + per-slot booking room (`RecordPaymentForm`) |
| "cancel a paid booking where the player did not show up (no refund)" | Order room + booking room (`CancelOrderButton` / `CancelBookingButton`) — the pending balance leaves the player's Pending Payments |
| "reschedule a booking into a free slot" | **Dropped by owner ruling (2026-12-08).** The brief asks for it; neither ROADMAP nor STACK lists it, and STACK §15 pins the staff scope to extra charges, walk-in bookings, manual payments and no-show cancels. The owner chose to leave it out — no work planned. |
| "Must stay in sync with the players' calendar and slots" | The walk-in sheet reads `/api/availability` — the same never-cached source the player's board reads |
| 3. Profile — own details, "nothing fancy" | `/admin/profile` — name, phone, role, joined, last login, account id. Read-only: the Admin never edits their own username, phone or password from the console; a Super-Admin does that on the Admins screen. |
| Walk-in booking: name + phone, no account, visible to the player | `POST /api/super-admin/bookings/manual` — no account is created; a registered player's account name wins, a walk-in keeps the typed name |
| Admin scope: no per-sport / per-Admin restriction | No scope filter anywhere on the Admin-visible APIs |

- **Super-Admin parity where the brief allows it.** The bookings console, the order
  room, the order form and the booking room became shared server components
  (`components/super-admin/bookings-console.tsx`, `order-room.tsx`,
  `order-form.tsx`, `booking-room.tsx`) with a `basePath` and a tab scope, so
  the Admin gets the identical screens — the bookings console with its month
  calendar, live dots, search, paging and order rows, plus the money tools
  (extra charges, manual payment, no-show cancel, refund-done) — on `/admin`
  while the Super-Admin keeps `/super-admin` and the forever history tabs.
  The Admin sidebar has
  exactly the three BRIEF §7.1 pages — Console, Calendar, Profile. The bookings
  history console (`/super-admin/bookings`, with the month calendar, status
  tabs, search and paging) and the players directory (`/super-admin/players`)
  stay Super-Admin pages, because BRIEF §7.1 gives the Admin three pages and
  BRIEF §7.2 gives the forever history and the users list to the Super-Admin.
  Both Admin routes were built and then removed on owner order.
- **Sport config is not an Admin page.** BRIEF §8 makes sports, courts, timings
  and prices Super-Admin configuration, and the Admin APIs were already
  Super-Admin-only — the Admin Sports tab would have shown dead buttons. It is
  gone from the Admin tabs.
- **Range read for the week.** `listOrdersForStaff({ from, to })` and
  `getBookingsPage({ from, to })` read the whole week in one indexed range
  query instead of seven day scans.
- **Admin accounts stay with the Super-Admin.** The profile page is read-only:
  no username, phone or password editing for the signed-in Admin, and no
  self-service password API. `POST /api/admin/profile/password` was built and
  then removed on owner order — `/super-admin/admins` stays the single place
  where an Admin's credentials change.
- **Verified on the production build with a temp Admin:** the Bookings console
  renders pixel-identical to the Super-Admin one (month calendar, live dots,
  search, paging, order rows) with only the Active and Pending tabs; the
  weekly board shows seven day columns; the
  walk-in sheet listed free slots and created a cash booking ("Booking
  created."); the Admin tabs were Console/Calendar/Profile with no Sports,
  Bookings or Players tab; the Super-Admin
  console, money calendar and players pages still render. Every temp Admin,
  walk-in booking, order, payment, idempotency row and audit entry was removed
  afterwards. **240/240 tests across 44 files**, `tsc`, ESLint and `build:prod`
  (**77 routes**) pass.

- **Admin weekly calendar rebuilt (2026-12-07).** The first pass was a
  seven-column board and it read badly: the stat tiles collided
  (“BOOKINGCOLLECTEDDUE”), the empty state printed twice, the h1 was the body
  sentence, and the order rows were too thin (no avatar, status, slots, extras
  or “Open order”). It is now the console’s visual language: a gradient hero
  with the week’s range and totals (orders, slots, collected, due), a **week
  strip** of seven day cards with the numbers stacked (orders, collected, due,
  a pending badge), and the **selected day** listed below in the same wide
  order cards as the bookings console — avatar, status pill, slot chips, open
  extra charges, paid / due and an “Open order” button into the shared order
  room. Every day carries **New booking** (the walk-in sheet, which reads the
  same `/api/availability` the players see) and **Open day** (that date in the
  bookings console). A phone scrolls the week strip sideways; md+ grids it.
  The shared staff chrome also stopped naming a role it had not read yet —
  an Admin no longer sees “Super Admin” flash before `/api/me` answers.
  The one brief line the owner chose to drop: rescheduling a booking into a
  free slot (ruling 2026-12-08). The remaining launch work lives in `TODO.md`.

- **The player's “Paid” chip was mislabelled.** It counts **paid + upcoming**
  orders (its section title already said “Paid upcoming”), so a player whose
  bookings are all in the past saw “Paid 0” while their paid bookings sat in
  History — it read like missing money. The chip now reads **“Upcoming”**
  (empty state “No upcoming paid bookings.”), so the count matches the label.
  Verified live with a temp player holding one fully-paid upcoming booking:
  the chip shows the booking, and past paid bookings stay in History where they
  belong.

- **Open extra charges now keep an order PENDING (money truth).** The order
  status was derived from the bookings only, so an order whose slots were
  fully paid but that carried an open extra charge (the ₹500 “He Broke Bat”
  charge on `order_U8GorE51DUxzhB`) still read **Paid** while ₹500 was owed.
  `orderStatus(bookings, hasOpenCharges)` now takes the open charges into
  account, and the staff list, the order room, the order form and the
  player's receipt all pass them in: the order reads **Pending** with the
  ₹500 due until the charge is settled or the slot closes. The collected bar
  counts the open charge in its denominator, so a half-settled order can no
  longer read “100%”. The “Final due” figure was already correct (slot-level
  charges ride in `chargesPaise`, order-level charges are added by the
  caller) and is untouched. Regression-tested with a paid slot plus an open
  ₹500 charge: status Pending, due ₹500, and Paid again once the charge is
  settled.

- **The Admin can see every pending payment without moving a date, and can
  book at the counter with extras (2026-12-07).** Two owner asks.
  - **“All pending” on the weekly calendar.** The board had one view — the
    seven days around today — so a booking from last week that was never
    paid was only reachable by walking the month calendar in the bookings
    console. The calendar now carries **two views** in one hero:
    **This week** and **All pending (n)**. The pending view reads the whole
    history (`listOrdersForStaff({})`), keeps every order whose status is
    `pending` — money first, so an order with an open extra charge counts
    too — and lists them **oldest first** in the same wide order cards, each
    naming its own day (“Cricket / Football · Mon · 23 Nov”), its slots, its
    open extras, what was paid, what is still due and an **Open order**
    button into the shared order room. The dates never move: the pending
    view has no date picker at all. The hero totals switch with the view
    (pending orders · slots · collected · due).
  - **The Admin books at the counter, with the Super-Admin’s extras.** The
    bookings console (`/admin/bookings`) carries a **New booking** button in
    its header. It opens the same walk-in sheet the calendar uses, now with
    the counter’s **extra charges**: what for, how much in ₹, and how it is
    settled — **to pay in app**, **cash** or **GPay**. The rules are the
    counter’s rules, not new ones: a walk-in has no app account, so its
    extras are collected with the slot hand and must use the sale’s own
    method; a registered player (the staff-only phone lookup decides) may
    leave a charge for the app. The sheet posts to
    `POST /api/super-admin/bookings/manual` — admin + super-admin, one
    order, the extras as order-level charge lines, never folded into the
    slot figures.
  - **The sheet was extracted and can move its day.** `BookingSheet` lives in
    `components/admin/booking-sheet.tsx` and is shared by the calendar and
    the console. It opens on the day the console shows and carries a **date**
    field, so a full day is one tap away instead of a dead end. The
    availability is still warmed in the background, so the sheet opens with
    its slots in hand.
  - **The console reloads itself after a counter sale.** The browser island
    listens for `saif-bookings-changed`, so the new order is on screen at
    once instead of after a manual refresh.
  - **One read for every charge and refund.** `listOrdersForStaff` read
    charges and refunds once per booking — hundreds of queries for a week.
    It now reads them in one batch each (`getExtraChargesByBookings`,
    `getRefundsByBookings`), which is what makes the whole-history pending
    read cheap enough to sit on every calendar load.
  - **Verified on the production build with a temp Admin:** the calendar
    showed “This week | All pending (8)” over the live data (8 pending
    orders from 23–30 Nov, ₹9,570 due, oldest first, each card naming its
    day and its due), and a counter sale on the console booked a slot plus a
    ₹150 “Borrowed Bat” extra for a walk-in — `201`, `extrasTotal` ₹150,
    `pendingTotal` ₹0 (collected with the cash hand), the order carrying the
    extra as its own charge line. Every temp Admin, booking, payment,
    charge, order and audit row was removed afterwards. **244/244 tests
    across 45 files**, `tsc`, ESLint and `build:prod` pass.

- **“Active” is gone — the console says “Ongoing”, and a paid order is not a
  live one (2026-12-07).** Owner-reported: a counter sale for the next day
  showed **Paid**, **100%**, **Final due ₹0** — and still sat under a chip
  called **Active**. The chip was the problem, not the money: *active* had
  been the union of “paid + pending”, i.e. every booking that was never
  cancelled — a name that says nothing about money and a set that grew
  for ever. Now:
  - **Ongoing** is the time truth: the order still has a slot to play
    (today or later, on the venue clock). `listOrdersForStaff` carries the
    flag per order (`ongoing`), so a settled booking of last week is
    history, not “live”. The chip is named after the brief’s own word
    (BRIEF §7.1 “Ongoing Orders”).
  - **Paid** and **Pending** stay money-honest and unchanged: settled /
    owed. A paid order that is still to come is both Ongoing and Paid —
    the chips answer two different questions (is the play coming? is the
    money in?), and the row itself shows the day, the status pill and the
    100% bar.
  - The **Admin** console now carries **Ongoing · Paid · Pending**: the
    Paid chip is what keeps a *completed* order reachable for the extra
    charge BRIEF §7.1 asks for (“extra charges can be edited in pending
    orders and after the order is completed”) — and it is where a fully
    paid order lives.
  - Picking a **past day** while Ongoing is on now switches the list to
    Paid (the Super-Admin falls back to All) instead of showing an empty
    screen.
  - The old id `?status=active` still answers — it is the same list.
- **The manual booking sheet now says what every slot is.** The counter
  grid showed taken slots as a struck-through time with no reason. Each
  slot now carries its state — **Booked**, **Cancelled**, **Held**,
  **Closed**, **Past** — with a legend line above the courts. “Cancelled”
  is new and honest: `/api/availability` now reports a slot whose
  booking was cancelled (staff only, the player path is untouched) — the
  slot is free again, and the counter can see it was taken before.

- **The player doors are clean sign-in screens (2026-12-08).** The public
  navbar and the public footer came with `/login`, so the page that
  leads to the player dashboard was a marketing page with a sign-in form
  in the middle of it. Both chrome pieces now step aside there — the
  same client-side rule the staff doors (`/admin/login`,
  `/super-admin/login`) and the app screens already use, so a client
  navigation swaps them instantly. The page keeps its own **back to
  home** button, so the way back is one tap. The navbar also stops
  probing `/api/me` on that route: no CTA renders there, so the call was
  never needed. **`/register` follows the same rule** (owner ruling): no
  public bar or footer, the same **back to home** button at the top, and
  no `/api/me` probe. Its label lives in the register-page document
  (`backHomeLabel`) like the login doors', so the Super-Admin can edit
  it.
- **Pagination where the lists are long (2026-12-08).** The Admin's calendar
  had two unbounded lists — the orders of the selected day and the
  all-pending list — and both now page.
  - **One pager for the whole staff console.** `components/ui/pager.tsx`
    is a single control used by the bookings console and the calendar:
    it says where the staff are (“Showing 9–16 of 24”) and keeps the
    first, the last and the neighbouring page numbers, so no page is out
    of reach. The console’s own pager was its inline copy — it is the
    same component now.
  - **The calendar pages the day and the pending list** — 8 order cards
    for the selected day, **5 for the all-pending list** (owner ruling:
    five a page, so the pager shows as soon as the debts pass five). The
    page belongs to the day, so picking another day starts again at page
    one; the page change scrolls back to the list.
  - **One page maths for everyone.** `lib/pagination.js` decides the
    pages, the rows on a page and the range to show, and clamps a page
    request that points off the list (it can never show an empty page
    with rows behind it). It is pure and unit-tested.
  - **No new API calls.** The calendar’s lists are already loaded for
    the board, so paging is over the rows in hand — nothing is fetched
    again.
  - Verified on production with a busy day: the day list showed
    “Showing 1–8 of 9” then “Showing 9–9 of 9” on page two, the pending
    list “Showing 1–10 of 14”, and the console “Showing 1–5 of 9” with
    the page carried in the URL. Every seeded booking, order and payment
    was removed afterwards.

- **An app-wide route loader (2026-12-07).** Every page transition now
  answers with a calm, on-brand signal instead of a blank wait.
  - **A hairline progress bar** at the top of the screen: a light sweeps
    across the brand gradient (navy → red) while the route loads, then
    the bar fills and fades out.
  - **A branded veil** — a soft blur over the page with the venue mark
    turning inside a red-to-navy ring and the venue name under it —
    appears only when a route really takes a moment.
  - **It is quiet when it should be.** The bar waits 90ms and the veil
    260ms, so a prefetched, instant transition shows nothing at all; a
    slow one gets the full screen.
  - **It knows what a navigation is.** A click on an internal link starts
    it, and the route committing ends it (`usePathname()` /
    `useSearchParams()` — the way Next documents navigation events; the
    old `router.events` no longer exists in Next 16). Same-page links,
    hash jumps, external links, `mailto:`/`tel:`, downloads, new tabs and
    modified clicks are all ignored. The rules live in
    `lib/navigation-intent.js`, pure and unit-tested.
  - **It cannot get stuck and cannot break anything.** It never fetches
    (it only listens), it never blocks a click (the veil is
    `pointer-events-none`), a hard stop clears it if a navigation never
    lands, reduced motion is respected, and screen readers get a polite
    status line. It lives in the root layout inside its own Suspense
    boundary, so it cannot hold a page back.
  - **No route-level `loading.tsx` on purpose:** a root fallback would
    blank the page on every `router.refresh()` (after a payment, a
    charge, a cancel) — the loader only ever reacts to real navigations.

- **Owner assets travel light without being touched (2026-12-13).** *(Superseded by 2026-12-21: media is now self-hosted and the external media integration has been removed.)*
  The app was serving every upload at full library size: no responsive
  sources, no transforms, and the 4.3 MB About video downloaded on every
  About visit even while paused. This pass changes **delivery only** —
  no owner file was replaced, re-encoded, moved or deleted. The client's
  ImageKit migration stays a later handover step.
  - **One pure helper, one wrapper.** `lib/asset-url.js` builds ImageKit
    delivery URLs (`w-…,q-…,f-webp,c-at_max`), responsive `srcset` lists
    and video poster frames; `components/ui/asset-image.tsx` is the
    shared `<img>` for owner media. Local paths, data URLs, avatars, SVGs
    and GIFs pass straight through untouched. `f-webp` is deliberate:
    `f-auto` returned PNGs without an `Accept` header. `c-at_max` stops
    ImageKit enlarging the 432 px home photos into heavier files than the
    originals.
  - **About is the headline.** The video keeps its exact original bytes,
    but now uses `preload="none"` and a poster frame derived on the CDN
    (`/ik-thumbnail.jpg`, 56 KB) under the play button. About went from
    **4.86 MB to 0.31 MB per visit** — roughly a 94% cut.
  - **Every public surface is wired:** About hero carousel and owner
    portrait, home first-visit and experience photos, the hero poster,
    player sport cards, event covers/photos/reel tiles and video posters,
    and the navbar/footer logos. Console previews (sports manager, sport
    detail, sport form, home/about/events/navbar/footer config editors)
    use the same wrapper, so staff see the same delivery the public gets.
  - **Measured on production (fresh mobile load):** home **0.76 → 0.74
    MB** (its 648 KB hero video is the remaining weight; video transforms
    make files larger — a `w-640` request returned 11.5 MB — so videos are
    never transformed), About **4.86 → 0.31 MB**, events **0.63 MB** (its
    current images are local demo placeholders, not ImageKit; real
    uploads will transform automatically). Every transformed request
    returned 200; no broken images.
  - **Future sport covers are compressed too.** 1200 px WebP q82 through
    the existing sharp pipeline. Existing covers are only served
    transformed — not reprocessed.
  - **Handover still needed:** create the client's ImageKit account,
    upload the 14 Saif files (9.16 MB) under the same paths, rewrite the
    absolute URLs stored in `siteContent` and `sports`, and swap the
    endpoint and keys. The render helper makes the endpoint change
    cosmetic, but the stored absolute URLs still need the rewrite.

### 2026-12-21 — Self-hosted VPS cutover + ImageKit removed end-to-end

- **MongoDB moved to the Hostinger KVM2.** Self-hosted single-node replica
  set (`rs0`, auth, persistent volume, no public port) runs as a Coolify
  Compose service on the VPS. Data was restored from Atlas; Atlas is now a
  frozen cold backup with no re-restore needed.
- **All site media moved to the VPS uploads volume.** Originals live on the
  persistent `saif-uploads` volume at `/app/uploads`, served at `/media/*`
  with Range support (video seeking) and immutable caching. Raster images
  keep byte-identical originals plus deterministic WebP variants
  (`-400`, `-800`, `-1200`, quality 82, never enlarged); SVG, GIF and video
  keep the original only and videos are never transcoded.
- **Media migration completed:** 13 referenced files copied to
  `/media/saif-sports/...` (40 files total including 27 variants), stored
  URLs in `siteContent` and `sports` rewritten to local `/media/...` paths,
  backup JSON saved on the volume, and zero non-local media references
  remain.
- **ImageKit removed from the entire system.** Local-only `lib/media.js`
  and `lib/asset-url.js` (no provider switch or external transform/poster
  helpers), integrations form/API/schema/mocks/tests no longer offer a
  Media section or live-mode gate, `next.config.mjs` always sets
  `images: { unoptimized: true }`, `MEDIA_PROVIDER` is unused,
  `scripts/migrate-media.mjs` and its npm script are deleted, and docs are
  updated to the self-hosted architecture.
- **Upload + cleanup path verified:** Super-Admin uploads return local
  `/media/...` URLs; replacing media deletes the old file and variants once
  unreferenced; `lib/media-cleanup.js` + `npm run media:cleanup` sweep
  orphans without touching referenced files.
- **Verification:** `npm run lint`, `npm run typecheck`, 314 unit tests and
  `npm run build` all pass; a second review pass fixed shared-variant cleanup
  when a fixed-name logo changes extension. One-time DB cleanup of the stale
  `integrationSettings.media` / `modes.media` fields runs after the new
  image is redeployed. Razorpay webhook URL switch and custom domain point
  remain deferred (app currently uses the sslip.io URL).
