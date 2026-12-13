# Media Hosting — Decision & Build Plan

> **Decided:** 2026-12-13
> **Decision:** Self-host all media on the Hostinger KVM2. Do **not** open a
> client ImageKit account. Images and video both move.
> **Supersedes:** the earlier "keep ImageKit through launch, migrate at
> handover" recommendation.

## 1. The argument that decided it

The migration happens **exactly once either way** — agency ImageKit to some
destination. The only variable is the destination, so migration count is a
wash. Given that, the VPS wins on everything left:

| Criterion         | ImageKit (client account)      | KVM2 self-hosted                    |
| ----------------- | ------------------------------ | ----------------------------------- |
| Bandwidth         | 20 GB free, then $9/mo / 40 GB | 8 TB included, already paid for     |
| Video at 4.32 MB  | ~4,650 plays kills the free tier | ~1.8 M plays before the cap       |
| Vendors           | Two (VPS + ImageKit)           | One                                 |
| Billing           | Separate line item for client  | Bundled in hosting                  |
| Handover          | Account, keys, asset re-upload | Nothing to hand over                |
| Latency (India)   | CDN edge, marginal gain        | India DC, direct                    |
| Failure domain    | Separate                        | Same box as app — no worse          |
| Ops burden        | None                           | Backups + hotlink rules             |

Two measurements from the asset pass did most of the work:

- **Video transforms are worthless.** `?tr=w-640` returned **11.5 MB** against
  the **4.32 MB** original. There is no transformation value to lose on the
  one asset that actually consumes bandwidth.
- **Image transforms matter less than they look.** The app serves fixed
  srcsets (400/800/1200), not arbitrary on-the-fly widths. Generating those at
  upload with `sharp` — already in the pipeline — covers it.

The failure-domain argument is weaker than it appears: if the VPS is down, the
site is down whether media lives on ImageKit or not. A sports site with no app
has no page to put images on.

## 2. Correction of record

The earlier recommendation was: keep ImageKit, build a provider abstraction,
decide at handover. It was wrong on one specific point — the claim that going
local "dodges a double migration." That is backwards. Both paths are a single
migration. The recommendation was optimizing for operational convenience, not
for the client's cost or the measured risk.

## 3. What already exists

The delivery-only pass is complete, deployed, and **non-destructive**:

- `lib/asset-url.js` — ImageKit transform, srcset, and derived poster helpers.
- `components/ui/asset-image.tsx` — shared image wrapper, wired across all
  public surfaces and all Super-Admin previews.
- `app/api/super-admin/uploads/route.ts` — upload compression via `sharp`:
  logo 512 px, sport covers 1200 px, site/event images 1600 px, WebP q82.
  Videos, GIF and SVG pass through untouched.
- About video uses `preload="none"` + a 576 px derived poster.
- Measured: home **0.76 → 0.74 MB**, About **4.86 → 0.31 MB**, events
  **0.63 MB** (local demo files, not ImageKit). Zero broken media responses.
- Saif library: **14 files / 9.16 MB**. Whole agency account: 113 files /
  68.54 MB.

Nothing in this plan re-encodes, replaces, moves, or deletes an owner file.
Originals stay byte-identical; only delivery changes.

## 4. Build plan

Ordered. Each step is independently shippable and reversible.

### 4.1 Upload-time variant pipeline

- [ ] Extend the upload route to emit `400w / 800w / 1200w` WebP (q82) beside
      the original, using the existing `sharp` path.
- [ ] Keep the original file untouched as the source of truth.
- [ ] Skip variants for SVG, GIF, and video.
- [ ] Never enlarge: variants cap at the source width.
- [ ] Name deterministically: `<id>-400.webp`, `<id>-800.webp`, `<id>-1200.webp`.
- [ ] Prune stale variants when a file is replaced (soft-delete aware).

### 4.2 Storage + serving

- [ ] Uploads volume mounted read-only into the web server.
- [ ] Serve `/media/*` with range requests (video seeking) and immutable cache
      headers for hashed filenames.
- [ ] Hotlink protection via referer allowlist — a handful of lines.
- [ ] Match `STACK.md`: **Caddy**, not nginx.
- [ ] `images.unoptimized = true` once local serving is live. Never alongside
      ImageKit transforms.

### 4.3 Provider-aware URL builder

- [ ] Convert stored media references to relative `/media/...` paths.
- [ ] `lib/media.js` gains a provider switch (`imagekit` | `local`).
- [ ] `lib/asset-url.js` returns local variant paths in `local` mode instead of
      ImageKit transforms.
- [ ] Keep the ImageKit branch working until cutover — it is the rollback.

### 4.4 One-time migration

- [ ] Pull the 14 Saif files (9.16 MB) from ImageKit.
- [ ] Verify byte-for-byte checksums against the originals.
- [ ] Generate variants for images; copy videos as-is.
- [ ] Report any file that fails checksum instead of silently copying it.

### 4.5 Stored URL rewrite

- [ ] Rewrite absolute ImageKit URLs in `siteContent` and `sports`.
- [ ] Dry-run mode that prints every change before writing.
- [ ] Single transaction per collection; log the mapping for rollback.

### 4.6 Backup + integrity

- [ ] Media into the **same job as the `mongodump`** — one tarball, off-box.
- [ ] Weekly restore test, not just a backup that runs.
- [ ] Disk-usage alert at 80% of the 100 GB volume.

## 5. Non-negotiables

- Owner files stay byte-identical. No re-encode, no crop, no rename.
- Videos are never transcoded.
- No feature, pricing, availability, role, or brief-scope change rides along.
- Orphan cleanup only after the soft-delete window and only when nothing active
  references the file.
- Availability and money data stay uncached at every layer, media CDN or not.

## 6. Risks

| Risk                     | Mitigation                                          |
| ------------------------ | --------------------------------------------------- |
| Disk failure loses media | Media in the nightly off-box backup                  |
| Hotlinking / bandwidth   | Referer allowlist on `/media/*`                      |
| Bad upload fills disk    | Existing 25 MB video cap + 80% disk alert            |
| Cutover breaks images    | ImageKit branch kept live until verified, then off   |
| Variants drift from source | Regenerate from original, never from a variant     |

## 7. Cost

- **Current:** VPS (already paying) + ImageKit free tier, with a 20 GB cliff.
- **After:** VPS only. Media bandwidth is a marginal zero against 8 TB.
- **Client:** one invoice, no third-party account, no bandwidth surprise.
- **Build:** roughly one day of work; the migration day happens at handover
  either way.

## 8. Open questions

1. **Timing** — migrate now, or keep the abstraction and cut over at handover?
   Building 4.1–4.3 now makes the rest a config change.
2. **Cloudflare in front** — `STACK.md` lists it as optional. If enabled, media
   cache headers must be set deliberately so `/api/*` is never cached.
3. **Storage growth ceiling** — 100 GB is ample at 9 MB, but confirm the video
   cap stays at 25 MB per file once reels are in real use.
