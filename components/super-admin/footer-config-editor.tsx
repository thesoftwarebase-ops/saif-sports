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
  Image as ImageIcon,
  Link2,
  Loader2,
  MapPin,
  Navigation,
  PanelBottom,
  RotateCcw,
  Save,
  Share2,
  Trash2,
  Upload,
} from 'lucide-react'
import { authedFetch } from '@/components/lib/authed-fetch'
import { SOCIAL_ICONS } from '@/components/ui/brand-glyphs'
import { toast } from '@/components/ui/toaster'
import { AssetImage } from '@/components/ui/asset-image'

export type FooterSocialId = 'instagram' | 'youtube' | 'facebook'

export interface FooterLink {
  href: string
  label: string
}

export interface FooterSocial {
  id: FooterSocialId
  label: string
  href: string
}

export interface FooterConfig {
  venueName: string
  venueArea: string
  logoUrl: string
  links: FooterLink[]
  linksHeading: string
  contactHeading: string
  socialHeading: string
  directionsLabel: string
  rightsLabel: string
  address: string
  socials: FooterSocial[]
}

export interface FooterConfigCopy {
  backLabel: string
  chromeTypeLabel: string
  footerLabel: string
  footerBody: string
  livePageLabel: string
  footerUnsavedLabel: string
  footerCleanLabel: string
  footerResetLabel: string
  footerSaveLabel: string
  footerSavingLabel: string
  footerSavedTitle: string
  footerSavedBody: string
  footerSaveFailedLabel: string
  footerInvalidLabel: string
  footerDuplicateSocialLabel: string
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
  footerBrandSharedLabel: string
  publicLinksLabel: string
  linksBody: string
  footerLinksSharedLabel: string
  addLinkLabel: string
  linkLabelLabel: string
  linkHrefLabel: string
  linkMoveUpLabel: string
  linkMoveDownLabel: string
  linkRemoveLabel: string
  linksAllUsedLabel: string
  headingsLabel: string
  footerHeadingsBody: string
  linksHeadingLabel: string
  contactHeadingLabel: string
  socialHeadingLabel: string
  directionsLabelLabel: string
  rightsLineLabel: string
  addressLabel: string
  footerAddressBody: string
  socialsLabel: string
  footerSocialsBody: string
  socialNetworkLabel: string
  socialUrlLabel: string
  addSocialLabel: string
  removeSocialLabel: string
  socialsAllUsedLabel: string
  instagramLabel: string
  youtubeLabel: string
  facebookLabel: string
  footerPreviewLabel: string
  previewHeading: string
  previewBody: string
}

const MAX_LOGO_BYTES = 5 * 1024 * 1024
const IMAGE_EXT = /\.(jpe?g|png|webp|avif|gif|svg|heic|heif|tiff?|bmp)$/i
const IMAGE_ACCEPT =
  'image/jpeg,image/png,image/webp,image/avif,image/gif,image/svg+xml,image/heic,image/heif,image/tiff,image/bmp'
const SOCIAL_IDS: FooterSocialId[] = ['instagram', 'youtube', 'facebook']

const field =
  'min-h-[48px] w-full rounded-xl bg-black/30 px-3.5 text-[14px] font-bold text-white ring-1 ring-white/10 transition-all placeholder:font-normal placeholder:text-white/25 focus:bg-black/40 focus:outline-none focus:ring-2 focus:ring-red aria-[invalid=true]:ring-2 aria-[invalid=true]:ring-red'
const label = 'mb-1.5 block text-[11px] font-extrabold uppercase tracking-[0.12em] text-white/50'
const action =
  'inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-3 text-[11px] font-extrabold ring-1 transition-all active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40'

function logoSource(value: string | null | undefined) {
  return value && value.trim() ? value : '/saif-sports-logo.png'
}

function validSocialUrl(value: string) {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}

async function shrinkLogo(file: File) {
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, 512 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('canvas')
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((next) => (next ? resolve(next) : reject(new Error('blob'))), 'image/webp', 0.9)
    })
    return { blob, name: 'footer-logo.webp' }
  } catch {
    // Browser cannot decode this format (HEIC, TIFF…): send the original
    // bytes and let sharp/ImageKit handle it.
    return { blob: file, name: file.name }
  }
}

