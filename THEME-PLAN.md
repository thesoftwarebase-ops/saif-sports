# Site-wide Light / White Theme — Plan & Rules

> Working document for the Saif Sports theme toggle. This is a **theme-only** change:
> dark stays the default, a light/white mode is added on top. No functionality, flow,
> copy, data, layout, or structural changes.

---

## 1. Objective

Add a site-wide light/white theme toggle that appears on **every** public page and
**every** dashboard/door, while the existing dark mode remains the default and renders
exactly as it does today.

### Where the toggle must appear
- Public chrome: desktop navbar, mobile navbar cluster, mobile drawer.
- Player dashboard: sidebar identity/footer area, mobile top bar.
- Admin console: staff sidebar, mobile staff top bar / drawer.
- Super-admin console: same staff chrome.
- All login/register doors: top row of `/login`, `/register`, `/admin/login`,
  `/super-admin/login`.

### Theme behavior
- Binary modes only: **dark** (default) and **light**. No "system/auto" option and no
  extra theme settings in profile/admin — just the chrome/door toggle.
- Default: **dark** (no attribute or `data-theme="dark"`) even when the OS prefers light.
  Do not use `prefers-color-scheme` to choose the initial theme.
- Light: `data-theme="light"` on `<html>`.
- Persisted in `localStorage` under `saif-theme` (`"dark"` | `"light"`), wrapped in
  `try/catch` so blocked storage still defaults to dark without crashing.
- Applied pre-hydration by an inline script in `app/layout.tsx` to avoid flash; verify the
  correct Next.js 16 injection method before editing and set the background on both
  `html` and `body` (plus `color-scheme`) so overscroll/rubber-band never flashes the
  wrong shade.
- `suppressHydrationWarning` on `<html>`; toggle renders both icons and swaps via CSS so
  there is zero hydration mismatch.
- Multiple mounted toggle instances (navbar/sidebar/topbar/door are all in the tree) read
  and write the same `data-theme` attribute and rely on CSS for icon state, so they stay
  in sync with zero duplicated React state. Optionally listen to `storage` for cross-tab
  sync only if it stays simple and side-effect free.
- Theme switch is instant (no color-transition animation that could shimmer during
  paint); reduced-motion respected by default.
- Accessible icon-only `<button type="button">`: 44×44px touch target, static
  `aria-label`, `aria-hidden` icons, native Enter/Space activation, visible focus ring.
- `color-scheme` follows the active theme (native inputs/scrollbars/selects); keep
  `color-scheme: dark` on `[data-keep-dark]` scopes for safety.
- Native/browser chrome: `viewport.themeColor` is currently `#0B1F4D` and
  `app/manifest.ts` sets `theme_color: '#0B1F4D'` / `background_color: '#FFFFFF'`.
  Manifest/PWA colors and icons stay untouched (PWA work is out of scope). Decide whether
  to sync `<meta name="theme-color">` per theme in the toggle; if it adds risk, document
  that it remains brand navy in both modes. `appleWebApp.statusBarStyle` stays as-is.

---

## 2. Hard Rules (do not break)

1. **Theme only.** No functional, logic, routing, auth, API, booking, payment, copy, or
   data changes.
2. **No structural changes.** Do not add/remove pages, reorder sections, alter grids,
   pagination sizes, or admin console scope (admin stays the three BRIEF §7.1 pages;
   reschedule stays dropped).
3. **Dark mode is the default and must stay pixel-faithful.** Every dark token must equal
   the exact hex it replaces. Re-verify dark screenshots against `HEAD` before commit.
4. **Light mode must be complete and polished.** Every screen, card, modal, sheet,
   dropdown, toast, loader, empty state, badge, input, table row, and media preview must
   be readable and intentional — including "tiniest" components.
5. **Owner-uploaded assets are untouched.** No asset replacement or editing.
6. **Brand identity stays.** Red/blue/navy remain brand colors; red buttons keep white
   text; sky/cyan can stay on the dark hero imagery; brand-dark showcase sections keep
   their navy treatment while page canvases/cards/chrome become light.
7. **No blanket hacks** that wash out contrast. Use semantic tokens and deliberate
   light values; check AA contrast on text, buttons, badges, and selected states.
8. **Do not touch unrelated files** (`whitemode-reference.jpeg` stays untracked/unmodified,
   PWA/SW open items, hardening items not approved).
9. **No new mock/copy keys** unless unavoidable. Toggle is icon-only with a static
   accessible label.
10. **Verify both themes at desktop and mobile** across representative routes before
    committing. Run typecheck/lint/tests; run dark-mode regression screenshots.
11. **No OS auto-theme / no extra theme modes.** Dark is always the initial default unless
    the user previously chose light in `localStorage`.
12. **Audit effects, not just colors.** Shadows, glows, `text-shadow`, `drop-shadow`,
    inline `style={{ background }}` gradients, SVG strokes/fills, diagonal stripe
    patterns, and `bg-black/*` overlays (≈245 shadow/glow hits) must be checked so light
    mode doesn't inherit heavy black shadows, white glows, or invisible white patterns.
