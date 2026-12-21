# Saif Sports — Tech Stack & Optimization Playbook

> Turf booking PWA for Saif Sports, Thanjavur.  
> Brief: `resources/project-features.pdf` · Palette: `resources/palette-font.pdf` · Logo: `public/logo.jpeg`

## 1. Core stack

| Layer         | Choice                                                                                                                              |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Framework     | **Next.js 16 (pinned exact version)** — App Router, RSC, Turbopack                                                                  |
| Database      | **Self-hosted MongoDB** on Hostinger VPS — single-node replica set for transactions (Atlas kept as frozen cold backup)    |
| Assets        | **Self-hosted** on Hostinger VPS — `sharp` at upload → original + WebP variants (400/800/1200) → uploads volume served at `/media/*` |
| Styling       | **Tailwind CSS v4** — utility-first, CSS-first `@theme`, PostCSS plugin                                                             |
| Auth          | Phone + password + **JWT** (access in memory, refresh in httpOnly cookie)                                                           |
| Payments      | Razorpay (webhook is source of truth)                                                                                               |
| Notifications | WhatsApp Cloud API (OTP + booking confirmation only)                                                                                |
| Deploy        | Docker (app) + self-hosted MongoDB on Hostinger VPS via Coolify; GitHub Actions builds/pushes GHCR, Coolify redeploys |
| Optional      | Cloudflare free tier in front (CDN, hides origin)                                                                                   |

### Infrastructure (current, self-hosted)

| Layer         | Current state                                                                                  |
| ------------- | ---------------------------------------------------------------------------------------------- |
| Database      | Self-hosted MongoDB on Hostinger VPS — single-node replica set `rs0`, auth, no public port    |
| Assets        | Self-hosted — `sharp` at upload → original + WebP variants (400/800/1200) → uploads volume     |
| App runtime   | Docker container (Node `standalone`) on Hostinger VPS via Coolify                              |
| Media URLs    | `/media/*` served by the app from the uploads volume, with Range support + immutable caching   |
| DB backups    | Nightly `mongodump --archive --gzip` + off-box copy                                            |
| Asset backups | Uploads volume included in the same backup job, copied off-box                                 |

**Migration path (completed for DB + media on 2026-12-21):**
1. All media access stays behind `lib/media.js` (`uploadMedia()` + `mediaUrl()`); swap the implementation, not the call sites.
2. All DB access stays behind the thin data layer; `MONGODB_URI` is the only connection thing that changed.
3. Media is local-only: `/media/*` paths in `siteContent`, `sports` and `settings`; `images.unoptimized = true` in `next.config.mjs`.
4. Remaining cutover items: switch the Razorpay webhook URL to the VPS app URL when live payments are enabled, and point the custom domain when purchased.

## 2. Architecture rules

- **RSC-first.** Client components only for interactive islands (slot picker, forms, dashboards).
- **Server is the source of truth** for availability, pricing, advance %, auth, payments. Never trust the client.
- **Public pages = ISR/SSG.** Booking, dashboards, payments = dynamic, never cached.
- **No runtime image optimization on the Node server.** Pre-optimize at upload with `sharp` and serve static variants from the uploads volume via `/media/*`; `next.config.mjs` keeps `images.unoptimized = true`.
- **Build on CI, never on the VPS.**
- **Money is stored in paise (integer)** — never floats. Razorpay expects paise.
- **One Node worker** on 1 vCPU; no PM2.
- **Optimizations never change features.** Performance work is display/caching/build only. Pricing, availability, holds, advance %, refunds, WhatsApp scope, roles, and CRUD scope stay exactly as the brief specifies.
- **Single data doorway.** All data access goes through `data/site.js` (server-only, `import 'server-only'`): typed fetchers + zod schemas + `DATA_PROVIDER` switch (`mock` | `atlas`). No page, component, or action queries the DB or mock files directly. `data/mock/` holds same-shape rows validated by the identical schemas; mocks are used only when the flag says so — never silent fallback on DB error.

## 3. MongoDB

### Collections + indexes

