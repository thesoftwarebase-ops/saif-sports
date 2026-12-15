'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  Download,
  Image as ImageIcon,
  Link2,
  Loader2,
  Monitor,
  PanelTop,
  RotateCcw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react'
import { authedFetch } from '@/components/lib/authed-fetch'
import { toast } from '@/components/ui/toaster'
import { AssetImage } from '@/components/ui/asset-image'

export interface NavbarLink {
  href: string
  label: string
}

export interface NavbarConfig {
  venueName: string
  venueArea: string
  logoUrl: string
  links: NavbarLink[]
  loginLabel: string
  dashboardLabel: string
  menuOpenLabel: string
  menuCloseLabel: string
  skipLabel: string
  publicPagesLabel: string
  primaryLabel: string
  installTitle: string
  installCaption: string
}

export interface NavbarRoute {
  href: string
  label: string
}

export interface NavbarConfigCopy {
  backLabel: string
  chromeTypeLabel: string
  navbarLabel: string
  navbarBody: string
  livePageLabel: string
  navbarUnsavedLabel: string
  navbarCleanLabel: string
  navbarSaveLabel: string
  navbarSavingLabel: string
  navbarSavedTitle: string
  navbarSavedBody: string
  navbarSaveFailedLabel: string
  navbarInvalidLabel: string
  navbarDuplicateHrefLabel: string
  navbarResetLabel: string
  brandLabel: string
  brandNameLabel: string
  brandNamePlaceholder: string
  brandAreaLabel: string
  brandAreaPlaceholder: string
  logoLabel: string
  logoHint: string
  logoUploadLabel: string
  logoUploadingLabel: string
  logoReplaceLabel: string
  logoRemoveLabel: string
  logoUploadFailedLabel: string
  logoInvalidLabel: string
  logoTooLargeLabel: string
  publicLinksLabel: string
  linksBody: string
  addLinkLabel: string
  linkLabelLabel: string
  linkHrefLabel: string
  linkMoveUpLabel: string
  linkMoveDownLabel: string
  linkRemoveLabel: string
  linksAllUsedLabel: string
  ctaHeading: string
  ctaBody: string
  loginLabel: string
  dashboardLabel: string
  menuHeading: string
  menuBody: string
  menuOpenLabel: string
  menuCloseLabel: string
  publicPagesLabel: string
  skipLabel: string
  primaryLabel: string
  installHeading: string
  installBody: string
  installTitleLabel: string
  installCaptionLabel: string
  previewHeading: string
  previewBody: string
  previewDesktopLabel: string
  previewMobileLabel: string
}

const MAX_LOGO_BYTES = 5 * 1024 * 1024
const IMAGE_EXT = /\.(jpe?g|png|webp|avif|gif|svg|heic|heif|tiff?|bmp)$/i
const IMAGE_ACCEPT =
  'image/jpeg,image/png,image/webp,image/avif,image/gif,image/svg+xml,image/heic,image/heif,image/tiff,image/bmp'

const field =
  'min-h-[48px] w-full rounded-xl bg-black/30 px-3.5 text-[14px] font-bold text-white ring-1 ring-white/10 transition-all placeholder:font-normal placeholder:text-white/25 focus:bg-black/40 focus:outline-none focus:ring-2 focus:ring-red aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red'
const label = 'mb-1.5 block text-[11px] font-extrabold uppercase tracking-[0.12em] text-white/50'
const action =
  'inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-3 text-[11px] font-extrabold ring-1 transition-all active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40'

function logoSource(value: string | null | undefined) {
  return value && value.trim() ? value : '/saif-sports-logo.png'
}

async function shrinkLogo(file: File) {
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height))
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const context = canvas.getContext('2d')
    if (!context) throw new Error('canvas')
    context.drawImage(bitmap, 0, 0, width, height)
    bitmap.close()
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((next) => (next ? resolve(next) : reject(new Error('blob'))), 'image/webp', 0.9)
    })
    return { blob, name: 'brand-logo.webp' }
  } catch {
    // Browser cannot decode this format (HEIC, TIFF…): send the original
    // bytes and let sharp/ImageKit handle it.
    return { blob: file, name: file.name }
  }
}