13. **Keep existing functionality identical.** No new controls beyond the toggle; no
    changes to PWA install, media playback, modals, booking flow, uploads, charts, or API
    behavior. Conversion canvases and upload code in editors stay untouched.

---

## 3. Architecture

### 3.1 Theme plumbing
- `app/layout.tsx`:
  - Inline `<script>` in `<head>` reads `localStorage.getItem('saif-theme')`; adds
    `data-theme="light"` only for `"light"` (dark is default).
  - `<html lang="en" suppressHydrationWarning ...>`.
  - Body uses semantic `bg-canvas text-white` (not hardcoded hex).
- `components/theme/theme-toggle.tsx` (new client component):
  - Reads current theme on click from `document.documentElement.dataset.theme`, writes
    `localStorage`, toggles attribute, updates `color-scheme`.
  - Renders both sun + moon icons; CSS shows the correct one per theme (controlled by
    `data-theme`), so SSR/CSR markup is identical.
  - 44px min touch target, `aria-label`, focus-visible ring, hover/active states that fit
    both light and dark chrome.
  - Variant prop if needed for placement density (e.g. `className` only; keep one visual
    language: glass circle matching existing icon buttons).

### 3.2 Tokens (`app/globals.css`, Tailwind v4 `@theme`)
Semantic dark hex classes are replaced with token utilities. Dark value = original hex.

| Token | Utility examples | Dark | Light |
| --- | --- | --- | --- |
| `--color-canvas` | `bg-canvas`, `from-canvas` | `#060f28` | soft cool off-white |
| `--color-chrome` | `bg-chrome`, `via-chrome` | `#040b1e` | white |
| `--color-panel` | `bg-panel` | `#070f2a` | near-white tint |
| `--color-elevated` | `bg-elevated` | `#081126` | white |
| `--color-card` | `bg-card`, `ring-offset-card` | `#0a1735` | white |
| `--color-card-deep` | `bg-card-deep`, `ring-card-deep` | `#0a1428` | soft blue-gray tint |
| `--color-input` | `bg-input` | `#080f25` | white |
| `--color-sidebar-top` | `from-sidebar-top` | `#060f2e` | white |
| `--color-sidebar-bottom` | `to-sidebar-bottom` | `#0a0f24` | soft tint |
| `--color-wall-card` | `bg-wall-card` | `#20202f` | light card |
| `--color-wall-quote` | `text-wall-quote` | `#c2c2d1` | slate ink |
| `--color-wall-mention` | `text-wall-mention` | `#5aa2ff` | brand blue |

- Sidebar gradient: `from-sidebar-top via-chrome to-sidebar-bottom`.
- `body` background/color move to `var(--color-canvas)` / `var(--color-white)` or body
  classes (`bg-canvas text-white`), with defaults dark. Set `html` background to canvas
  too for overscroll; `::selection` stays brand red with white text in both themes.
- Proposed light values (tune visually during Phase D):
  canvas `#f4f7fd`, chrome `#ffffff`, panel `#f7f9fe`, elevated `#ffffff`,
  card `#ffffff`, card-deep `#f1f5fb`, input `#ffffff`, sidebar-top `#ffffff`,
  sidebar-bottom `#f4f7fd`, ink (`--color-white`) `#0f172a`,
  wall-card `#ffffff`, wall-quote `#475569`, wall-mention `#1f3a93`.
- Card borders on light use existing `ring-white/10`-style utilities, which become
  `ink/10` automatically; ensure subtle borders/shadows read on white cards.

### 3.3 White-token inversion (the core light-mode lever)
In `:root[data-theme='light']`:
- `--color-white: #0f172a` (ink). Because Tailwind v4 utilities compile to
  `var(--color-white)` with `color-mix` opacity, all `text-white`, `text-white/*`,
  `bg-white/*`, `ring-white/*`, `border-white/*` automatically become ink tints suited
  to light surfaces.
- **Solid `bg-white` stays pure white globally** via exact-class override
  `[class~="bg-white"] { background-color: #fff; }` (does not match `bg-white/10` etc.).
  Used for logo circles, about-video controls, BookingSteps CTA, switches/toggles —
  all remain white.
- **Brand wrappers restore white text:** under light theme, exact full-opacity brand
  utility classes set `--color-white: #fff` locally:
  `[class~="bg-red"]`, `[class~="bg-blue"]`, `[class~="bg-navy"]`,
  `[class~="from-red"]`, `[class~="to-[#a31212]"]`, `[class~="to-[#b91c1c]"]`, and any
  additional full-opacity brand/CTA gradient ends discovered during audit.
  Do **not** reset on partial-opacity brand gradients (`from-blue/60`, `from-red/60`,
  glows, conic rings) or on decorative gradient **rings** that wrap light content —
  notably the PWA install pill wrapper (`from-blue via-[#7aa2ff] to-red p-[1.5px]`) and
  gradient border wrappers. A blind `from-blue`/`to-red` reset would turn the nested
  light pill's text white-on-white. Only reset on surfaces that are actually filled with
  brand color and carry white content; verify each selector against real usages.
  Add surface reset rules where a real light card can nest inside a brand wrapper.
