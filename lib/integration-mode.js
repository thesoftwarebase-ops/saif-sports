import 'server-only'
import { getDb } from './db.js'
import { getIntegrationConfig, getIntegrationAdminView, validateSectionForLive } from './integrations.js'
import { integrationSettings } from '@/data/mock/integrations.js'

/*
 * Provider switches can be changed independently per service. Payments and
 * notifications support Mock/Live; Web3Forms (email) is live-only — there is
 * no mock adapter for it, so its stored mode is always normalized to live.
 */

const SECTIONS = ['payments', 'notifications', 'email']
const LIVE_ONLY = new Set(['email'])

function liveFailure(section, config) {
  const invalid = validateSectionForLive(section, config)
  if (!invalid) return null
  if (invalid.code === 'missing-keys') return { ok: false, code: 'mode-blocked', fields: invalid.fields }
  return invalid
}

function liveFailures(sections, config) {
  const failures = sections.map((section) => liveFailure(section, config)).filter(Boolean)
  if (failures.length === 0) return null
  if (failures.length === 1) return failures[0]
  const missing = failures.filter((failure) => failure.code === 'mode-blocked').flatMap((failure) => failure.fields ?? [])
  if (missing.length > 0) return { ok: false, code: 'mode-blocked', fields: missing }
  return failures[0]
}

async function storeModes(modes, actor) {
  const updatedAt = new Date().toISOString()
  const updatedBy = actor ?? null
  const mode = SECTIONS.every((section) => modes[section] === 'live') ? 'live' : 'mock'
  if (process.env.DATA_PROVIDER === 'atlas') {
    const db = await getDb()
    await db.collection('integrationSettings').updateOne(
      { _id: 'integrations' },
      { $set: { modes, mode, updatedAt, updatedBy } },
      { upsert: true },
    )
  } else {
    integrationSettings.modes = modes
    integrationSettings.mode = mode
    integrationSettings.updatedAt = updatedAt
    integrationSettings.updatedBy = updatedBy
  }
  return getIntegrationAdminView()
}

export async function saveIntegrationMode({ mode, actor }) {
  if (mode !== 'mock' && mode !== 'live') return { ok: false, code: 'invalid' }
  if (mode === 'live') {
    const failure = liveFailures(SECTIONS, await getIntegrationConfig())
    if (failure) return failure
  }
  const modes = Object.fromEntries(
    SECTIONS.map((section) => [section, LIVE_ONLY.has(section) ? 'live' : mode]),
  )
  return { ok: true, view: await storeModes(modes, actor) }
}

export async function saveIntegrationSectionMode({ section, mode, actor }) {
  if (!SECTIONS.includes(section) || (mode !== 'mock' && mode !== 'live')) {
    return { ok: false, code: 'invalid' }
  }
  if (LIVE_ONLY.has(section) && mode === 'mock') {
    return { ok: false, code: 'live-only' }
  }
  const config = await getIntegrationConfig()
  if (mode === 'live') {
    const failure = liveFailure(section, config)
    if (failure) return failure
  }
  const modes = { ...config.modes, [section]: mode }
  return { ok: true, view: await storeModes(modes, actor) }
}
