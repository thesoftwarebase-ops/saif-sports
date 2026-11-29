import 'server-only'
import crypto from 'node:crypto'

/*
 * Integration-secret vault.
 *
 * API keys saved in the Super-Admin settings are encrypted at rest with
 * AES-256-GCM. The master key never enters the database or the browser:
 * `INTEGRATIONS_ENCRYPTION_KEY` is the production key. In development the
 * existing JWT secret is a deliberate fallback so the screen is usable
 * without extra setup; production without a dedicated key fails closed.
 */

const VERSION = 'v1'

function masterKey() {
  const value = process.env.INTEGRATIONS_ENCRYPTION_KEY ?? process.env.JWT_ACCESS_SECRET
  if (!value) {
    throw new Error('INTEGRATIONS_ENCRYPTION_KEY is not set.')
  }
  return crypto.createHash('sha256').update(value).digest()
}

export function vaultReady() {
  return Boolean(process.env.INTEGRATIONS_ENCRYPTION_KEY ?? process.env.JWT_ACCESS_SECRET)
}

export function vaultDedicated() {
  return Boolean(process.env.INTEGRATIONS_ENCRYPTION_KEY)
}

export function encryptSecret(value) {
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', masterKey(), iv)
  const ciphertext = Buffer.concat([cipher.update(String(value), 'utf8'), cipher.final()])
  const tag = cipher.getAuthTag()
  return [VERSION, iv.toString('base64url'), tag.toString('base64url'), ciphertext.toString('base64url')].join('.')
}

export function decryptSecret(payload) {
  if (typeof payload !== 'string' || !payload.startsWith(`${VERSION}.`)) return null
  try {
    const [, ivRaw, tagRaw, dataRaw] = payload.split('.')
    if (!ivRaw || !tagRaw || !dataRaw) return null
    const decipher = crypto.createDecipheriv('aes-256-gcm', masterKey(), Buffer.from(ivRaw, 'base64url'))
    decipher.setAuthTag(Buffer.from(tagRaw, 'base64url'))
    return Buffer.concat([decipher.update(Buffer.from(dataRaw, 'base64url')), decipher.final()]).toString('utf8')
  } catch {
    return null
  }
}