- Selected-state pills that relied on `bg-white text-[#081126]` /
  `bg-white text-[#0a1428]` (`components/admin/week-board.tsx` line 218,
  `components/super-admin/money-day.tsx` lines 462/473) get a dedicated selected-pill
  token/class so dark keeps the white pill and light gets a proper high-contrast
  selected state. Same check for the bookings-browser selected white dot
  (`bookings-browser.tsx:1030`) and switch knobs.

### 3.4 Tailwind pastel palette overrides (light mode)
Dark UI uses pastel `-100/-200/-300` text and rings on dark cards. In light mode these
must darken for contrast. Override the palette CSS variables in
`:root[data-theme='light']` for every shade actually used:
`red`, `emerald`, `amber`, `teal`, `blue`, `sky`, `violet`, `fuchsia`, `slate`
(and any others found in the final usage audit). 400-level accents map to
500-equivalent accessible tones. Backgrounds that use 500/600 stay unchanged.

### 3.5 Keep-dark scopes
Wrap intentional dark/brand/media regions in `data-keep-dark`. Inside a keep-dark scope,
restore the dark default values for every overridden palette/surface/white token (use exact
Tailwind v4 default oklch values from `node_modules/tailwindcss/theme.css` for palette
vars; exact original hexes for semantic tokens; `--color-white: #fff`).

Planned keep-dark scopes:
- Home hero carousel section (`components/hero/hero-carousel.tsx`).
- About hero carousel section (`components/about/about-carousel.tsx`).
- `BookingSteps` navy section (`components/home/booking-steps.tsx`).
- `CloserCta` navy container (`components/closer-cta.tsx`).
- About video inner black media frame (`components/about/about-video.tsx`).
- Events cover/reel media buttons + media mosaic + `MediaViewer`
  (`components/events/events-sections.tsx`).
- First-visit decorative dark slabs stay fixed dark inline (they are image backdrops, not
  surfaces).
- Fixed brand/media hexes that should not change: `#0b1f4d`, `#22c55e`, `#15803d`,
  first-visit slabs, about-video back slab, photo scrims (dashboard sport cards
  `from-black/95`, etc.).

### 3.6 Custom CSS classes (for one-off dark gradients / effects)
Add named classes in `globals.css` that provide exact dark values and crafted light
values for inline/arbitrary gradient surfaces that are not simple tokens:
- Dashboard owed danger banner (`app/dashboard/page.tsx:52`).
- Pending owed danger hero (`app/pending/page.tsx:121`).
- Week-board slot sub-panels and selected-day tab/danger (`components/admin/week-board.tsx:348,764`,
  plus selected pill line 218).
- Player order card surface (`components/pending/player-order-card.tsx:226`).
- Bookings-browser card surface (`components/super-admin/bookings-browser.tsx:578`,
  plus selected dot line 1030).
- Selected pills in week-board and money-day.
- Modal veils (`bg-[#03081a]/85`, `bg-black/60` variants): theme-aware light veil
  (soft slate) and dark veil.
- Route loader veil + ambient glows: theme-aware.
- Toaster (`components/ui/toaster.tsx`): dark glass pill in dark; elevated white glass
  with ink text/tones in light; success/error accents adapted.
- Ambient radial washes on page heroes (`login`, `register`, `admin/login`,
  `super-admin/login`, `enquiry`, `events`, about FAQ/owner/video, testimonials, footer,
  not-found, auth/profile cards, admin/super-admin pages, route-loader, sidebars):
  softer/invisible-on-white in light mode or converted to theme-aware CSS classes/vars.
- Scrollbars + `::selection` + `color-scheme` light variants.
- Theme toggle icon visibility rules.

### 3.6.1 Shadow / glow / text-shadow audit (≈245 hits)
Hardcoded black shadows and white glows were designed for dark surfaces. In light mode:
- Heavy black modal/sheet/drawer/navbar/card shadows (`rgba(0,0,0,0.45–0.7)`, e.g.
  navbar scrolled shadow, week-board bottom sheet, booking screen sticky bar, event
  feature card, mobile drawer, footer, sidebar identity) need softer, neutral light
  shadows via theme-aware custom classes/CSS variables. Keep dark values exact.
- White `text-shadow`/`drop-shadow` glow labels (e.g. navbar active link
  `[text-shadow:0_0_22px_rgba(122,162,255,0.65)]`, hover white halo) blur/muddy ink text
  in light mode — remove/neutralize in light with theme-aware rules.
- Brand red glows on CTAs can stay but tone down intensity where harsh on white; header
  accent glow etc. verify visually.
- Input focus glows (`rgba(220,38,38,0.18–0.2)`) generally fine on light; check.
- `events/page.tsx:40` heading `drop-shadow-[0_2px_20px_rgba(6,15,40,0.9)]` already noted.
- Social icon hover glows/colors in `components/ui/brand-glyphs.tsx`
  (`#f472b6`, `#ff5a5a`, `#7aa2ff`) need contrast check on light footer/enquiry cards.

