'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, LogOut } from 'lucide-react'
import { authedFetch } from '@/components/lib/authed-fetch'
import { toast } from '@/components/ui/toaster'

export interface ProfileLogoutCopy {
  heading: string
  body: string
  logoutLabel: string
  loggingOutLabel: string
  toastTitle: string
  toastBody: string
}

export function ProfileLogout({ copy }: { copy: ProfileLogoutCopy }) {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  const logout = async () => {
    if (busy) return
    setBusy(true)
    try {
      await authedFetch('/api/logout', { method: 'POST', session: true })
    } catch {
      // Cookies clear server-side even if the request is interrupted.
    }
    try {
      window.sessionStorage.removeItem('saif-me')
    } catch {
      // Private mode — nothing cached.
    }
    toast.show({ title: copy.toastTitle, body: copy.toastBody, tone: 'success' })
    router.push('/login')
  }

  return (
    <section className="rounded-[24px] border border-red/[0.18] bg-red/[0.04] p-5 ring-1 ring-red/10 md:hidden">
      <div className="flex items-start gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-red/10 text-red-200 ring-1 ring-red/25">
          <LogOut aria-hidden className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <h2 className="text-[15px] font-extrabold tracking-tight text-white">{copy.heading}</h2>
          <p className="mt-1 text-[12px] leading-relaxed text-white/45">{copy.body}</p>
        </div>
      </div>
      <button
        type="button"
        onClick={logout}
        disabled={busy}
        className="mt-4 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-red-500/10 px-5 text-[13px] font-extrabold text-red-100 ring-1 ring-red/35 transition-all hover:bg-red-500/15 active:scale-[0.99] disabled:opacity-60"
      >
        {busy ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <LogOut aria-hidden className="h-4 w-4" />}
        {busy ? copy.loggingOutLabel : copy.logoutLabel}
      </button>
    </section>
  )
}