| Collection      | Key indexes                                                                    |
| --------------- | ------------------------------------------------------------------------------ |
| `users`         | `{ phone: 1 }` unique, `{ email: 1 }` sparse unique                            |
| `admins`        | `{ email: 1 }` unique                                                          |
| `sports`        | `{ slug: 1 }` unique                                                           |
| `courts`        | `{ sportId: 1, order: 1 }`                                                     |
| `slotHolds`     | `{ courtId: 1, date: 1, slotStart: 1 }` **unique partial** (`expiresAt > now`) |
| `slotHolds`     | `{ expiresAt: 1 }` TTL (cleanup only)                                          |
| `bookings`      | `{ userPhone: 1, date: -1 }`, `{ date: 1, courtId: 1, status: 1 }`             |
| `payments`      | `{ bookingId: 1 }`, `{ razorpayPaymentId: 1 }` unique, `{ createdAt: -1 }`     |
| `paymentLogs`   | `{ createdAt: 1 }` TTL (90 days)                                               |
| `extraCharges`  | `{ bookingId: 1 }`                                                             |
| `enquiries`     | `{ createdAt: -1 }`                                                            |
| `siteContent`   | `{ _id: 1 }` (auto)                                                            |
| `refreshTokens` | `{ tokenHash: 1 }` unique, `{ expiresAt: 1 }` TTL                              |
| `auditLogs`     | `{ createdAt: 1 }` TTL (1 year), `{ actor: 1 }`                                |
| `disabledDays`  | `{ date: 1 }` unique — holiday/disabled day + owner note (never TTL)           |

- **Never TTL:** `bookings`, `payments`, `extraCharges`, `enquiries`, `siteContent`, `users`, `admins`, `sports`, `courts`, `disabledDays`. Only `paymentLogs` (90 days), `refreshTokens`, `slotHolds` (expired cleanup), and `auditLogs` (1 year) expire.
- **Walk-ins:** `bookings` support guest `customerName` + `userPhone` with no account; still indexed by `{ userPhone: 1, date: -1 }` so they appear in the player's dashboard by phone match.

- Create indexes in a migration script (`scripts/migrate.cjs`) — never at runtime.
- Use **partial unique index** for active holds: `partialFilterExpression: { expiresAt: { $gt: new Date() } }`.
- **Pool:** `maxPoolSize: 10`, `minPoolSize: 2`, `maxIdleTimeMS: 30000` (both phases).
- **writeConcern: majority**, **readConcern: majority** for payment reads.
- `retryWrites: true`, `serverSelectionTimeoutMS: 5000`.
- Use `findOneAndUpdate` with `returnDocument: 'after'` for atomic state transitions (hold → booking, booking → cancelled).
- Use `session.withTransaction()` with retry for multi-slot holds.
- Use `explain()` in dev to verify index usage; aim for covered queries.
- Store `createdAt`/`updatedAt` on every doc; use `$inc`, `$set`, `$unset` precisely.

### Connection & hosting
- **Self-hosted database:** use the VPS MongoDB connection string, `retryWrites: true`, `serverSelectionTimeoutMS: 5000`. Create indexes via the migration script (never at runtime). Atlas is cold backup only.
- **Self-hosted MongoDB:** single-node replica set (`mongod --replSet rs0 --wiredTigerCacheSizeGB 0.75 --bind_ip_all --auth`) so transactions work; `MONGODB_URI` is the only connection string used by the app.

### Hold lifecycle (MUST)

1. `slotHolds` is **separate** from `bookings`. TTL can never delete a paid booking.
2. Unique partial index on `(courtId, date, slotStart)` → only one active hold per slot.
3. Every availability query filters `expiresAt: { $gt: new Date() }` — **TTL is cleanup only**.
4. Multi-slot / multi-court = one transaction; all-or-nothing.
5. Release on: payment failure, user cancel, checkout timeout.
6. Cron job (every 1 min) + TTL index both clean up; cron is the reliable path.
7. Idempotent create: catch duplicate-key error and return "slot taken".

## 4. Payments — Razorpay

