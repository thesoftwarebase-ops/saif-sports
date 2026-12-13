# Saif Sports — Launch To-Do

> Everything still to do before launch, in one place. `ROADMAP.md` stays the
> build log and decision record; `STACK.md` and `resources/project-features.pdf`
> stay the laws. Tick items here as they land, and record the completed work in
> ROADMAP. Last updated: 2026-12-13.

## 1. Owner decisions

- [x] **Reschedule a booking into a free slot — DROPPED.** Owner ruling
  2026-12-08: leave it, no work. The brief (§7.2) asked for it, but ROADMAP and
  STACK never listed it and the staff scope in STACK §15 does not include it.
  Nothing else in the brief is unbuilt.
- [ ] **PWA service worker — in scope or not?** The manifest ships today, but
  there is no service worker (no offline shell). Decide if launch needs one.
  If yes, see §3.

## 2. Blocked outside the code (owner / accounts)

### WhatsApp live sending

- **Status:** Meta answers `"API access blocked."` / **Account restricted**.
  The code branch in `lib/notify.js` is ready and proven on mocks.
- **Unblock:** Meta Business Support Home → **Request Review**. No code can
  bypass the restriction.
- **After approval:**
  - [ ] Swap the live WABA id, phone-number id and token.
  - [ ] Confirm the OTP and booking-confirmation templates are approved.
  - [ ] Send a real OTP and a real booking confirmation to **player and
        Admin**; verify retry, failure log and staff alert.

### Razorpay live payments + UPI QR

- **Status:** test keys. Test-mode QR is deliberately hidden because real UPI
  apps reject the sandbox VPA; cards/netbanking/wallet still work in test.
- **Unblock:** complete Razorpay KYC, swap live keys, enable UPI/QR on the
  account.
- **After the swap:**
  - [ ] One real ₹ payment end-to-end (UPI QR + card).
  - [ ] Verify webhook capture, receipt, pending balance and refund path.
  - [ ] Confirm the live QR renders at checkout.

### ImageKit handover (client account)

- **Status:** testing on the agency's shared account (`thesoftwarebase`).
  The Saif library is **14 files / 9.16 MB**; delivery now uses transforms
  and a derived video poster, and **no owner file was replaced or re-encoded**.
- [ ] Create the client's ImageKit account (client email) and swap the
      endpoint, public key and private key in Super-Admin → Settings.
- [ ] Upload the 14 existing Saif files under the same paths, then rewrite
      the absolute ImageKit URLs stored in `siteContent` and `sports`.
- [ ] Turn on usage alerts (bandwidth 15 GB, storage 2.5 GB) on the client
      account. The free plan is 20 GB / 3 GB; current Saif usage is tiny.
- [ ] After the switch, verify a real upload from every console surface:
      brand logo, sport cover, site image, event photo/video, hero video.
- [ ] Re-measure home/about/events page weights on the client endpoint.

## 3. Code still to do

### 3.1 SEO exit gate (Phase 1 debt)

- [ ] `app/robots.ts` — allow the public pages; disallow `/admin`,
      `/super-admin`, `/dashboard`, `/api`, `/login`, `/register`.
- [ ] `app/sitemap.ts` — public pages only, real `lastModified` values.
- [ ] JSON-LD on the home page — `SportsActivityLocation` / `LocalBusiness`
      with name, address, phone, hours, geo and social links. No invented
      ratings or reviews.
- [ ] Validate with Google's Rich Results test and a view-source check.

### 3.2 Performance + accessibility exit gate

- [ ] Lighthouse mobile > 90 (performance, accessibility, best practices,
      SEO) on: home, login, register, booking flow, dashboard, admin console.
- [ ] axe pass on every public and app page — zero serious/critical issues.
- [ ] Budgets: JS < 150 KB, CSS < 30 KB, LCP < 2.5 s, CLS < 0.1,
      INP < 200 ms, TTFB < 600 ms (throttled mobile).
- [ ] Record the measured numbers in ROADMAP.

### 3.3 Cleanup

- [ ] Remove the unused `components/ui/count-up.tsx` scaffolding (and any
      import left behind).

### 3.4 PWA — only if the owner says yes

- [ ] Service worker: `NetworkOnly` for `/api/*`; cache the shell, static
      pages, fonts and icons only. **Never** cache availability, holds, prices,
      balances or pending payments.
- [ ] Deferred update prompt; never interrupt a hold or a payment.
- [ ] Offline shell that stays inside the allowed scope.

### 3.5 Optional hardening

- [ ] Content-Security-Policy on Vercel. The other security headers ship as a
      fallback in `next.config.mjs`; CSP is the one still missing outside the
      Caddy/VPS setup.

## 4. Ops / launch runbook

- [ ] **Backup restore drill** — restore an Atlas snapshot into a scratch
      database, boot the app against it, and verify bookings, orders, payments
      and extra charges line up. Repeat monthly after launch.
- [ ] **Live-key verification** — one real payment, one real OTP, one booking
      confirmation to player + Admin, one refund path. See §2.
- [ ] **Test-data cleanup ruling** — Atlas still holds the owner's own test
      sales and the pre-launch demo/E2E accounts. Decide which rows stay, then
      wipe the rest (bookings, orders, payments, extraCharges, manualIdem,
      users/admins, refreshTokens, auditLogs as agreed).
- [ ] **Real-device smoke** — iOS Safari + Android Chrome: register, login,
      book, pay, pending payment, admin counter booking, cancel.
- [ ] **Uptime alerts** (RAM > 85%, disk > 80%, CPU > 90%) — deferred with the
      VPS move; confirm what Vercel already reports in the meantime.

## 5. Explicitly out of scope for now

- **Reschedule** — dropped by owner ruling (2026-12-08).
- **VPS migration** (Atlas + ImageKit → Hostinger) — separate plan, later.
- **Per-sport / per-Admin RBAC scope** — the brief forbids it.
- **Offers / discounts** — the brief forbids them.
