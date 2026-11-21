'use client'

/*
 * Shared identity read. Five chrome pieces (navbar CTA, player sidebar,
 * staff chrome, mobile top bar, session guard) used to fire their own
 * `fetch('/api/me', { cache: 'no-store' })` on every mount — StrictMode
 * doubled that in dev and a single dashboard load sprayed 8+ calls at
 * Atlas. Now every call shares one 30s memory cache plus one in-flight
 * request; `force` skips the cache (refresh buttons, tab re-taps) while
 * still sharing the flight. Components keep their own sessionStorage
 * paint; this only dedupes the network.
 */

import { authedFetch } from '@/components/lib/authed-fetch'

export interface Me {
  id: string
  role: string
  username: string
  tagline: string
  avatarPath: string | null
  avatarBg: string | null
  bgSwatch: string | null
}

const TTL_MS = 30_000

let mem: { at: number; me: Me | null } | null = null
let inflight: Promise<Response | null> | null = null
let listening = false

function fetchOnce(): Promise<Response | null> {
  if (inflight) return inflight
  const p: Promise<Response | null> = authedFetch('/api/me', { cache: 'no-store', session: true }).catch(
    () => null,
  )
  inflight = p
  const clear = () => {
    if (inflight === p) inflight = null
  }
  p.then(clear, clear)
  return p
}

if (typeof window !== 'undefined' && !listening) {
  listening = true
  // Profile saves repaint chrome through storage + state; drop the
  // memory copy too so the next read refetches instead of serving stale.
  window.addEventListener('saif-me-changed', () => {
    mem = null
  })
}

function toMe(data: unknown): Me | null {
  const d = data as {
    ok?: boolean
    id?: string
    role?: string
    username?: string
    tagline?: string
    avatarPath?: string | null
    avatarBg?: string | null
    bgSwatch?: string | null
  } | null
  if (!d?.ok) return null
  return {
    id: typeof d.id === 'string' ? d.id : '',
    role: typeof d.role === 'string' ? d.role : '',
    username: typeof d.username === 'string' ? d.username : 'Player',
    tagline: typeof d.tagline === 'string' ? d.tagline : '',
    avatarPath: d.avatarPath ?? null,
    avatarBg: d.avatarBg ?? null,
    bgSwatch: d.bgSwatch ?? null,
  }
}

export async function getMe(force = false): Promise<Me | null> {
  if (!force && mem && Date.now() - mem.at < TTL_MS) return mem.me
  const res = await fetchOnce()
  const data = await res?.json().catch(() => null)
  const me = res && res.ok ? toMe(data) : null
  if (me) mem = { at: Date.now(), me }
  return me
}

/*
 * Guard-grade probe: 'alive' only on an authoritative yes, 'dead' only
 * on an authoritative no (4xx with ok:false), 'unknown' for everything
 * transient — the guard never logs out on 'unknown'.
 */
export async function probeSession(): Promise<'alive' | 'dead' | 'unknown'> {
  try {
    const res = await fetchOnce()
    if (!res) return 'unknown'
    const data = await res.json().catch(() => null)
    if (res.ok && (data as { ok?: boolean } | null)?.ok) return 'alive'
    if (res.status >= 500) return 'unknown'
    return 'dead'
  } catch {
    return 'unknown'
  }
}