- **Webhook is the source of truth.** Verify `razorpay_signature` with `crypto`; never trust the browser.
- **Idempotent:** dedupe on `payment_id` + `order_id`; store raw webhook payload in `paymentLogs`.
- Respond `200` fast, persist the event first, then process side effects with `after()`.
- **WhatsApp scope is fixed:** verification + booking confirmation to player *and* admin via Meta template only. No extra WhatsApp, no email invoices unless the owner approves. Confirmation sends need retry + failure log + staff alert — `after()` alone is not enough for a required notification.
- Handle `payment.captured`, `payment.failed`, `refund.processed`, `order.paid`.
- **Payment-after-hold-expiry:** on checkout open, extend hold by 5 min; if already expired, flag booking for manual refund + alert staff.
- **Reconciliation cron:** daily compare Razorpay settlements vs local `payments`.
- Store: `orderId`, `paymentId`, `amount` (paise), `currency`, `status`, `method`, `createdAt`.
- Test mode in dev; live keys only in server env.

## 5. Auth & security

- **Access token:** JWT (HS256, `jose`), 15 min, kept in React memory only.
- **Refresh token:** 30 days, httpOnly + Secure + SameSite=Strict + `__Host-` prefix, rotated on use; store only its hash.
- **Reuse detection:** if an old refresh token is presented, revoke all sessions.
- **Passwords:** bcrypt cost 12 (or argon2id). **No reversible copy** — the brief asks for password viewing; push back, or use a separate encrypted vault + audit log.
- **Rate limits:** login 5/15 min, OTP 3/10 min, registration 5/hour per IP. In-memory is fine for one instance. Rejections must return a clear retry-after message and never silently drop phone verification — the register/re-verify flow stays usable.
- **CSRF:** double-submit cookie for mutations when using cookie auth.
- **RBAC:** `player`, `admin`, `super-admin` in claims; enforce in server actions/route handlers, not just UI.
- **Input validation:** `zod` on every API boundary; trim + cap lengths; validate ObjectIds.
- **Headers:** CSP, HSTS, X-Frame-Options, X-Content-Type-Options, Referrer-Policy, Permissions-Policy.
- **Audit log:** actor, action, target, IP, userAgent, timestamp for every admin mutation + password view.
- **Soft delete** content (`deletedAt`) so history is preserved.
- **VPS:** UFW (80/443/SSH only), SSH keys + fail2ban, unattended security updates. MongoDB runs with auth and no public port.
- **Secrets:** env file with `600` permissions; never commit; never expose `NEXT_PUBLIC_` secrets.

## 6. Frontend optimizations

### Bundle
- Pin every dependency; no `^`.
- `output: 'standalone'` + multi-stage Dockerfile, non-root user.
- `next/dynamic` for dashboards, slot picker, admin panels, charts.
- Route-level code splitting; `data/site.js` is the single server-only data contract — fetch in server components, pass plain serializable props to client islands. Client code never imports `data/site.js`, the DB driver, or secrets.
- `experimental.optimizePackageImports` for any large library; still experimental in Next.js 16. `lucide-react` and `date-fns` are already optimized by default.
- `knip` + `depcheck` to remove unused deps; bundle analyzer in CI.
- Avoid inline functions in big lists; `React.memo` for expensive rows.
- `useMemo`/`useCallback` only when needed; `useDeferredValue` for filters/search.

### Styling — Tailwind CSS v4
- Install pinned: `tailwindcss@4`, `@tailwindcss/postcss`, `postcss`.
- `postcss.config.mjs`: `{ plugins: { "@tailwindcss/postcss": {} } }`.
- `app/globals.css`: `@import "tailwindcss";` then `@theme` tokens for the palette and font (see §14).
- No `tailwind.config.js` — v4 is CSS-first (`@theme`, `@custom-variant`, `@utility`).
- Load Plus Jakarta Sans with `next/font` (`variable: '--font-plus-jakarta'`); in `@theme`, set `--font-sans: var(--font-plus-jakarta), ui-sans-serif, system-ui, sans-serif;`.
- Use `clsx` + `tailwind-merge` for conditional classes (one tiny dep).
- `motion-safe:` / `motion-reduce:` variants replace the JS reduced-motion branch.
- Status colors (green/amber) stay token-only; never use them for decoration.

### Rendering
- RSC + streaming with `loading.js` for instant skeletons.
- `Promise.all` for parallel data fetches; never waterfall.
- `React.cache()` for per-request dedupe; `unstable_cache` + `updateTag` for settings/sports that must persist across deployments. In Next.js 16, prefer the `use cache` directive (Cache Components) for most page-level caching; keep `unstable_cache` for non-`fetch` data.
- **Cache allowlist:** only `sports`, `courts`, `siteContent`, and settings. Never cache availability, holds, computed prices, balances, pending payments, or user data. Every admin/settings/calendar/disabled-day save must call `revalidateTag`/`updateTag`.
- `connection()` / `force-dynamic` on booking and dashboard routes.
- `after()` for post-response work (WhatsApp confirmation, emails, analytics).
- `useTransition` for date/court/sport switches; `useOptimistic` for admin list updates.
- Server actions for mutations; `useActionState` for forms.