### 3.6.2 Inline styles, SVG, patterns, and media overlays
- `components/booking/booking-screen.tsx:832,887`: diagonal stripe patterns use inline
  `repeating-linear-gradient(... rgba(255,255,255,0.07/0.06))` — invisible on light cards.
  Convert to a theme-aware CSS class/variable (`ink` stripes in light).
- `components/nav/route-loader.tsx`: SVG ring frame circles use hardcoded
  `stroke="rgba(255,255,255,0.08/0.16/0.09)"`, plus veil backdrop `bg-[#03081a]/70`,
  radial washes, brand ring gradient, halo, and label text. Make light mode a soft white
  glass veil with ink label and visible ink ring frames (brand gradient ring stays).
- Inline `style={{ background: 'radial-gradient(...)' }}` ambient washes in
  `testimonials-section.tsx`, `not-found.tsx`, etc. → theme-aware CSS classes/variables.
- Inline styles in keep-dark scopes (hero/about carousel fallbacks, first-visit slabs,
  closer-cta glow) stay fixed dark.
- Editor upload/JPEG/WebP conversion `canvas` code and avatar swatch colors from data are
  functional/data — leave untouched.
- Audit `bg-black/*`, `text-black/*`, `from-black/*`, `via-black/*`, `to-black/*`:
  photo/video scrims and fullscreen media backdrops (`MediaViewer`, dashboard sport cards)
  stay black; modal backdrops/surface uses adapt.
- `components/ui/toaster.tsx` plus social glyphs and any other inline SVG hardcoded colors
  are explicitly checked.

### 3.6.3 Native controls, primitives, and previews
- Native `<select><option>` styling (`bg-input` white in light with ink text),
  date/time picker indicators, autofill states, checkboxes/radios/switches, disabled
  inputs, placeholders, `caret`, `accent-color`, and scrollbars inside modals.
- UI primitives: `SectionEyebrow` (`text-red-300` palette override), `AccentHeading`
  (`dark` prop literal `text-white` adapts), `Pager`, `Reveal`, `CountUp`, `AssetImage`,
  `brand-glyphs`.
- Super-admin live preview cards should mirror the real public page: keep dark hero/media
  previews dark via `data-keep-dark` where they represent dark sections, while editor
  chrome/panels adapt to light. Audit all preview blocks explicitly:
  `about-config-editor.tsx:941,995`, `events-config-editor.tsx:1379,1392,1861,1897`,
  `home-config-editor.tsx:1720,1776,1817,1820`, `sport-detail.tsx:323,328`,
  `sports-manager.tsx:345,351`, `footer-config-editor.tsx:856,861,988`,
  `navbar-config-editor.tsx:717,747`, `site-config/page.tsx:123,127`.
- PWA install pill (`pwa-install-button.tsx`): in light mode outer gradient ring wraps a
  white pill with ink title/caption and white glyph tile? Verify text/icon contrast;
  the arrow circle stays solid white with navy arrow; keep install button functional.
  Mobile navbar cluster adds a third 44px control (install + toggle + burger) — verify
  spacing at 320–767px; navbar center nav is absolutely positioned on desktop — verify no
  overlap with brand/links/CTA at 768–1280px.
- Login doors: toggle sits in the top row next to `LoginHomeButton` without overlapping
  the centered heading/card at 320px; check all four doors.

### 3.7 Icon adaptation note
Lucide icons inherit `currentColor`; because `text-white` flips to ink, most icons adapt
automatically. Check icons placed on brand-colored pills/buttons (must stay white via the
brand white reset), `fill-white` play icons in about-video (keep-dark media), and icons
using hardcoded dark/brand text colors on now-light surfaces. `bg-white` solid elements
(logo circles, controls, switches) stay pure white with existing `text-navy`/dark icons.

### 3.8 Slot colour system — must be understandable by everyone in light mode

**Goal:** In white/light mode every slot state, booking/order status, payment status, and
money tally marker must be instantly understandable to everyone — players, admin,
super-admin, colour-blind users, and low-vision users. Colour alone must never carry
meaning; contrast and distinction must hold for **all cases**, not just the common ones.

#### Non-negotiables
1. **One shared language.** Admin week-board (`components/admin/week-board.tsx`) and
   super-admin slot grid (`components/super-admin/slots-grid.tsx`) must use the same slot
   tone table/state semantics in both themes (free, peak, special, booked, held, closed,
   passed, picked). Light overrides must not create a third colour meaning.
2. **Not colour-only.** Every state keeps its solid left edge bar, its visible word/badge
   under the price/time, `title`/`aria-label`, and where relevant shape/pattern or
   icon/number badge. Strengthen redundant cues in light mode if needed (e.g. stronger
   bar/ring contrast, selected check/number, hatch for closed/passed, icon for held).