export function NavbarConfigEditor({
  initial,
  routes,
  copy,
}: {
  initial: NavbarConfig
  routes: NavbarRoute[]
  copy: NavbarConfigCopy
}) {
  const router = useRouter()
  const fileRef = useRef<HTMLInputElement | null>(null)
  const normalizedInitial = useMemo(
    () => ({ ...initial, logoUrl: logoSource(initial.logoUrl) }),
    [initial],
  )

  const [draft, setDraft] = useState<NavbarConfig>(normalizedInitial)
  const [saved, setSaved] = useState<NavbarConfig>(normalizedInitial)
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [logoError, setLogoError] = useState('')
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  const dirty = JSON.stringify(draft) !== JSON.stringify(saved)

  const usedHrefs = useMemo(() => new Set(draft.links.map((link) => link.href)), [draft.links])
  const firstFreeRoute = routes.find((route) => !usedHrefs.has(route.href)) ?? null

  const update = <K extends keyof NavbarConfig>(key: K, value: NavbarConfig[K]) => {
    setDraft((current) => ({ ...current, [key]: value }))
    setError('')
  }

  const updateLink = (index: number, patch: Partial<NavbarLink>) => {
    setDraft((current) => ({
      ...current,
      links: current.links.map((link, linkIndex) => (linkIndex === index ? { ...link, ...patch } : link)),
    }))
    setError('')
  }

  const addLink = () => {
    if (!firstFreeRoute) return
    setDraft((current) => ({
      ...current,
      links: [...current.links, { href: firstFreeRoute.href, label: firstFreeRoute.label }],
    }))
    setError('')
  }

  const removeLink = (index: number) => {
    if (draft.links.length <= 1) return
    setDraft((current) => ({ ...current, links: current.links.filter((_, linkIndex) => linkIndex !== index) }))
    setError('')
  }

  const moveLink = (index: number, direction: -1 | 1) => {
    const target = index + direction
    if (target < 0 || target >= draft.links.length) return
    setDraft((current) => {
      const links = [...current.links]
      const first = links[index]
      const second = links[target]
      if (!first || !second) return current
      links[index] = second
      links[target] = first
      return { ...current, links }
    })
    setError('')
  }

  const pickLogo = async (file: File | undefined) => {
    if (!file || uploading || busy) return
    setLogoError('')
    if (!file.type.startsWith('image/') && !IMAGE_EXT.test(file.name)) {
      setLogoError(copy.logoInvalidLabel)
      return
    }
    if (file.size > MAX_LOGO_BYTES) {
      setLogoError(copy.logoTooLargeLabel)
      return
    }

    const localPreview = URL.createObjectURL(file)
    setPreviewUrl(localPreview)
    setUploading(true)
    try {
      const shrunk = await shrinkLogo(file)
      const form = new FormData()
      form.append('file', shrunk.blob, shrunk.name)
      form.append('kind', 'brand-logo')
      const res = await authedFetch('/api/super-admin/uploads', {
        method: 'POST',
        body: form,
        session: true,
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || typeof data?.url !== 'string') {
        setLogoError(
          data?.code === 'too-large'
            ? copy.logoTooLargeLabel
            : data?.code === 'invalid'
              ? copy.logoInvalidLabel
              : copy.logoUploadFailedLabel,
        )
        setPreviewUrl(null)
        return
      }
      setDraft((current) => ({ ...current, logoUrl: data.url }))
      setPreviewUrl(null)
      setError('')
    } catch {
      setLogoError(copy.logoUploadFailedLabel)
      setPreviewUrl(null)
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const save = async (event: FormEvent) => {
    event.preventDefault()
    if (busy || uploading) return
    const links = draft.links.map((link) => ({ href: link.href.trim(), label: link.label.trim() }))
    const duplicate = new Set(links.map((link) => link.href)).size !== links.length
    if (
      !draft.venueName.trim() ||
      !links.length ||
      duplicate ||
      links.some((link) => !link.label || !link.href)
    ) {
      setError(duplicate ? copy.navbarDuplicateHrefLabel : copy.navbarInvalidLabel)
      return
    }

    const payload: NavbarConfig = {
      ...draft,
      venueName: draft.venueName.trim(),
      venueArea: draft.venueArea.trim(),
      logoUrl: logoSource(draft.logoUrl),
      links,
      loginLabel: draft.loginLabel.trim(),
      dashboardLabel: draft.dashboardLabel.trim(),
      menuOpenLabel: draft.menuOpenLabel.trim(),
      menuCloseLabel: draft.menuCloseLabel.trim(),
      skipLabel: draft.skipLabel.trim(),
      publicPagesLabel: draft.publicPagesLabel.trim(),
      primaryLabel: draft.primaryLabel.trim(),
      installTitle: draft.installTitle.trim(),
      installCaption: draft.installCaption.trim(),
    }

    setBusy(true)
    setError('')
    try {
      const res = await authedFetch('/api/super-admin/site-config/navbar', {
        method: 'PATCH',
        session: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        setError(data?.code === 'invalid' ? copy.navbarInvalidLabel : copy.navbarSaveFailedLabel)
        return
      }
      setDraft(payload)
      setSaved(payload)
      toast.show({ title: copy.navbarSavedTitle, body: copy.navbarSavedBody, tone: 'success' })
      router.refresh()
    } catch {
      setError(copy.navbarSaveFailedLabel)
    } finally {
      setBusy(false)
    }
  }

  const reset = () => {
    setDraft(saved)
    setError('')
    setLogoError('')
    setPreviewUrl(null)
  }

  const logo = logoSource(previewUrl ?? draft.logoUrl)

  return (
    <div className="space-y-5">
      <Link
        href="/super-admin/site-config"
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-2 text-[12px] font-extrabold text-white/45 transition-colors hover:text-white"
      >
        <ArrowLeft aria-hidden className="h-4 w-4" />
        {copy.backLabel}
      </Link>

      <section className="relative overflow-hidden rounded-[28px] border border-white/[0.08] bg-gradient-to-br from-white/[0.05] via-white/[0.02] to-emerald-400/[0.06] p-5 ring-1 ring-white/[0.03] md:p-7">
        <span
          aria-hidden
          className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-[radial-gradient(closest-side,rgba(16,185,129,0.2),transparent)] blur-2xl"
        />
        <div className="relative flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-400/15 text-emerald-100 ring-1 ring-emerald-400/30">
              <PanelTop aria-hidden className="h-6 w-6" />
            </span>
            <div className="min-w-0">
              <p className="text-[9px] font-extrabold uppercase tracking-[0.18em] text-emerald-200/60">
                {copy.chromeTypeLabel}
              </p>
              <h1 className="mt-0.5 text-2xl font-black tracking-tight text-white md:text-3xl">{copy.navbarLabel}</h1>
              <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-white/55">{copy.navbarBody}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {dirty && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/10 px-3 py-1.5 text-[9px] font-extrabold uppercase tracking-[0.1em] text-amber-200/75 ring-1 ring-amber-400/25">
                <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-amber-300" />
                {copy.navbarUnsavedLabel}
              </span>
            )}
            <a
              href="/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-white/[0.05] px-3.5 text-[11px] font-extrabold text-white/65 ring-1 ring-white/10 transition-all hover:bg-white/[0.08] hover:text-white"
            >
              {copy.livePageLabel}
              <ArrowUpRight aria-hidden className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </section>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)] xl:items-start">
        <form onSubmit={save} noValidate className="space-y-5">
          <section className="rounded-[26px] border border-white/[0.08] bg-white/[0.02] p-5 ring-1 ring-white/[0.03] md:p-6">
            <div className="flex items-center gap-2">
              <ImageIcon aria-hidden className="h-4 w-4 text-emerald-200/70" />
              <h2 className="text-lg font-extrabold tracking-tight text-white">{copy.brandLabel}</h2>
            </div>

            <div className="mt-4 flex flex-col gap-4 sm:flex-row">
              <div className="shrink-0">
                <div className="relative h-28 w-28 overflow-hidden rounded-full bg-white p-2 ring-2 ring-emerald-400/30">
                  <AssetImage
                    src={logo}
                    alt={draft.venueName || copy.brandNamePlaceholder}
                    baseWidth={224}
                    quality={85}
                    className="h-full w-full rounded-full object-contain"
                  />
                  {uploading && (
                    <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/55">
                      <Loader2 aria-hidden className="h-6 w-6 animate-spin text-white" />
                    </span>
                  )}
                </div>
                <input
                  ref={fileRef}
                  type="file"
                  accept={IMAGE_ACCEPT}
                  className="sr-only"
                  onChange={(event) => pickLogo(event.target.files?.[0])}
                />
                <div className="mt-2 flex flex-wrap justify-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    disabled={uploading || busy}
                    className={`${action} bg-emerald-400/15 text-emerald-100 ring-emerald-400/30 hover:bg-emerald-400/20`}
                  >
                    <Upload aria-hidden className="h-3.5 w-3.5" />
                    {uploading ? copy.logoUploadingLabel : draft.logoUrl === '/saif-sports-logo.png' ? copy.logoUploadLabel : copy.logoReplaceLabel}
                  </button>
                  {draft.logoUrl !== '/saif-sports-logo.png' && (
                    <button
                      type="button"
                      onClick={() => {
                        setDraft((current) => ({ ...current, logoUrl: '/saif-sports-logo.png' }))
                        setPreviewUrl(null)
                        setLogoError('')
                      }}
                      disabled={uploading || busy}
                      className={`${action} text-white/55 ring-white/10 hover:bg-white/[0.05] hover:text-white`}
                    >
                      {copy.logoRemoveLabel}
                    </button>
                  )}
                </div>
              </div>

              <div className="min-w-0 flex-1">
                <label className="block">
                  <span className={label}>{copy.brandNameLabel}</span>
                  <input
                    value={draft.venueName}
                    onChange={(event) => update('venueName', event.target.value)}
                    placeholder={copy.brandNamePlaceholder}
                    className={field}
                  />
                </label>
                <label className="mt-3 block">
                  <span className={label}>{copy.brandAreaLabel}</span>
                  <input
                    value={draft.venueArea}
                    onChange={(event) => update('venueArea', event.target.value)}
                    placeholder={copy.brandAreaPlaceholder}
                    className={field}
                  />
                </label>
                <p className="mt-2 text-[10px] font-semibold leading-relaxed text-white/35">{copy.logoHint}</p>
                {logoError && (
                  <p role="alert" className="mt-2 rounded-xl bg-red/10 px-3 py-2 text-[11px] font-bold text-red-200 ring-1 ring-red/30">
                    {logoError}
                  </p>
                )}
              </div>
            </div>
          </section>

          <section className="rounded-[26px] border border-white/[0.08] bg-white/[0.02] p-5 ring-1 ring-white/[0.03] md:p-6">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <Link2 aria-hidden className="h-4 w-4 text-emerald-200/70" />
                  <h2 className="text-lg font-extrabold tracking-tight text-white">{copy.publicLinksLabel}</h2>
                </div>
                <p className="mt-1 text-[12px] font-semibold leading-relaxed text-white/45">{copy.linksBody}</p>
              </div>
              <button
                type="button"
                onClick={addLink}
                disabled={!firstFreeRoute || busy}
                className={`${action} bg-emerald-400/15 text-emerald-100 ring-emerald-400/30 hover:bg-emerald-400/20`}
              >
                <Link2 aria-hidden className="h-3.5 w-3.5" />
                {copy.addLinkLabel}
              </button>
            </div>

            <ol className="mt-4 grid gap-2">
              {draft.links.map((link, index) => {
                const options = routes.filter(
                  (route) => route.href === link.href || !usedHrefs.has(route.href),
                )
                if (!routes.some((route) => route.href === link.href)) {
                  options.unshift({ href: link.href, label: link.href })
                }
                return (
                  <li key={`${link.href}-${index}`} className="rounded-2xl bg-black/20 p-3 ring-1 ring-white/[0.06]">
                    <div className="flex flex-wrap items-end gap-2">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.04] text-[10px] font-black tabular-nums text-white/30 ring-1 ring-white/10">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <label className="min-w-[140px] flex-1">
                        <span className="mb-1 block text-[9px] font-extrabold uppercase tracking-[0.1em] text-white/30">
                          {copy.linkLabelLabel}
                        </span>
                        <input
                          value={link.label}
                          onChange={(event) => updateLink(index, { label: event.target.value })}
                          className={`${field} min-h-[42px]`}
                        />
                      </label>
                      <label className="min-w-[130px] flex-1">
                        <span className="mb-1 block text-[9px] font-extrabold uppercase tracking-[0.1em] text-white/30">
                          {copy.linkHrefLabel}
                        </span>
                        <select
                          value={link.href}
                          onChange={(event) => updateLink(index, { href: event.target.value })}
                          className={`${field} min-h-[42px]`}
                        >
                          {options.map((route) => (
                            <option key={route.href} value={route.href} className="bg-input">
                              {route.label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => moveLink(index, -1)}
                          disabled={index === 0 || busy}
                          aria-label={copy.linkMoveUpLabel}
                          className={`${action} h-10 w-10 px-0 text-white/55 ring-white/10 hover:bg-white/[0.05] hover:text-white`}
                        >
                          <ArrowUp aria-hidden className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveLink(index, 1)}
                          disabled={index === draft.links.length - 1 || busy}
                          aria-label={copy.linkMoveDownLabel}
                          className={`${action} h-10 w-10 px-0 text-white/55 ring-white/10 hover:bg-white/[0.05] hover:text-white`}
                        >
                          <ArrowDown aria-hidden className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeLink(index)}
                          disabled={draft.links.length <= 1 || busy}
                          aria-label={copy.linkRemoveLabel}
                          className={`${action} h-10 w-10 px-0 text-red-200/75 ring-red/25 hover:bg-red-500/10 hover:text-red-200`}
                        >
                          <Trash2 aria-hidden className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </li>
                )
              })}
            </ol>
            {!firstFreeRoute && (
              <p className="mt-2 text-[10px] font-semibold text-white/30">{copy.linksAllUsedLabel}</p>
            )}
          </section>

          <div className="grid gap-5 lg:grid-cols-2">
            <section className="rounded-[26px] border border-white/[0.08] bg-white/[0.02] p-5 ring-1 ring-white/[0.03]">
              <h2 className="text-lg font-extrabold tracking-tight text-white">{copy.ctaHeading}</h2>
              <p className="mt-1 text-[12px] font-semibold text-white/45">{copy.ctaBody}</p>
              <div className="mt-4 grid gap-3">
                <label className="block">
                  <span className={label}>{copy.loginLabel}</span>
                  <input value={draft.loginLabel} onChange={(event) => update('loginLabel', event.target.value)} className={field} />
                </label>
                <label className="block">
                  <span className={label}>{copy.dashboardLabel}</span>
                  <input
                    value={draft.dashboardLabel}
                    onChange={(event) => update('dashboardLabel', event.target.value)}
                    className={field}
                  />
                </label>
              </div>
            </section>

            <section className="rounded-[26px] border border-white/[0.08] bg-white/[0.02] p-5 ring-1 ring-white/[0.03]">
              <h2 className="text-lg font-extrabold tracking-tight text-white">{copy.menuHeading}</h2>
              <p className="mt-1 text-[12px] font-semibold text-white/45">{copy.menuBody}</p>
              <div className="mt-4 grid gap-3">
                <label className="block">
                  <span className={label}>{copy.menuOpenLabel}</span>
                  <input
                    value={draft.menuOpenLabel}
                    onChange={(event) => update('menuOpenLabel', event.target.value)}
                    className={field}
                  />
                </label>
                <label className="block">
                  <span className={label}>{copy.menuCloseLabel}</span>
                  <input
                    value={draft.menuCloseLabel}
                    onChange={(event) => update('menuCloseLabel', event.target.value)}
                    className={field}
                  />
                </label>
                <label className="block">
                  <span className={label}>{copy.publicPagesLabel}</span>
                  <input
                    value={draft.publicPagesLabel}
                    onChange={(event) => update('publicPagesLabel', event.target.value)}
                    className={field}
                  />
                </label>
                <label className="block">
                  <span className={label}>{copy.skipLabel}</span>
                  <input
                    value={draft.skipLabel}
                    onChange={(event) => update('skipLabel', event.target.value)}
                    className={field}
                  />
                </label>
                <label className="block">
                  <span className={label}>{copy.primaryLabel}</span>
                  <input
                    value={draft.primaryLabel}
                    onChange={(event) => update('primaryLabel', event.target.value)}
                    className={field}
                  />
                </label>
              </div>
            </section>
          </div>

          <section className="rounded-[26px] border border-white/[0.08] bg-white/[0.02] p-5 ring-1 ring-white/[0.03] md:p-6">
            <div className="flex items-center gap-2">
              <Download aria-hidden className="h-4 w-4 text-emerald-200/70" />
              <h2 className="text-lg font-extrabold tracking-tight text-white">{copy.installHeading}</h2>
            </div>
            <p className="mt-1 text-[12px] font-semibold text-white/45">{copy.installBody}</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className={label}>{copy.installTitleLabel}</span>
                <input
                  value={draft.installTitle}
                  onChange={(event) => update('installTitle', event.target.value)}
                  className={field}
                />
              </label>
              <label className="block">
                <span className={label}>{copy.installCaptionLabel}</span>
                <input
                  value={draft.installCaption}
                  onChange={(event) => update('installCaption', event.target.value)}
                  className={field}
                />
              </label>
            </div>
          </section>

          {error && (
            <p role="alert" className="rounded-2xl bg-red/10 px-4 py-3 text-[12px] font-bold text-red-200 ring-1 ring-red/30">
              {error}
            </p>
          )}

          <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-[22px] border border-white/10 bg-elevated/95 p-3 shadow-[0_18px_60px_rgba(0,0,0,0.55)] ring-1 ring-white/[0.04] backdrop-blur">
            <p className="px-1 text-[10px] font-extrabold uppercase tracking-[0.1em] text-white/35">
              {dirty ? copy.navbarUnsavedLabel : copy.navbarCleanLabel}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={reset}
                disabled={!dirty || busy}
                className={`${action} text-white/60 ring-white/10 hover:bg-white/[0.05] hover:text-white`}
              >
                <RotateCcw aria-hidden className="h-3.5 w-3.5" />
                {copy.navbarResetLabel}
              </button>
              <button
                type="submit"
                disabled={!dirty || busy || uploading}
                className={`${action} bg-red text-white ring-red/40 hover:brightness-110`}
              >
                {busy ? <Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin" /> : <Save aria-hidden className="h-3.5 w-3.5" />}
                {busy ? copy.navbarSavingLabel : copy.navbarSaveLabel}
              </button>
            </div>
          </div>
        </form>

        <aside className="space-y-5 xl:sticky xl:top-6">
          <section className="overflow-hidden rounded-[26px] border border-white/[0.08] bg-white/[0.02] p-5 ring-1 ring-white/[0.03] md:p-6">
            <div className="flex items-center gap-2">
              <Monitor aria-hidden className="h-4 w-4 text-emerald-200/70" />
              <div>
                <h2 className="text-lg font-extrabold tracking-tight text-white">{copy.previewHeading}</h2>
                <p className="mt-0.5 text-[11px] font-semibold text-white/40">{copy.previewBody}</p>
              </div>
            </div>

            <div className="mt-4">
              <p className="mb-2 text-[9px] font-extrabold uppercase tracking-[0.12em] text-white/30">{copy.previewDesktopLabel}</p>
              <div data-keep-dark className="rounded-2xl bg-canvas p-3 ring-1 ring-white/10">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white p-0.5 ring-1 ring-red/40">
                    <AssetImage
                      src={logo}
                      alt=""
                      aria-hidden
                      baseWidth={96}
                      quality={85}
                      className="h-full w-full rounded-full object-contain"
                    />
                  </span>
                  <div className="order-3 flex w-full flex-wrap items-center justify-center gap-x-3 gap-y-1.5 border-t border-white/[0.06] pt-2 sm:order-none sm:ml-auto sm:w-auto sm:justify-end sm:border-0 sm:pt-0">
                    {draft.links
                      .filter((link) => link.href !== '/')
                      .map((link) => (
                        <span key={link.href} className="whitespace-nowrap text-[9px] font-bold text-white/50">
                          {link.label}
                        </span>
                      ))}
                    <span className="whitespace-nowrap rounded-full bg-red px-2.5 py-1 text-[8px] font-extrabold text-white">
                      {draft.loginLabel}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-4">
              <p className="mb-2 text-[9px] font-extrabold uppercase tracking-[0.12em] text-white/30">{copy.previewMobileLabel}</p>
              <div data-keep-dark className="mx-auto max-w-[250px] rounded-[22px] bg-canvas p-3 ring-1 ring-white/10">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white p-0.5 ring-1 ring-red/40">
                    <AssetImage
                      src={logo}
                      alt=""
                      aria-hidden
                      baseWidth={96}
                      quality={85}
                      className="h-full w-full rounded-full object-contain"
                    />
                  </span>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/[0.07] text-[10px] font-bold text-white/60 ring-1 ring-white/10">
                    ☰
                  </span>
                </div>
                <div className="mt-3 space-y-1.5">
                  {draft.links.map((link) => (
                    <div
                      key={link.href}
                      className="flex items-center justify-between rounded-lg bg-white/[0.04] px-2 py-1.5 text-[8px] font-bold text-white/60"
                    >
                      {link.label}
                      <ArrowUpRight aria-hidden className="h-2.5 w-2.5 text-white/25" />
                    </div>
                  ))}
                </div>
                <div className="mt-3 rounded-xl bg-white/[0.04] p-2 ring-1 ring-white/10">
                  <p className="text-[8px] font-extrabold text-white/65">{draft.installTitle}</p>
                  <p className="mt-0.5 text-[7px] font-semibold text-white/30">{draft.installCaption}</p>
                </div>
                <div className="mt-2 rounded-full bg-red py-1.5 text-center text-[8px] font-extrabold text-white">
                  {draft.loginLabel}
                </div>
              </div>
            </div>
          </section>
        </aside>
      </div>
    </div>
  )
}