### Hydration laws (strict)
- Server components by default; `"use client"` only for slot picker, forms, dashboards, install prompt.
- No `Date.now()`, `Math.random()`, or locale formatting in shared render paths — dynamic values come from `connection()`-gated server fetches or client-side effects.
- Only serializable props cross the server→client boundary (no ObjectIds, Dates, or functions — convert at the edge).
- No browser APIs (`window`, `localStorage`, `navigator`) outside client components or effects.
- No `useState`/`useEffect` in server components; no async data calls in client components (fetch in server, pass down).
- `server-only` import enforced in `data/site.js`; CI bundle check fails on DB/secret imports in client code.
- Zero `suppressHydrationWarning` without a written reason; every instance is a bug until proven otherwise.
- `loading.js` skeletons match final layout dimensions (no shift-induced remount mismatches).

### Images & fonts
- **Self-hosted assets:** `images.unoptimized = true` — `/media/*` serves the pre-generated originals and WebP variants from the uploads volume.
- Pre-generate 3 sizes at upload: 400w, 800w, 1200w beside the original; never enlarge past the source width; skip SVG, GIF and video.
- Originals stay byte-identical; videos are never transcoded.
- `next/image` with `srcSet`/`sizes`; `preload` (or `fetchPriority="high"`) only for the hero/LCP image — `priority` is deprecated in Next.js 16.
- `loading="lazy"` + `decoding="async"` for below-the-fold non-critical images only. Slot grids, sport cards, and date strips are never lazy — they are the primary interaction.
- SVG for logo/icons; transparent PNG/WebP for the logo. The current `public/logo.jpeg` is actually a transparent PNG (misnamed extension) — rename to `logo.png` and keep the alpha channel.
- `next/font` (Plus Jakarta Sans) — self-hosted, preloaded, automatic fallback metrics to kill CLS.
- Reserve space with `aspect-ratio` / width+height to avoid layout shift.

### Booking UI
- CSS Grid for slots; `content-visibility: auto` on long slot lists.
- `IntersectionObserver` for reveals — no scroll listeners.
- `touch-action: manipulation` (removes 300ms tap delay).
- `overscroll-behavior: contain` on the slot grid.
- `position: sticky` date strip; `scroll-margin-top` for anchored sections.
- `aria-live="polite"` for slot availability updates.
- **Availability is always fresh:** SSE preferred; polling fallback every 15–30s + refetch on focus/visibility change. Never cache it. Refetch after every hold/book/cancel so admin and player calendars stay in sync.
- `useTransition` keeps the UI responsive while slots refresh; `useOptimistic` is display-only and must roll back on server rejection (never commit extra-charge edits or bookings client-side).
- `inputmode="numeric"`, `autocomplete`, `enterkeyhint` on phone/OTP inputs.
- `dvh` units + `env(safe-area-inset-*)` for mobile chrome.
- `prefers-reduced-motion` disables reveal animations.

### CSS / DOM
- Animate only `transform` and `opacity` (GPU compositing).
- `contain: layout paint` on sections; `will-change` sparingly.
- `scrollbar-gutter: stable` to prevent layout shift.
- `color-mix()` for tints instead of extra classes.
- `clamp()` for fluid type; `line-height` unitless.

## 7. PWA

- `manifest.webmanifest`: name, short_name, description, start_url, scope, display `standalone`, orientation, theme_color `#0B1F4D`, background_color `#FFFFFF`, maskable icons (192/512), shortcuts (Book, Pending Payments).
- Apple: `apple-mobile-web-app-capable`, `apple-touch-icon`, `apple-mobile-web-app-status-bar-style`.
- Service worker (Serwist or custom):
  - **Precache:** app shell, fonts, icons, static CSS/JS (< 50 KB).
  - **CacheFirst:** static assets with hashed filenames, 1 year.
  - **NetworkFirst:** HTML pages, short timeout, offline fallback.
  - **NetworkOnly:** `/api/*` (slots, holds, payments, bookings, user) — stale availability = selling taken slots.
  - `clientsClaim` + `skipWaiting`; clean old caches on activate.
  - Offline page using cached shell.
