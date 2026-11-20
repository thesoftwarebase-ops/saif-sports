'use client'

/*
 * Avatar picker: the 14-fighter grid. Tap to select, Save to persist.
 * Current avatar arrives as the initial pick; the endpoint answers with
 * the saved id + path so the UI settles on truth, not optimism.
 * Every word arrives via props — nothing hardcoded.
 */

import { useState } from 'react'
import { Check } from 'lucide-react'
import { Reveal } from '@/components/ui/reveal'
import { toast } from '@/components/ui/toaster'
import { authedFetch } from '@/components/lib/authed-fetch'

export interface AvatarOption {
  id: string
  path: string
  alt: string
}

export interface AvatarPickerCopy {
  heading: string
  saveLabel: string
  savingLabel: string
  savedTitle: string
  savedBody: string
  bgHeading: string
}

export interface AvatarBgOption {
  id: string
  label: string
  swatch: string
}

export function AvatarPicker({
  avatars,
  initialId,
  initialBg,
  bgOptions,
  copy,
}: {
  avatars: AvatarOption[]
  initialId: string | null
  initialBg: string | null
  bgOptions: AvatarBgOption[]
  copy: AvatarPickerCopy
}) {
  const [picked, setPicked] = useState<string | null>(initialId)
  const [saved, setSaved] = useState<string | null>(initialId)
  const [bg, setBg] = useState<string | null>(initialBg)
  const [savedBg, setSavedBg] = useState<string | null>(initialBg)
  const [busy, setBusy] = useState(false)

  const dirty = (picked !== null && picked !== saved) || bg !== savedBg

  const onSave = async () => {
    if (!dirty || busy) return
    setBusy(true)
    try {
      const res = await authedFetch('/api/profile/avatar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ avatarId: picked, avatarBg: bg }),
        session: true,
      })
      if (!res.ok) return
      const data = await res.json()
      setSaved(data.avatarId)
      setSavedBg(data.avatarBg ?? null)
      try {
        // Keep the sidebar identity fresh in the same tab.
        window.sessionStorage.removeItem('saif-me')
      } catch {
        // Private mode: the sidebar refetches on its own.
      }
      toast.show({ title: copy.savedTitle, body: copy.savedBody, tone: 'success' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Reveal>
      <div className="rounded-[26px] bg-gradient-to-br from-blue/60 via-white/10 to-red/60 p-[1.5px] shadow-[0_20px_80px_rgba(31,58,147,0.45),0_0_60px_rgba(220,38,38,0.12)] ring-1 ring-white/10">
        <div className="relative overflow-hidden rounded-[24px] bg-[#0a1735]/90 p-5 backdrop-blur md:p-7">
          <span
            aria-hidden
            className="pointer-events-none absolute inset-x-8 top-0 h-[2px] rounded-full bg-gradient-to-r from-transparent via-red/70 to-transparent"
          />
          <h2 className="text-xl font-extrabold tracking-tight text-white">{copy.heading}</h2>
          <div className="mt-5 grid grid-cols-4 gap-3 sm:grid-cols-7" role="radiogroup" aria-label={copy.heading}>
            {avatars.map((a) => {
              const active = picked === a.id
              return (
                <button
                  key={a.id}
                  type="button"
                  role="radio"
                  suppressHydrationWarning
                  aria-checked={active}
                  aria-label={a.alt}
                  onClick={() => setPicked(a.id)}
                  className={`group relative aspect-square overflow-hidden rounded-2xl ring-2 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-95 ${
                    active
                      ? 'bg-white/[0.06] ring-red shadow-[0_0_24px_rgba(220,38,38,0.5)]'
                      : 'bg-white/[0.03] ring-white/10 hover:bg-white/[0.06] hover:ring-white/25'
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={a.path} alt="" aria-hidden className="h-full w-full object-cover" />
                  {active && (
                    <span
                      aria-hidden
                      className="absolute bottom-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-red text-white shadow-[0_4px_16px_rgba(220,38,38,0.6)]"
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={3} />
                    </span>
                  )}
                </button>
              )
            })}
          </div>
          <h3 className="mb-3 mt-6 text-[13px] font-extrabold uppercase tracking-[0.14em] text-white/55">
            {copy.bgHeading}
          </h3>
          <div className="flex gap-3" role="radiogroup" aria-label={copy.bgHeading}>
            {bgOptions.map((o) => {
              const active = bg === o.id
              return (
                <button
                  key={o.id}
                  type="button"
                  role="radio"
                  suppressHydrationWarning
                  aria-checked={active}
                  aria-label={o.label}
                  title={o.label}
                  onClick={() => setBg(o.id)}
                  style={{ backgroundColor: o.swatch }}
                  className={`h-12 w-12 rounded-full ring-2 ring-offset-2 ring-offset-[#0a1735] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red active:scale-95 ${
                    active ? 'ring-white shadow-[0_0_20px_rgba(255,255,255,0.25)]' : 'ring-white/15 hover:ring-white/35'
                  }`}
                />
              )
            })}
          </div>
          <button
            type="button"
            onClick={onSave}
            disabled={!dirty || busy}
            suppressHydrationWarning            className="mt-6 flex min-h-[52px] w-full items-center justify-center rounded-full bg-gradient-to-b from-red to-[#a31212] px-8 text-[15px] font-bold text-white shadow-[0_10px_36px_rgba(220,38,38,0.55)] transition-all hover:scale-[1.01] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:scale-100"
          >
            {busy ? copy.savingLabel : copy.saveLabel}
          </button>
        </div>
      </div>
    </Reveal>
  )
}