3. **AA contrast everywhere.** Tile time/price/state text must meet WCAG AA (≥4.5:1
   normal text) on its tinted light background; bars, rings, focus indicators, state
   borders, toggle switches and status dots need ≥3:1 non-text contrast against white.
   Check hover/focus/active and `opacity-70` unavailable tiles in manual mode — replace
   blind opacity with a lighter tint in light mode if it drops text below AA.
4. **Distinct hues + labels + lightness.** Light mode uses deeper, accessible tones
   (not the same pastel utilities): free = emerald/green, peak = fuchsia/magenta,
   special = violet/purple, booked = amber/ochre, held = sky/blue, closed = slate,
   passed/past = muted neutral, picked/counter-selected = brand red with white text.
   Peak vs special vs booked must remain distinguishable even with colour-vision
   deficiency; keep the word badges and edge bars bold enough, and verify with a
   grayscale/protanopia/deuteranopia/tritanopia simulation. Selected player slot uses
   brand blue fill with white text (`blue-600`) and must clearly differ from free, peak,
   and special in light mode; add/check a selected indicator if colour is the only cue.
5. **Explicit theme tokens/classes, not generic pastel overrides.** Define light/dark slot
   tone variables or classes for each state (tile bg, ring, bar, ink, badge pill,
   inset accent, hover) rather than relying only on renaming pastel classes. Preserve
   exact current dark values; choose deliberate accessible light values.
   Similarly define status-chip tokens for paid, pending, refund-done, shut, cancelled,
   owed/due, refund-owed, failed, extras, and payment-method dots (online/cash/GPay).
6. **Legends stay readable and complete.** Admin/super-admin legends, mini swatch tiles
   (fill + bar), and legend chip text must be legible on light surfaces. The legend must
   match the actual tile treatment for every state in both themes.

#### All cases to design and verify in light mode
- **Player booking screen** (`components/booking/booking-screen.tsx`):
  - Free regular, free peak, free special (price + Peak/Special pill + inset accent
    underline), selected/hovered free slot (blue fill, white text/price/badge, focus
    ring), held (amber tint + "held" word, resume-pay state), booked (muted tint +
    "booked" word), closed (slate tint + "closed" word), past (muted time only,
    aria-disabled, ink diagonal hatch pattern instead of invisible white stripes).
  - Date rail: selected day (brand fill, white text), unselected, closed day (hatch +
    muted, readable), weekday red accent readable on light; `aria-selected`.
  - Special/peak price text, pills, and tiny 9px uppercase labels must still be
    readable (bump contrast/size if insufficient in light).
  - Hold countdown alert, info modal/sheet, pay sheet slot pills, disabled/processing
    button states, and selected-slot summary chips in light.
- **Admin calendar week-board** (`components/admin/week-board.tsx`):
  - Slots tab tiles for free, peak, special, booked (paid & pending orders both show the
    booked state, payment status shown in detail/popup), held, closed (with note),
    passed, and selected day/tab controls (`dayTab` active pill, orders/slots segmented
    control, selected day card, mini stat tones, pending order statuses).
  - Legend chips + swatch bars readable; free tile text/price, booked/held badges,
    closed note, special/peak inline labels all AA on light.
  - Booked slot popup, order detail rows, totals, pending/paid row statuses, danger
    surfaces and dark selected pills (already custom) remain consistent.
- **Super-admin slots grid** (`components/super-admin/slots-grid.tsx` +
  manager/court/detail pages):
  - Same seven slot states + picked/counter-selected tile (red tint/ring/bar + numbered
    red badge with visible ring, white number) in manual booking mode; unavailable tiles
    in manual mode (opacity/dim treatment still readable); editable vs read-only tiles;
    hover/focus states; selected count card; special/peak override indicators; closed
    note text; legend swatches/chips.
  - Manual booking toggle on/off, pay-mode radios, selected picks summary, date input,
    and order panel status text in light.
- **Booking sheet (admin)** (`components/admin/booking-sheet.tsx`) and order forms:
  slot/status options, manual/special/peak labels, paid/pending indicators, error and
  success tones.
- **Player order/pending cards & receipts** (`components/pending/player-order-card.tsx`,
  `components/pending/player-orders-browser.tsx`, `app/orders/[orderId]/page.tsx`):
  paid emerald, pending red, refund-done teal, shut amber, cancelled muted chips and
  order card tones/glows; slot status rows; receipt status badges; due/owed warning
  panels; filters active/inactive; all readable on light surfaces and not confused with
  brand/selected reds.
- **Super-admin money day/browser/calendar** (`components/super-admin/money-day.tsx`,
  `money-browser.tsx`, `money-calendar.tsx`, `bookings-browser.tsx`, `slots-grid.tsx`):
  status pills (paid/pending/refund-done/cancelled), section dots and method dots
  (in/out/owed/refunds owed/failed/extras + online/cash/GPay — add ring/halo contrast
  since soft glow shadows vanish on white), money calendar day status dots
  (matched/owed/gap), selected view pill and date button, summary rows, amounts, and
  table headers. Offline/online/player status dots and selected cards readable in light.
