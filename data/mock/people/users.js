// Mock users. Shape mirrors the `users` + `admins` collections.
// Password hashes use bcryptjs (cost 10 in mock; cost 12 in production).
// Super-admins are created by `npm run main-admin` (first Main) and then by
// the Main Super-Admin in Settings; no credentials live in `.env`.

import bcrypt from 'bcryptjs'

const DEMO_PASSWORD = 'password123'
const demoHash = bcrypt.hashSync(DEMO_PASSWORD, 10)

/**
 * Email is optional: register collects no email; the demo row simply has one.
 * Avatar starts null: picked later by the player, not at registration.
 * @type {Array<{ id: string, username: string, phone: string, email?: string, passwordHash: string, tagline: string, avatarId: string | null, avatarBg?: string | null, securityQuestionId: string, securityAnswerHash: string, role: string, createdAt: string }>}
 */
export const users = [
  {
    id: 'user-demo-player',
    username: 'Demo Player',
    phone: '+919999999999',
    email: 'player@example.com',
    passwordHash: demoHash,
    tagline: 'Be Sportive Be Healthy',
    avatarId: 'avatar-1',
    securityQuestionId: 'sq1',
    securityAnswerHash: bcrypt.hashSync('football', 10),
    role: 'player',
    createdAt: '2026-11-01T00:00:00.000Z',
  },
]

export const admins = []
