import 'server-only'
import { getDb } from './db.js'
import { getIntegrationConfig, getIntegrationAdminView } from './integrations.js'
import { integrationSettings } from '@/data/mock/integrations.js'

/*
 * The one global provider switch. Mock mode uses every mock adapter; live
 * mode uses Razorpay + WhatsApp + ImageKit + Web3Forms and is refused until
 * every required live key exists. There is no mixed mode.
 *
 * Kept in its own module so the mode route does not depend on a hot-reloaded
 * export from the larger integrations config module.
 */
export async function saveIntegrationMode({ mode, actor }) {
  if (mode !== 'mock' && mode !== 'live') return { ok: false, code: 'invalid' }
  if (mode === 'live') {
    const config = await getIntegrationConfig()
    const missing = []
    if (!config.payments.keyId) missing.push('keyId')
    if (!config.payments.keySecret) missing.push('keySecret')
    if (!config.payments.webhookSecret) missing.push('webhookSecret')
    if (!config.notifications.adminPhone) missing.push('adminPhone')
    if (!config.notifications.token) missing.push('token')
    if (!config.notifications.phoneId) missing.push('phoneId')
    if (!config.media.privateKey) missing.push('privateKey')
    if (!config.media.urlEndpoint) missing.push('urlEndpoint')
    if (!config.email.accessKey) missing.push('accessKey')
    if (missing.length > 0) return { ok: false, code: 'mode-blocked', fields: missing }
  }
  const updatedAt = new Date().toISOString()
  const updatedBy = actor ?? null
  if (process.env.DATA_PROVIDER === 'atlas') {
    const db = await getDb()
    await db.collection('integrationSettings').updateOne(
      { _id: 'integrations' },
      { $set: { mode, updatedAt, updatedBy } },
      { upsert: true },
    )
  } else {
    integrationSettings.mode = mode
    integrationSettings.updatedAt = updatedAt
    integrationSettings.updatedBy = updatedBy
  }
  return { ok: true, view: await getIntegrationAdminView() }
}