- Install prompt: capture `beforeinstallprompt`, show custom "Install App" button in navbar.
- Update toast: "New version available — refresh". Never force-update during an active 5-min hold, checkout, or Razorpay payment — defer the prompt until the flow completes or is released.
- No push notifications (WhatsApp is the channel).
- Target: Lighthouse PWA 100, offline shell loads < 1s.

## 8. Caching & CDN

- **ISR** for Home/About/Events (revalidate 3600+); `revalidateTag` on every admin save.
- **SSG** for static content; `generateStaticParams` for sports/courts.
- **Dynamic:** booking, dashboard, profile, payments, API — `force-dynamic`, `Cache-Control: no-store`.
- **Media delivery:** `/media/*` served locally from the uploads volume with `Cache-Control: public, max-age=31536000, immutable` and Range support; no external media CDN.
- **CDN / proxy:** Caddy/Coolify proxy `encode zstd gzip`, `Cache-Control: public, max-age=31536000, immutable` for hashed assets, `no-cache` for HTML, HTTP/2 + HTTP/3, `ETag`/`Last-Modified`.
- **Browser:** long cache for static, `no-store` for API.
- **Optional Cloudflare** free tier: CDN for static, HTML caching with short TTL, hides origin IP, free TLS. (Set `Cache-Control` carefully so slots stay fresh.)
- **Never cache (app, Caddy, or Cloudflare):** slot availability, holds, computed prices, payments, balances, pending payments, user data, admin data, enquiry submissions. CDN caches static assets + ISR public pages only; booking/dashboard/API always bypass.

## 9. Assets (self-hosted on the VPS)

- Admin upload route → validates type/size → `sharp` compression where needed → `writeLocalMedia()` stores the original plus `400/800/1200` WebP variants on the uploads volume.
- Validate: mime type, max 5 MB image / 25 MB video, allowed formats; originals stay byte-identical.
- Brand logos use the stable filename `brand-logo`; sport covers, site images and event media land in organized `/media/saif-sports/...` folders.
- Store only the public `/media/...` path (with `?v=` stamp); delete from disk on content replacement/removal once unreferenced.
- Serve via `app/media/[...path]/route.ts`: safe paths, Range requests for video seeking, `immutable` cache headers, `images.unoptimized = true` in `next.config.mjs`.
- `lib/media.js`: single `uploadMedia()` adapter; `lib/asset-url.js` + `components/ui/asset-image.tsx` handle display URLs/srcSet.
- Video: stored as-is and never transcoded; served statically with Range support.
- Orphan cleanup: `lib/media-cleanup.js` delete-on-replace + `scripts/cleanup-media.mjs` orphan sweep; never delete files still referenced by active content.
- Backup the uploads volume with the DB in the same job, off-box.

## 10. Deployment & VPS (Hostinger)

### Current setup — everything on the Hostinger VPS
- App runs as a Docker container (Node `standalone` build) on the Hostinger VPS via Coolify.
- MongoDB runs as a self-hosted single-node replica set (`rs0`, auth, no public port) in a Coolify Compose service on the same VPS.
- Media lives on the persistent uploads volume mounted at `/app/uploads`; `/media/*` is served by the app. Atlas is kept frozen as a cold backup only.
- Proxy terminates TLS and proxies `/` → `app:3000`.
- Build on GitHub Actions → push to GHCR (`ghcr.io/thesoftwarebase-ops/saif-sports:latest`) → Coolify "Redeploy" pulls the new image.
- Health-gated deploy: wait for `/api/health` before switching traffic; keep previous image for rollback.
- Secrets via Coolify environment variables / `.env` (600) — DB URI, JWT/CSRF/vault secrets, app URL. Provider keys (Razorpay, WhatsApp, Web3Forms) live encrypted in the database.