- **Registers/legends/icons:** all status dots and tones in dashboards, sidebar online
  dot, toaster success/error tones, and any wording that explains a colour state.

#### Verification for slot colours
- Build a color/state matrix test page or inspect each route with seeded states and
  screenshot both themes: free, peak, special, selected, held, booked, closed, past,
  manual picked, manual unavailable, and each payment/order/money status above.
- Compute contrast ratios for text (≥4.5:1) and bars/rings/dots/focus (≥3:1); check
  small labels (9–11px) too.
- Run color-blind simulation (protanopia, deuteranopia, tritanopia) + grayscale on both
  themes; confirm every state is identifiable by word/badge/bar/pattern/number, not just
  hue, and that booked/held/closed/passed never read like free.
- Verify legend matches rendered states, hover/focus states don't hide state colours,
  and dark mode screenshots remain identical to pre-change.

#### Phase D checklist additions (slot colours)
- [ ] Add explicit light/dark slot tone tokens/classes for all 8 states (free, peak,
      special, booked, held, closed, passed, picked) and wire both week-board and
      slots-grid to them; preserve exact dark values.
- [ ] Add status-chip/dot tokens for paid/pending/refund-done/shut/cancelled/owed/
      refunds-owed/failed/extras/method/calendar statuses; make dots ringed/contrasted
      in light, not glow-only.
- [ ] Fix player booking light states: free/peak/special/selected/held/booked/closed/
      past, date rail selected/closed hatch, special/peak pills/price text, hold alerts,
      summaries.
- [ ] Fix staff slot light states: admin week-board tiles/legend/day tabs/segmented
      controls/popups; super-admin slot grid tiles/legend/manual picked badge &
      unavailable tiles/toggle/order panel.
- [ ] Update diagonal hatch/stripe patterns to ink in light for past/closed slots/dates.
- [ ] Check selected-state controls are distinct from slot/status colours and readable:
      week-board day tab, orders/slots segment, money view pill, filters, order tabs.
- [ ] Verify AA contrast + color-blind/grayscale legibility for every state in both
      themes; ensure no color-only signal remains; check 9–11px labels/legends.

---

## 4. Detailed Execution Checklist

### Phase A — Plumbing
- [ ] Create `components/theme/theme-toggle.tsx`.
- [ ] Confirm Next.js 16 pre-hydration script injection approach (`<head>` inline script
      vs `next/script`) against `node_modules/next/dist/docs/`; wrap `localStorage` access
      in `try/catch`; set `color-scheme` + `data-theme` before paint.
- [ ] Add `suppressHydrationWarning`, pre-hydration script, and semantic `html`/`body`
      background/text classes in `app/layout.tsx` (both `html` and `body` themed for
      overscroll).
- [ ] Decide/handle meta `theme-color` (leave brand navy or sync safely); do not touch
      `app/manifest.ts`.
- [ ] Mount toggle:
  - [ ] Public Navbar: desktop cluster, mobile cluster, mobile drawer header.
  - [ ] `DashboardSidebar` (desktop) + `AppTopBar` (mobile).
  - [ ] `StaffSidebar` + `StaffChrome` mobile top bar/drawer.
  - [ ] Top row of `/login`, `/register`, `/admin/login`, `/super-admin/login`.
- [ ] Verify no layout overflow/overlap at 320px/390px/768px/1024px/1280px, especially
      public navbar (center links + right cluster) and door top rows; mobile navbar has
      install + toggle + burger.
- [ ] Confirm many mounted toggle instances all update together, keyboard works, focus
      ring visible, no hydration warnings in console, switch is instant.

### Phase B — Token migration
- [ ] Add semantic tokens + light overrides + keep-dark resets + palette overrides in
      `app/globals.css`.
- [ ] Mass-replace adaptive dark hex classes with token utilities across `app/` and
      `components/`:
  - [ ] `#060f2e` → sidebar-top
  - [ ] `#040b1e*` → chrome (adaptive contexts only)
  - [ ] `#060f28*` → canvas (adaptive contexts only)
  - [ ] `#070f2a*` → panel
  - [ ] `#081126*` → elevated
  - [ ] `#0a1735*` → card (+ `ring-offset-[#0a1735]` → `ring-offset-card`,
        `bg-[#0a1735]/90|95` variants)
  - [ ] `#0a1428*` → card-deep (+ `ring-[#0a1428]` → `ring-card-deep`)
  - [ ] `#080f25` → input
  - [ ] `#0a0f24` → sidebar-bottom
  - [ ] `#0d162e`, `#0b1730` avatar rings → matching semantic ring tokens
  - [ ] `border-[#070f2a]` / `ring-[#070f2a]` status dot borders → `border-panel`/`ring-panel`
  - [ ] `text-[#081126]` / `text-[#0a1428]` selected pills → dedicated selected-pill class
- [ ] Wall tokens: `bg-[#20202f]`, `text-[#c2c2d1]`, `text-[#5aa2ff]`, fade-to-canvas
      gradients.
