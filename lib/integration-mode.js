import 'server-only'
import { getDb } from './db.js'
import { getIntegrationConfig, getIntegrationAdminView } from './integrations.js'
import { integrationSettings } from '@/data/mock/integrations.js'

/*
 * Provider switches can be changed independently per service. Payments and
 * notifications support Mock/Live; ImageKit (media) and Web3Forms (email)
 * are live-only — there is no mock adapter for either, so their stored mode
 * is always normalized to live.
 */

const SECTIONS = ['payments', 'notifications', 'media', 'email']
const LIVE_ONLY = new Set(['media', 'email'])
const LIVE_FIELDS = {
  payments: ['keyId', 'keySecret', 'webhookSecret'],
  notifications: ['adminPhone', 'token', 'phoneId'],
  media: ['privateKey', 'urlEndpoint'],
  email: ['accessKey'],
}

function missingLiveFields(section, config) {
  return LIVE_FIELDS[section].filter((field) => !String(config[section]?.[field] ?? '').trim())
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
    const config = await getIntegrationConfig()
    const missing = SECTIONS.flatMap((section) => missingLiveFields(section, config))
    if (missing.length > 0) return { ok: false, code: 'mode-blocked', fields: missing }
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
    const missing = missingLiveFields(section, config)
    if (missing.length > 0) return { ok: false, code: 'mode-blocked', fields: missing }
  }
  const modes = { ...config.modes, [section]: mode }
  return { ok: true, view: await storeModes(modes, actor) }
}