### Compose reference
```yaml
services:
  app:
    image: ghcr.io/thesoftwarebase-ops/saif-sports:latest
    restart: unless-stopped
    mem_limit: 512m
    cpus: 0.5
    volumes: [uploads:/app/uploads]
    read_only: true
    tmpfs: [/tmp]
    cap_drop: [ALL]
    security_opt: [no-new-privileges:true]
    init: true
    stop_grace_period: 30s
    healthcheck:
      test: ["CMD", "curl", "-f", "http://localhost:3000/api/health"]
      interval: 30s
      timeout: 5s
      retries: 3
    logging: { driver: json-file, options: { max-size: 10m, max-file: "3" } }

  mongo:
    image: mongo:8
    restart: unless-stopped
    mem_limit: 1200m
    cpus: 0.35
    command: mongod --replSet rs0 --wiredTigerCacheSizeGB 0.75 --bind_ip_all --auth
    volumes: [mongo-data:/data/db]
    logging: { driver: json-file, options: { max-size: 10m, max-file: "3" } }

  caddy:
    image: caddy:2
    restart: unless-stopped
    mem_limit: 128m
    ports: ["80:80", "443:443"]
    volumes: [./Caddyfile:/etc/caddy/Caddyfile, caddy-data:/data, caddy-config:/config, uploads:/media:ro]

volumes:
  mongo-data:
  uploads:
  caddy-data:
  caddy-config:
```
- Initialize the replica set once (`mongosh --eval "rs.initiate()"`) so transactions work.
- With `--auth` on a replica set, add an internal keyfile (`--keyFile`, mode 400) for member authentication, and create the admin user on first boot.
- Copy `ghcr.io/thesoftwarebase-ops/saif-sports:latest` via Coolify Redeploy.
- Health-gated deploy; keep previous image for rollback.
- Secrets via Coolify env / `.env` (600) or Docker secrets.

### Proxy / Caddy
- Automatic HTTPS, HTTP/2 + HTTP/3, `encode zstd gzip`.
- Reverse proxy `/` → `app:3000`; `/media/*` can also be served directly from the uploads volume with `immutable` cache (the app route already serves it).
- Security headers (CSP, HSTS, X-Frame-Options, Referrer-Policy).
- Reverse proxy `/` → `app:3000` with `lb_policy` (one upstream).
- Access logs to `/dev/stdout` with rotation; no disk log buildup.

### VPS tuning (Hostinger, 4 GB / 1 vCPU)
- **Swap:** 2–4 GB swap file + **zram** (compressed RAM swap), `swappiness=10`.
- **OOM protection:** `oom_score_adj` for `mongod` = `-500`; keep 15–20% RAM free.
- **Filesystem:** `noatime` on data volume; `logrotate` for system logs.
- **Sysctl:** `net.core.somaxconn=4096`, `net.ipv4.tcp_fastopen=3`, `vm.vfs_cache_pressure=50`.
- **Cron:** nightly backup, weekly orphan cleanup, daily reconciliation, 1-min hold sweep.
- **Docker:** `docker system prune -f` weekly (keep volumes), disk-usage alert at 80%.
- **Monitoring:** free external uptime (Better Stack/UptimeRobot) + a tiny Telegram alert script for RAM > 85%, disk > 80%, CPU > 90% sustained.
- **No self-hosted heavy monitors** (Prometheus/Grafana/Uptime Kuma) on 4 GB.

### Backups
- Nightly `mongodump --archive --gzip` + `tar` of the uploads volume in the same job.
- Atlas snapshot/export remains an additional cold fallback only (no new writes).
- Copy off-box: Cloudflare R2 / Backblaze B2 via `rclone`.
- Keep 30 days; **test restore monthly**.
- Document the restore steps; store credentials off-box.

## 11. SEO & accessibility

- `metadata` per page (title, description, canonical, Open Graph, Twitter).
- JSON-LD: `SportsOrganization` / `LocalBusiness` + `Event` for bookings.
- `sitemap.xml` (ISR-aware), `robots.ts` (noindex for `/dashboard`, `/login`, `/api`).
- Semantic HTML, skip link, focus-visible styles, `aria-live` on dynamic slot updates.
- Contrast fixes from the palette: white on `#16A34A` (3.30:1) and `#0D9488` (3.74:1) fail AA — use navy text or darken to `#15803D` / `#0F766E`.
- Red `#DC2626` on white = 4.83:1 (AA pass for normal text); amber always with navy text.
- `prefers-reduced-motion` respected everywhere.

## 12. Testing & budgets