- [ ] Audit remaining `bg-black/*`, `text-black/*`, `from-black/*` utilities and inline
      hexes; classify fixed media/photo overlays vs adaptive surfaces.
- [ ] Confirm every replacement uses exact dark hex values (no color drift).

### Phase C — Keep-dark scopes & fixed brand/media
- [ ] Add `data-keep-dark` to hero carousel section.
- [ ] Add `data-keep-dark` to about carousel section.
- [ ] Add `data-keep-dark` to BookingSteps section.
- [ ] Add `data-keep-dark` to CloserCta container.
- [ ] Add `data-keep-dark` to about-video inner media frame.
- [ ] Add `data-keep-dark` to events cover/reel media buttons, mosaic, MediaViewer.
- [ ] Verify first-visit slabs, about-video back slab, dashboard sport photo overlays,
      logo circles, media controls stay fixed as intended.
- [ ] Decide/inspect editor & super-admin preview cards (`about-config-editor`,
      `events-config-editor`, `home-config-editor`, `sport-detail`, `sports-manager`,
      `footer-config-editor`, `navbar-config-editor`, `site-config`) — keep dark
      previews faithful with `data-keep-dark`, adapt editor chrome, verify both themes.
- [ ] Ensure brand full-opacity classes keep white text in light mode (buttons, CTAs,
      badges, dots) without turning nested light pills/cards white-on-white (check PWA
      install pill gradient ring explicitly).

### Phase D — Custom surfaces / effects
- [ ] Add custom gradient classes for owed/danger/order-card/bookings-browser/week-board
      surfaces and wire them in.
- [ ] Theme-aware selected pills (week-board day tab, money-day view selector,
      bookings-browser selected dot where needed).
- [ ] Theme-aware modal veils (booking-sheet, admins-manager, any `bg-black/60` backdrops).
- [ ] Theme-aware route-loader veil + glows + SVG ring frame circles (`rgba(255,255,255,…)`
      strokes) + label ink; brand gradient ring/bar visible on light veil.
- [ ] Theme-aware toaster (dark glass → light glass, tone rings/icons/bar).
- [ ] Shadow/glow/text-shadow audit (see §3.6.1): modal/sheet/drawer/navbar/card
      black shadows softened in light; navbar active/hover white text-shadow
      neutralized; brand CTA glows tuned; social hover colors contrast-checked.
- [ ] Inline style/SVG/pattern audit (see §3.6.2):
  - [ ] `booking-screen.tsx:832,887` white diagonal stripes → ink stripes in light.
  - [ ] Ambient inline styles in `testimonials-section.tsx`, `not-found.tsx` etc. →
    theme-aware.
  - [ ] Verify keep-dark inline styles (hero/about carousel, first-visit slabs,
    closer-cta glow) stay fixed dark.
- [ ] Native controls check: select/option backgrounds & text, date/time indicators,
      autofill, checkboxes/radios/switches, disabled states, placeholders, caret.
- [ ] UI primitives: `SectionEyebrow`, `AccentHeading` (dark prop), `Pager`, `Reveal`,
      `CountUp`, `AssetImage`, `brand-glyphs`.
- [ ] PWA install pill light contrast (white glyph tile/pill, ink title, arrow circle) and
      mobile/desktop navbar spacing.
- [ ] Ambient washes: page heroes, footer, not-found, testimonials, about FAQ/owner/video,
      auth/enquiry/events cards, admin/super-admin editors, sidebars, `site-config`,
      `events` heading drop-shadow. Tune so light mode stays airy and brand-colored, not
      muddy.
- [ ] Scrollbar track/thumb + `::selection` + `color-scheme` per theme; `html` background
      for overscroll.
- [ ] Fix light-mode oddities noted:
  - [ ] `app/events/page.tsx:40` dark drop-shadow on heading → token/theme-aware.
  - [ ] Any hardcoded dark `text-shadow` glows in light surfaces.
  - [ ] `bg-[#060f28]/92|70` navbar & pending filter bar glass readability.
  - [ ] `events` feature card `bg-[#081126]/80` + scrims over media.
  - [ ] `super-admin/site-config` icon rings/surfaces.
  - [ ] `money-day` selected pill and table header `bg-[#0a1428]/95`.
  - [ ] `slots-grid` sticky summary + toggle knob + selected day + manual toggle.
  - [ ] Weekly board slot states (available/booked/pending/shut/selected) in light.
  - [ ] Booking screen stepper/pills/sheets and payment mock states.
  - [ ] Profile/auth forms: gradient border wrappers, inputs, selects, option backgrounds,
        OTP boxes, alerts, password eye buttons.
  - [ ] Enquiry form + side venue card + socials.
  - [ ] Admin/super-admin tables, pagination, filters, search inputs, bulk bars,
        order/booking rooms, receipts, modals, editors.
  - [ ] Not-found page, toaster, route loader.
  - [ ] PWA install pill/button contrast in light chrome.
- [ ] Check every `text-white` on a light surface has appropriate contrast (no white on
      white) and every `text-*` pastel is readable.

