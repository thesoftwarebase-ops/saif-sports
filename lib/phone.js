/**
 * Phone normalization (server-only). Indian numbers are stored E.164:
 * 10 digits → +91 prefix, 12 digits starting 91 → + prefix, already-+
 * kept as-is. Returns null when the shape is unusable.
 */
import 'server-only'

export function normalizePhone(raw) {
  const trimmed = raw.trim()
  if (trimmed.startsWith('+')) {
    const digits = trimmed.slice(1).replace(/\D/g, '')
    if (digits.length < 10 || digits.length > 15) return null
    return `+${digits}`
  }
  const digits = trimmed.replace(/\D/g, '')
  if (digits.length === 10) return `+91${digits}`
  if (digits.length === 12 && digits.startsWith('91')) return `+${digits}`
  if (digits.length === 11 && digits.startsWith('0')) return `+91${digits.slice(1)}`
  return null
}