export function FooterConfigEditor({
  initial,
  routes,
  copy,
}: {
  initial: FooterConfig
  routes: Array<{ href: string; label: string }>
  copy: FooterConfigCopy
}) {
  const router = useRouter()
  const fileRef = useRef<HTMLInputElement | null>(null)
  const normalizedInitial = useMemo(
    () => ({ ...initial, logoUrl: logoSource(initial.logoUrl) }),
    [initial],
  )
  const [draft, setDraft] = useState<FooterConfig>(normalizedInitial)
  const [saved, setSaved] = useState<FooterConfig>(normalizedInitial)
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
  const usedSocials = useMemo(() => new Set(draft.socials.map((social) => social.id)), [draft.socials])
  const firstFreeSocial = SOCIAL_IDS.find((id) => !usedSocials.has(id)) ?? null

  const update = <K extends keyof FooterConfig>(key: K, value: FooterConfig[K]) => {
    setDraft((current) => ({ ...current, [key]: value }))
    setError('')
  }

  const updateLink = (index: number, patch: Partial<FooterLink>) => {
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
    setDraft((current) => ({ ...current, links: current.links.filter((_, i) => i !== index) }))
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

  const socialLabel = (id: FooterSocialId) =>
    id === 'instagram' ? copy.instagramLabel : id === 'youtube' ? copy.youtubeLabel : copy.facebookLabel

  const updateSocial = (index: number, patch: Partial<FooterSocial>) => {
    setDraft((current) => ({
      ...current,
      socials: current.socials.map((social, socialIndex) =>
        socialIndex === index ? { ...social, ...patch } : social,
      ),
    }))
    setError('')
  }
  const addSocial = () => {
    if (!firstFreeSocial) return
    setDraft((current) => ({
      ...current,
      socials: [...current.socials, { id: firstFreeSocial, label: socialLabel(firstFreeSocial), href: '' }],
    }))
    setError('')
  }
  const removeSocial = (index: number) => {
    if (draft.socials.length <= 1) return
    setDraft((current) => ({ ...current, socials: current.socials.filter((_, i) => i !== index) }))
    setError('')
  }
  const moveSocial = (index: number, direction: -1 | 1) => {
    const target = index + direction
    if (target < 0 || target >= draft.socials.length) return
    setDraft((current) => {
      const socials = [...current.socials]
      const first = socials[index]
      const second = socials[target]
      if (!first || !second) return current
      socials[index] = second
      socials[target] = first
      return { ...current, socials }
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
    const socials = draft.socials.map((social) => ({
      id: social.id,
      label: social.label.trim(),
      href: social.href.trim(),
    }))
    const duplicateLink = new Set(links.map((link) => link.href)).size !== links.length
    const duplicateSocial = new Set(socials.map((social) => social.id)).size !== socials.length
    const invalid =
      !draft.venueName.trim() ||
      !links.length ||
      duplicateLink ||
      links.some((link) => !link.href || !link.label) ||
      !socials.length ||
      duplicateSocial ||
      socials.some((social) => !social.label || !validSocialUrl(social.href)) ||
      !draft.linksHeading.trim() ||
      !draft.contactHeading.trim() ||
      !draft.socialHeading.trim() ||
      !draft.directionsLabel.trim() ||
      !draft.rightsLabel.trim() ||
      !draft.address.trim()
    if (invalid) {
      setError(duplicateSocial ? copy.footerDuplicateSocialLabel : copy.footerInvalidLabel)
      return
    }

    const payload: FooterConfig = {
      ...draft,
      venueName: draft.venueName.trim(),
      venueArea: draft.venueArea.trim(),
      logoUrl: logoSource(draft.logoUrl),
      links,
      linksHeading: draft.linksHeading.trim(),
      contactHeading: draft.contactHeading.trim(),
      socialHeading: draft.socialHeading.trim(),
      directionsLabel: draft.directionsLabel.trim(),
      rightsLabel: draft.rightsLabel.trim(),
      address: draft.address.trim(),
      socials,
    }

    setBusy(true)
    setError('')
    try {
      const res = await authedFetch('/api/super-admin/site-config/footer', {
        method: 'PATCH',
        session: true,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        setError(data?.code === 'invalid' ? copy.footerInvalidLabel : copy.footerSaveFailedLabel)
        return
      }
      setDraft(payload)
      setSaved(payload)
      toast.show({ title: copy.footerSavedTitle, body: copy.footerSavedBody, tone: 'success' })
      router.refresh()
    } catch {
      setError(copy.footerSaveFailedLabel)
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
  const previewBrand = draft.venueName || copy.brandNamePlaceholder
  const [street, ...locality] = (draft.address || copy.addressLabel).split(',').map((part) => part.trim())
  const mapsHref = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(draft.address || copy.addressLabel)}`

  return (
    <div className="space-y-5">
      <Link
        href="/super-admin/site-config"
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-2 text-[12px] font-extrabold text-white/45 transition-colors hover:text-white"
      >
        <ArrowLeft aria-hidden className="h-4 w-4" />
        {copy.backLabel}
      </Link>

      <section className="relative overflow-hidden rounded-[28px] border border-white/[0.08] bg-gradient-to-br from-white/[0.05] via-white/[0.02] to-sky-400/[0.06] p-5 ring-1 ring-white/[0.03] md:p-7">
        <span
          aria-hidden
          className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-[radial-gradient(closest-side,rgba(56,189,248,0.2),transparent)] blur-2xl"
        />
        <div className="relative flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-sky-400/15 text-sky-100 ring-1 ring-sky-400/30">
              <PanelBottom aria-hidden className="h-6 w-6" />
            </span>
            <div className="min-w-0">
              <p className="text-[9px] font-extrabold uppercase tracking-[0.18em] text-sky-200/60">{copy.chromeTypeLabel}</p>
              <h1 className="mt-0.5 text-2xl font-black tracking-tight text-white md:text-3xl">{copy.footerLabel}</h1>
              <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-white/55">{copy.footerBody}</p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {dirty && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/10 px-3 py-1.5 text-[9px] font-extrabold uppercase tracking-[0.1em] text-amber-200/75 ring-1 ring-amber-400/25">
                <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-amber-300" />
                {copy.footerUnsavedLabel}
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
              <ImageIcon aria-hidden className="h-4 w-4 text-sky-200/70" />
              <h2 className="text-lg font-extrabold tracking-tight text-white">{copy.brandLabel}</h2>
            </div>
            <p className="mt-1 text-[12px] font-semibold text-white/45">{copy.footerBrandSharedLabel}</p>

            <div className="mt-4 flex flex-col gap-4 sm:flex-row">
              <div className="shrink-0">
                <div className="relative h-28 w-28 overflow-hidden rounded-full bg-white p-2 ring-2 ring-sky-400/30">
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
                    className={`${action} bg-sky-400/15 text-sky-100 ring-sky-400/30 hover:bg-sky-400/20`}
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
                  <Link2 aria-hidden className="h-4 w-4 text-sky-200/70" />
                  <h2 className="text-lg font-extrabold tracking-tight text-white">{copy.publicLinksLabel}</h2>
                </div>
                <p className="mt-1 text-[12px] font-semibold leading-relaxed text-white/45">{copy.linksBody}</p>
                <p className="mt-0.5 text-[10px] font-semibold text-sky-200/45">{copy.footerLinksSharedLabel}</p>
              </div>
              <button
                type="button"
                onClick={addLink}
                disabled={!firstFreeRoute || busy}
                className={`${action} bg-sky-400/15 text-sky-100 ring-sky-400/30 hover:bg-sky-400/20`}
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
            {!firstFreeRoute && <p className="mt-2 text-[10px] font-semibold text-white/30">{copy.linksAllUsedLabel}</p>}
          </section>

          <section className="rounded-[26px] border border-white/[0.08] bg-white/[0.02] p-5 ring-1 ring-white/[0.03] md:p-6">
            <h2 className="text-lg font-extrabold tracking-tight text-white">{copy.headingsLabel}</h2>
            <p className="mt-1 text-[12px] font-semibold text-white/45">{copy.footerHeadingsBody}</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className={label}>{copy.linksHeadingLabel}</span>
                <input value={draft.linksHeading} onChange={(event) => update('linksHeading', event.target.value)} className={field} />
              </label>
              <label className="block">
                <span className={label}>{copy.contactHeadingLabel}</span>
                <input
                  value={draft.contactHeading}
                  onChange={(event) => update('contactHeading', event.target.value)}
                  className={field}
                />
              </label>
              <label className="block">
                <span className={label}>{copy.socialHeadingLabel}</span>
                <input
                  value={draft.socialHeading}
                  onChange={(event) => update('socialHeading', event.target.value)}
                  className={field}
                />
              </label>
              <label className="block">
                <span className={label}>{copy.directionsLabelLabel}</span>
                <input
                  value={draft.directionsLabel}
                  onChange={(event) => update('directionsLabel', event.target.value)}
                  className={field}
                />
              </label>
              <label className="block sm:col-span-2">
                <span className={label}>{copy.rightsLineLabel}</span>
                <input
                  value={draft.rightsLabel}
                  onChange={(event) => update('rightsLabel', event.target.value)}
                  className={field}
                />
              </label>
            </div>
          </section>

          <section className="rounded-[26px] border border-white/[0.08] bg-white/[0.02] p-5 ring-1 ring-white/[0.03] md:p-6">
            <div className="flex items-center gap-2">
              <MapPin aria-hidden className="h-4 w-4 text-sky-200/70" />
              <h2 className="text-lg font-extrabold tracking-tight text-white">{copy.addressLabel}</h2>
            </div>
            <p className="mt-1 text-[12px] font-semibold text-white/45">{copy.footerAddressBody}</p>
            <label className="mt-4 block">
              <span className={label}>{copy.addressLabel}</span>
              <textarea
                value={draft.address}
                onChange={(event) => update('address', event.target.value)}
                rows={3}
                className={`${field} min-h-[96px] resize-y py-3`}
              />
            </label>
          </section>

          <section className="rounded-[26px] border border-white/[0.08] bg-white/[0.02] p-5 ring-1 ring-white/[0.03] md:p-6">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <Share2 aria-hidden className="h-4 w-4 text-sky-200/70" />
                  <h2 className="text-lg font-extrabold tracking-tight text-white">{copy.socialsLabel}</h2>
                </div>
                <p className="mt-1 text-[12px] font-semibold text-white/45">{copy.footerSocialsBody}</p>
              </div>
              <button
                type="button"
                onClick={addSocial}
                disabled={!firstFreeSocial || busy}
                className={`${action} bg-sky-400/15 text-sky-100 ring-sky-400/30 hover:bg-sky-400/20`}
              >
                <Share2 aria-hidden className="h-3.5 w-3.5" />
                {copy.addSocialLabel}
              </button>
            </div>

            <ol className="mt-4 grid gap-2">
              {draft.socials.map((social, index) => {
                const options = SOCIAL_IDS.filter((id) => id === social.id || !usedSocials.has(id))
                return (
                  <li key={`${social.id}-${index}`} className="rounded-2xl bg-black/20 p-3 ring-1 ring-white/[0.06]">
                    <div className="flex flex-wrap items-end gap-2">
                      <label className="min-w-[120px]">
                        <span className="mb-1 block text-[9px] font-extrabold uppercase tracking-[0.1em] text-white/30">
                          {copy.socialNetworkLabel}
                        </span>
                        <select
                          value={social.id}
                          onChange={(event) => {
                            const id = event.target.value as FooterSocialId
                            updateSocial(index, { id, label: socialLabel(id) })
                          }}
                          className={`${field} min-h-[42px]`}
                        >
                          {options.map((id) => (
                            <option key={id} value={id} className="bg-input">
                              {socialLabel(id)}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="min-w-[120px] flex-1">
                        <span className="mb-1 block text-[9px] font-extrabold uppercase tracking-[0.1em] text-white/30">
                          {copy.linkLabelLabel}
                        </span>
                        <input
                          value={social.label}
                          onChange={(event) => updateSocial(index, { label: event.target.value })}
                          className={`${field} min-h-[42px]`}
                        />
                      </label>
                      <label className="min-w-[180px] flex-[2]">
                        <span className="mb-1 block text-[9px] font-extrabold uppercase tracking-[0.1em] text-white/30">
                          {copy.socialUrlLabel}
                        </span>
                        <input
                          type="url"
                          value={social.href}
                          onChange={(event) => updateSocial(index, { href: event.target.value })}
                          placeholder="https://"
                          className={`${field} min-h-[42px]`}
                        />
                      </label>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => moveSocial(index, -1)}
                          disabled={index === 0 || busy}
                          aria-label={copy.linkMoveUpLabel}
                          className={`${action} h-10 w-10 px-0 text-white/55 ring-white/10 hover:bg-white/[0.05] hover:text-white`}
                        >
                          <ArrowUp aria-hidden className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveSocial(index, 1)}
                          disabled={index === draft.socials.length - 1 || busy}
                          aria-label={copy.linkMoveDownLabel}
                          className={`${action} h-10 w-10 px-0 text-white/55 ring-white/10 hover:bg-white/[0.05] hover:text-white`}
                        >
                          <ArrowDown aria-hidden className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeSocial(index)}
                          disabled={draft.socials.length <= 1 || busy}
                          aria-label={copy.removeSocialLabel}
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
            {!firstFreeSocial && <p className="mt-2 text-[10px] font-semibold text-white/30">{copy.socialsAllUsedLabel}</p>}
          </section>

          {error && (
            <p role="alert" className="rounded-2xl bg-red/10 px-4 py-3 text-[12px] font-bold text-red-200 ring-1 ring-red/30">
              {error}
            </p>
          )}

          <div className="sticky bottom-4 z-20 flex flex-wrap items-center justify-between gap-3 rounded-[22px] border border-white/10 bg-elevated/95 p-3 shadow-[0_18px_60px_rgba(0,0,0,0.55)] ring-1 ring-white/[0.04] backdrop-blur">
            <p className="px-1 text-[10px] font-extrabold uppercase tracking-[0.1em] text-white/35">
              {dirty ? copy.footerUnsavedLabel : copy.footerCleanLabel}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={reset}
                disabled={!dirty || busy}
                className={`${action} text-white/60 ring-white/10 hover:bg-white/[0.05] hover:text-white`}
              >
                <RotateCcw aria-hidden className="h-3.5 w-3.5" />
                {copy.footerResetLabel}
              </button>
              <button
                type="submit"
                disabled={!dirty || busy || uploading}
                className={`${action} bg-red text-white ring-red/40 hover:brightness-110`}
              >
                {busy ? <Loader2 aria-hidden className="h-3.5 w-3.5 animate-spin" /> : <Save aria-hidden className="h-3.5 w-3.5" />}
                {busy ? copy.footerSavingLabel : copy.footerSaveLabel}
              </button>
            </div>
          </div>
        </form>

        <aside className="space-y-5 xl:sticky xl:top-6">
          <section className="overflow-hidden rounded-[26px] border border-white/[0.08] bg-white/[0.02] p-5 ring-1 ring-white/[0.03] md:p-6">
            <div className="flex items-center gap-2">
              <PanelBottom aria-hidden className="h-4 w-4 text-sky-200/70" />
              <div>
                <h2 className="text-lg font-extrabold tracking-tight text-white">{copy.previewHeading}</h2>
                <p className="mt-0.5 text-[11px] font-semibold text-white/40">{copy.previewBody}</p>
              </div>
            </div>

            <p className="mb-2 mt-4 text-[9px] font-extrabold uppercase tracking-[0.12em] text-white/30">
              {copy.footerPreviewLabel}
            </p>
            <div
              data-testid="footer-live-preview"
              data-keep-dark
              className="relative overflow-hidden rounded-2xl bg-chrome ring-1 ring-white/10"
            >
              <span aria-hidden className="block h-[3px] w-full bg-gradient-to-r from-blue via-[#7aa2ff] to-red" />
              <span
                aria-hidden
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(55%_40%_at_15%_0%,rgba(31,58,147,0.35),transparent_70%),radial-gradient(40%_35%_at_90%_20%,rgba(220,38,38,0.1),transparent_70%)]"
              />
              <div className="relative px-3 pb-3 pt-4">
                <div className="grid grid-cols-12 gap-2">
                  <div className="col-span-5 min-w-0">
                    <span className="inline-block rounded-lg">
                      <span className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-full bg-white p-2 ring-2 ring-red/80 shadow-[0_0_14px_rgba(220,38,38,0.4)]">
                        <AssetImage
                          src={logo}
                          alt=""
                          aria-hidden
                          baseWidth={160}
                          quality={85}
                          className="h-full w-full object-contain"
                        />
                      </span>
                    </span>
                    <p className="mt-2 flex items-center gap-1 text-[6px] font-bold tracking-wide text-white/45">
                      <MapPin aria-hidden className="h-2 w-2 shrink-0 text-red" />
                      <span className="truncate">{draft.venueArea || copy.brandAreaPlaceholder}</span>
                    </p>
                    <div className="mt-3">
                      <p className="text-[6px] font-extrabold uppercase tracking-[0.2em] text-white/40">
                        {draft.socialHeading}
                      </p>
                      <ul className="mt-1.5 flex flex-wrap gap-1">
                        {draft.socials.map((social) => {
                          const Icon = SOCIAL_ICONS[social.id]
                          return (
                            <li key={social.id}>
                              <span className="flex items-center gap-1 rounded-full bg-white/5 py-0.5 pl-1 pr-1.5 text-[6px] font-bold text-white/80 ring-1 ring-white/15">
                                <span className="flex h-3 w-3 items-center justify-center rounded-full bg-white/10 ring-1 ring-white/10">
                                  <Icon className="h-1.5 w-1.5" />
                                </span>
                                <span className="max-w-[44px] truncate">{social.label}</span>
                              </span>
                            </li>
                          )
                        })}
                      </ul>
                    </div>
                  </div>

                  <nav aria-label={draft.linksHeading} className="col-span-3 min-w-0">
                    <p className="flex items-center gap-1 text-[6px] font-extrabold uppercase tracking-[0.2em] text-white/45">
                      <span
                        aria-hidden
                        className="h-2.5 w-0.5 rounded-full bg-red shadow-[0_0_6px_rgba(220,38,38,0.9)]"
                      />
                      <span className="truncate">{draft.linksHeading}</span>
                    </p>
                    <ul className="mt-2 space-y-0.5">
                      {draft.links.map((link, index) => {
                        const active = link.href === '/'
                        return (
                          <li key={link.href}>
                            <span
                              aria-current={active ? 'page' : undefined}
                              className={`flex min-h-[14px] items-center justify-between gap-1 rounded px-1 text-[6px] font-bold ${
                                active ? 'bg-white/10 text-white' : 'text-white/65'
                              }`}
                            >
                              <span className="flex min-w-0 items-center gap-1">
                                <span className="w-2 shrink-0 text-[5px] tabular-nums tracking-widest text-white/25">
                                  {String(index + 1).padStart(2, '0')}
                                </span>
                                <span
                                  aria-hidden
                                  className={`h-2 w-[2px] shrink-0 rounded-full ${active ? 'bg-red' : 'bg-white/10'}`}
                                />
                                <span className="truncate">{link.label}</span>
                              </span>
                              <ArrowUpRight
                                aria-hidden
                                className={`h-2 w-2 shrink-0 ${active ? 'text-red' : 'text-white/20'}`}
                              />
                            </span>
                          </li>
                        )
                      })}
                    </ul>
                  </nav>

                  <div className="col-span-4 min-w-0">
                    <p className="flex items-center gap-1 text-[6px] font-extrabold uppercase tracking-[0.2em] text-white/45">
                      <span
                        aria-hidden
                        className="h-2.5 w-0.5 rounded-full bg-red shadow-[0_0_6px_rgba(220,38,38,0.9)]"
                      />
                      <span className="truncate">{draft.contactHeading}</span>
                    </p>
                    <div className="relative mt-2 overflow-hidden rounded-xl bg-white/[0.04] p-2 ring-1 ring-white/10">
                      <span
                        aria-hidden
                        className="pointer-events-none absolute inset-x-3 top-0 h-px bg-gradient-to-r from-transparent via-red to-transparent"
                      />
                      <span
                        aria-hidden
                        className="pointer-events-none absolute -right-4 -top-4 h-12 w-12 rounded-full bg-[radial-gradient(closest-side,rgba(220,38,38,0.22),transparent)] blur-md"
                      />
                      <p className="relative flex items-start gap-1 text-[6px] font-semibold leading-relaxed text-white/55">
                        <MapPin aria-hidden className="mt-0.5 h-2 w-2 shrink-0 text-red" />
                        <span className="min-w-0">
                          <span className="block text-[6.5px] font-extrabold tracking-tight text-white">{street}</span>
                          {locality.length > 0 && (
                            <span className="mt-px block text-white/55">{locality.join(', ')}</span>
                          )}
                        </span>
                      </p>
                      <a
                        href={mapsHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="relative mt-2 inline-flex items-center gap-1 rounded-full bg-red px-1.5 py-0.5 text-[6px] font-bold text-white shadow-[0_2px_8px_rgba(220,38,38,0.45)]"
                      >
                        <Navigation aria-hidden className="h-1.5 w-1.5" />
                        {draft.directionsLabel}
                      </a>
                    </div>
                  </div>
                </div>
              </div>

              <div aria-hidden className="pointer-events-none relative select-none overflow-hidden">
                <p className="whitespace-nowrap text-center text-[42px] font-extrabold uppercase leading-[0.85] tracking-tighter text-white/[0.04]">
                  {previewBrand}
                </p>
                <span className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-chrome to-transparent" />
              </div>

              <div className="relative border-t border-white/10 px-3 py-2 text-center text-[6px] font-semibold text-white/45">
                © {new Date().getFullYear()} {previewBrand} · {draft.rightsLabel}
              </div>
            </div>
          </section>
        </aside>
      </div>
    </div>
  )
}