### Phase E — Verification
- [ ] `npx tsc --noEmit` (or repo typecheck script), lint, unit tests.
- [ ] Build (`npm run build`) if feasible.
- [ ] Playwright visual/functional pass:
  - routes: `/`, `/about`, `/events`, `/enquiry`, `/login`, `/register`,
    `/admin/login`, `/super-admin/login`, `/not-found`, `/dashboard`, `/pending`,
    `/orders/[id]`, `/profile`, `/admin/bookings`, `/admin/calendar`,
    `/admin/bookings/[id]`, `/admin/profile`, `/super-admin/money`, `/super-admin/slots`,
    `/super-admin/bookings`, `/super-admin/players`, `/super-admin/admins`,
    `/super-admin/site-config` + editors, `/super-admin/settings`, etc.
  - viewports: 390×844 mobile, 1280×800 desktop (plus spot-check 320/768).
  - themes: dark + light; toggle persistence across navigation/reload; no flash.
  - interactions: open modals/sheets/drawers, filters, pagination, dropdowns, toasts,
    route loader, hover/focus states in both themes.
  - behavior: no flash on reload; light persists across routes/reloads; default dark with
    clean storage even if OS is light; blocked storage fallback; keyboard toggle; all
    mounted toggle buttons stay in sync; no hydration warnings/new console errors;
    reduced motion; print stylesheet (footer hidden, receipts readable).
- [ ] Run existing Playwright/unit tests; ensure no test depends on replaced class names or
      expected colors.
- [ ] Dark parity: compare key dark screenshots against pre-change baseline/HEAD; ensure
      no visual regressions (colors identical) — token dark values match original hexes.
- [ ] Light QA: check contrast, borders, shadows, glows, scrollbars, images, brand pills,
      selected states, empty states, error states, success states, disabled states,
      inline gradients/stripes, native controls, social hover, toasts, loader.
- [ ] Slot-colour QA (§3.8): matrix of all slot/order/payment/money states across player
      booking, admin week-board, super-admin slots grid, pending cards, receipts, money
      day/browser/calendar; AA contrast, color-blind + grayscale check, legend parity,
      no colour-only meaning, dark parity.
- [ ] Verify PWA install flow, media viewer/playback, editor previews/uploads, and
      booking/payment flows are unchanged functionally.
- [ ] Fix anything found; re-verify.
- [ ] Update this checklist, commit, push.

---

## 6. File Inventory / Coverage Map (audit reference)

Every visual file is in scope. Grouped hotspots:
- **Root/global**: `app/layout.tsx`, `app/globals.css`, `app/manifest.ts` (no change),
  `app/not-found.tsx`, `components/theme/theme-toggle.tsx` (new).
- **Public pages**: `app/page.tsx`, `app/about/page.tsx`, `app/events/page.tsx`,
  `app/enquiry/page.tsx`.
- **Public sections**: `components/hero/*`, `components/about/*`,
  `components/home/{experience-band,booking-steps,testimonials-section,testimonial-wall,first-visit,closer}.tsx`,
  `components/closer-cta.tsx`, `components/events/events-sections.tsx`.
- **Public chrome**: `components/nav/{navbar,footer,bottom-nav,route-loader}.tsx`.
- **Doors/auth**: `app/{login,register,admin/login,super-admin/login}/page.tsx`,
  `components/login/*`, `components/register/register-form.tsx`,
  `components/super-admin/super-admin-login-form.tsx`.
- **Player app**: `app/{dashboard,dashboard/[slug],pending,orders/[orderId],profile}/page.tsx`,
  `components/nav/{dashboard-sidebar,app-topbar}.tsx`,
  `components/booking/booking-screen.tsx`, `components/pending/*`,
  `components/profile/*`.
- **Admin console**: `app/admin/{bookings,bookings/[id],calendar,orders/[orderId],orders/[orderId]/form,profile}/page.tsx`,
  `components/admin/{week-board,booking-sheet,new-booking-button}.tsx`.
- **Super-admin console/editors**: `app/super-admin/**`,
  `components/nav/{staff-chrome}.tsx`, `components/super-admin/*` (all managers,
  browsers, rooms, forms, editors, previews, inbox, money-day/money-browser/slots-grid).
- **UI primitives/effects**: `components/ui/{accent-heading,section-eyebrow,pager,reveal,count-up,asset-image,brand-glyphs,toaster}.tsx`,
  `components/lib/session-guard.tsx`.
- **Non-visual/logic (do not touch)**: `app/api/**`, `lib/**`, `data/**`, `scripts/**`,
  `components/lib/{authed-fetch,me,razorpay-checkout}.ts`, functional handlers/hooks
  except toggle wiring. Owner-uploaded assets and `whitemode-reference.jpeg` untouched.

---

## 5. Progress Log

- [ ] Planning document created (this file).
- [ ] Phase A — plumbing
- [ ] Phase B — token migration
- [ ] Phase C — keep-dark & fixed brand/media
- [ ] Phase D — custom surfaces / effects
- [ ] Phase E — verification
