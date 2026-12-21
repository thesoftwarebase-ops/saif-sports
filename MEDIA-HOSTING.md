# Media Hosting — Self-Hosted on the Hostinger KVM2

> **Decided:** 2026-12-13
> **Status:** Completed 2026-12-21 — all site media is self-hosted on the Hostinger VPS.
> **Supersedes:** the earlier plans to keep a managed media CDN through launch.
> There is no external media account, CDN or transformation service.

## 1. Final architecture

| Piece | Where | What it does |
| --- | --- | --- |
| Uploads volume | Docker volume `saif-uploads` → `/app/uploads` | Holds every original and its generated variants |
| `lib/local-media.js` | Server-only helper module | Safe paths, MIME mapping, checksums, local writes, range parsing, reference scanning |
| `lib/media.js` | Server-only adapter | Validates upload type/size and stores files via `writeLocalMedia()` |
| `lib/asset-url.js` | Pure helper | Maps local `/media/*` image URLs to their variant ladder and builds `srcSet`; external, mock and data URLs pass through untouched |
| `components/ui/asset-image.tsx` | Shared UI wrapper | One `<img>` for owner uploads; uses the pre-generated `400/800/1200` WebP variants |
| `app/media/[...path]/route.ts` | Next.js route | Serves `/media/*` from the uploads volume with Range support (video seeking) and immutable caching |
| `app/api/super-admin/uploads/route.ts` | Super-Admin upload route | Validates, compresses where appropriate, stores locally and returns a `/media/...` URL |
| `lib/media-cleanup.js` | Server-only cleanup helper | Deletes replaced files once no remaining document references them |
| `scripts/cleanup-media.mjs` | Maintenance script | Dry-run or `--delete` orphan sweep across the uploads volume |

`next.config.mjs` keeps Next image optimization disabled globally
(`images: { unoptimized: true }`) — media is already pre-sized and served
directly from the volume.

## 2. Storage rules

- **Originals stay byte-identical.** Nothing re-encodes, crops or renames an
  owner's original file.
- **Images get WebP variants beside the original** at upload time:
  `<name>-400.webp`, `<name>-800.webp`, `<name>-1200.webp` (quality 82, never
  enlarged past the source width).
- **SVG, GIF and video keep the original only.** Videos are served as-is and
  are never transcoded.
- Brand logos are stored under the stable name `brand-logo` so replacing a
  logo overwrites the single asset rather than piling up copies.
- All uploads land under one organized tree: `/media/saif-sports/...`.

## 3. Serving

- `GET`/`HEAD /media/<path>` resolves paths safely (no traversal, dotfiles,
  symlinks or encoded escapes).
- Responses carry `Cache-Control: public, max-age=31536000, immutable`.
- Upload/migration URLs include a `?v=` stamp, so replacing a file changes its
  URL.
- Range requests return `206` with `Content-Range`; invalid ranges return `416`.

## 4. Cleanup and integrity

- **Delete-on-replace:** after a successful Super-Admin save or delete, files
  that only the old value referenced are removed from disk, variants included,
  once no document in `siteContent`, `sports` or `settings` references them.
  Cleanup is best-effort and never fails the save.
- **Orphan sweep:** `npm run media:cleanup` prints orphan candidates without
  deleting; add `--delete` (or run `node scripts/cleanup-media.mjs --delete`
  in the container) to remove them.

## 5. Completed build plan (2026-12-13 → 2026-12-21)

- [x] Upload-time variant pipeline (`400/800/1200` WebP beside the original,
      deterministic names, cap at source width, skip SVG/GIF/video).
- [x] Local storage on the persistent uploads volume.
- [x] `/media/*` route with range requests and immutable cache headers.
- [x] Local-only URL helpers and shared `AssetImage` wrapper across all public
      surfaces and Super-Admin previews.
- [x] `images.unoptimized = true` in `next.config.mjs`.
- [x] One-time media migration: originals copied, variants generated, stored
      URLs rewritten to `/media/...`, zero external media references remain.
- [x] Delete-on-replace and orphan cleanup.
- [x] External media integration, credentials, settings UI, schema fields,
      one-time migration script and related environment switches removed.
- [x] Verified on the VPS: public pages load, media responses return `200`
      with correct content types, video Range returns `206`, Super-Admin
      replace removes the old file and its variants.

## 6. Non-negotiables

- Owner files stay byte-identical. No re-encode, no crop, no rename.
- Videos are never transcoded.
- Orphan cleanup only removes files that no active document references.
- Availability and money data are never cached at any layer.
- No external media account or API key is required to run the site.

## 7. Ops

- **Backups:** include `/app/uploads` in the regular backup job alongside the
  MongoDB dump, and keep a copy off-box.
- **Disk usage:** alert at 80% of the volume. Current caps are 5 MB per image
  and 25 MB per video.
- **Restore:** extract the uploads backup into the volume; `/media/*` paths and
  `?v=` stamps are preserved.