- **Unit (Vitest):** pricing, advance % (weighted per court), overlap detection, refund rules, hold expiry.
- **Integration:** booking flow, webhook signature + idempotency, auth/refresh rotation.
- **E2E (Playwright):** register → book → pay (test mode) → pending payment → admin cancel/refund-done.
- **Load (k6):** 20 concurrent users booking the same slot → exactly one wins.
- **Budgets:** initial JS < 150 KB, CSS < 30 KB, LCP < 2.5s, CLS < 0.1, INP < 200ms, TTFB < 600ms, Lighthouse mobile > 90, PWA 100.

## 13. Key rules from the brief

- 5-min hold = `slotHolds` doc + `expiresAt > now` check + unique partial index + transaction.
- Multi-court advance % = weighted by slot price per court.
- Advance % per sport + court; slot length per court (default 30 min).
- One sport + one date per booking session; multi-slot/multi-court allowed.
- WhatsApp only for verification + booking confirmation.
- No refunds; "Refund done" is manual + status flag.
- Extra charges editable in pending and completed orders; record what/how much/who/how paid.
- No offers/discounts; price edits only.

## 14. Palette / type

- Navy `#0B1F4D`, Blue `#1F3A93`, Red `#DC2626`, Page `#FFFFFF`, Section `#F8FAFC`, Tint `#EEF2FF`, Text `#0F172A`
- Status: Pending `#F59E0B`, Paid `#16A34A`, Refund done `#0D9488`, Booked `#E5E7EB`, Disabled `#475569`
- Font: Plus Jakarta Sans (400 body, 600 prices, 700 buttons, 800 headings)
- Ratio: ~60% white/light grey, 30% navy/blue, 10% red.
- Tailwind v4: mirror these as `@theme` tokens (see §6 Styling — Tailwind CSS v4).

## 15. Feature-safety guardrails (absolute fix)

No optimization in this doc may change a behavior the brief requires. The rules below are hard constraints:

- **Booking truth stays server-side.** Multi-slot/multi-court, one sport + one date per session, per-sport-per-court advance %, per-court base price + per-slot overrides + "Apply to all", 5-min hold, and all price math are computed on the server and re-validated atomically at commit time.
- **Availability is never stale.** Availability, holds, computed prices, balances, and pending payments are never cached at any layer (RSC, `use cache`, Caddy, Cloudflare, service worker). Admin and player calendars refetch after every mutation.
- **History is never deleted.** `bookings`, `payments`, and `extraCharges` are permanent. Cancel and "Refund done" only flip status flags, clear pending balances, and keep the payment record. The Super-Admin "forever" transactions calendar + full-column CSV export streams via cursor — never paginated or truncated by a performance limit.
- **Auth flows stay complete.** Phone + password login, WhatsApp-verified registration, phone re-verification on edit, security-question recovery, and editable password/security question all remain. Password viewing follows §5 (encrypted vault + audit log), never a plain-text column.
- **Staff scope is unchanged.** Admins add only extra charges (editable in pending and completed orders, recording what/how much/who/how paid), plus weekly-calendar manual bookings with guest name + phone, manual payments, no-show cancels. The Admin's counter booking carries those same extra charges — collected with the sale, or left for a registered player to pay in the app — and the Admin's calendar carries an **all-pending view** (every order that still owes money, on any date) beside the week, so an old unpaid booking is reachable without moving a date. No per-sport/per-admin restriction is added by RBAC or caching.
- **Disabled days keep their notes.** `disabledDays` blocks booking for the date; the owner note is visible to players, admins, and Super-Admins. Calendar/disable saves invalidate every related cache tag.
- **Booking UI keeps its spec.** Date strip (7-day window, Super-Admin controlled), per-court blocks, grid/list view toggle, 3-hour timeline rows, red current-time marker, hatched past cells, blue-outline available cells — CSS performance work (`content-visibility`, `contain`, `IntersectionObserver`, animations) must never alter layout, selection, or `aria-live` announcements.
- **PWA never interrupts money.** Service-worker updates, offline fallbacks, and precaching never touch `/api/*` and never force-reload during a hold, checkout, or payment.
- **Uploads never break content.** Sport-card and public-page images survive the local media migration via `lib/media.js`; orphan cleanup respects soft-delete and active references.
