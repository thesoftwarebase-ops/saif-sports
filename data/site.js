/**
 * Single data doorway (STACK §2).
 *
 * Every page, component, and action reads data through these fetchers.
 * Nothing else touches the DB driver or the mock files.
 *
 * `DATA_PROVIDER=mock`  → validated `data/mock/*` rows.
 * `DATA_PROVIDER=atlas` → MongoDB Atlas via `lib/db.js` (same shapes).
 * DB errors always throw — never silently fall back to mocks.
 */
import 'server-only'
import { cache } from 'react'

// Mock layout (data/mock/):
//   pages/   — page content modules (home, about, testimonials, site-content
//              for module-less pages). One module per page.
//   catalog/ — bookable inventory rows (sports, courts, slot-prices).
//   booking/ — transactional rows (bookings, payments, extra-charges,
//              disabled-days).
//   people/   — account + identity rows (users, avatars, security-questions,
//              enquiries).
//   settings.js, ui.js — globals (site config, chrome strings).
// Nothing outside this doorway imports mock files directly.
import { siteContent } from './mock/pages/site-content.js'
import { homeHero, homeSections } from './mock/pages/home.js'
import { aboutHero, aboutCloser, aboutVideo, aboutFaq, aboutOwner } from './mock/pages/about.js'
import { enquiryPage } from './mock/pages/enquiry.js'
import { eventsPage } from './mock/pages/events.js'
import { registerPage } from './mock/pages/register.js'
import { adminLoginPage, superAdminLoginPage } from './mock/pages/super-admin.js'
import { loginPage } from './mock/pages/login.js'
import { testimonials } from './mock/pages/testimonials.js'
import { sports } from './mock/catalog/sports.js'
import { courts } from './mock/catalog/courts.js'
import { slotPrices } from './mock/catalog/slot-prices.js'
import { settings } from './mock/settings.js'
import { securityQuestions } from './mock/people/security-questions.js'
import { avatars } from './mock/people/avatars.js'
import { users, admins } from './mock/people/users.js'
import { bookings } from './mock/booking/bookings.js'
import { payments } from './mock/booking/payments.js'
import { extraCharges } from './mock/booking/extra-charges.js'
import { refunds } from './mock/booking/refunds.js'
import { orders } from './mock/booking/orders.js'
import { enquiries } from './mock/people/enquiries.js'
import { disabledDays } from './mock/booking/disabled-days.js'
import { closures } from './mock/booking/closures.js'
import { ui } from './mock/ui.js'
import {
  pageContentSchema,
  sportSchema,
  courtSchema,
  slotPriceSchema,
  settingsSchema,
  securityQuestionSchema,
  avatarSchema,
  bookingSchema,
  paymentSchema,
  extraChargeSchema,
  refundSchema,
  enquirySchema,
  disabledDaySchema,
  closureSchema,
  homeHeroSchema,
  homeSectionsSchema,
  testimonialSchema,
  aboutHeroSchema,
  aboutCloserSchema,
  aboutVideoSchema,
  aboutFaqSchema,
  aboutOwnerSchema,
  enquiryPageSchema,
  eventsPageSchema,
  registerPageSchema,
  loginPageSchema,
  superAdminLoginPageSchema,
  uiSchema,
} from './schemas.js'
import { getDb, toPlain } from '../lib/db.js'
import { ObjectId } from 'mongodb'

function provider() {
  return process.env.DATA_PROVIDER === 'atlas' ? 'atlas' : 'mock'
}

// ── Public pages ─────────────────────────────────────

export const getPageContent = cache(async (slug) => {
  if (provider() === 'atlas') {
    const db = await getDb()
    const doc = await db.collection('siteContent').findOne({ slug })
    if (!doc) return null
    return pageContentSchema.parse(toPlain(doc))
  }
  const page = siteContent[slug]
  if (!page) return null
  return pageContentSchema.parse(page)
})

// ── Sports + courts ──────────────────────────────────

export const getSports = cache(async () => {
  if (provider() === 'atlas') {
    const db = await getDb()
    const docs = await db.collection('sports').find({}).sort({ order: 1 }).toArray()
    return docs.map((d) => sportSchema.parse(toPlain(d)))
  }
  return sports.map((s) => sportSchema.parse(s))
})

export const getCourts = cache(async (sportId) => {
  if (provider() === 'atlas') {
    const db = await getDb()
    const docs = await db.collection('courts').find({ sportId }).sort({ order: 1 }).toArray()
    return docs.map((d) => courtSchema.parse(toPlain(d)))
  }
  return courts.filter((c) => c.sportId === sportId).map((c) => courtSchema.parse(c))
})

export async function getSlotPrice(courtId, date, slotStart) {
  if (provider() === 'atlas') {
    const db = await getDb()
    const doc = await db.collection('slotPrices').findOne({ courtId, date, slotStart })
    return doc ? slotPriceSchema.parse(toPlain(doc)) : null
  }
  const row = slotPrices.find((s) => s.courtId === courtId && s.date === date && s.slotStart === slotStart)
  return row ? slotPriceSchema.parse(row) : null
}

// ── Settings ─────────────────────────────────────────

export const getSettings = cache(async () => {
  if (provider() === 'atlas') {
    const db = await getDb()
    const doc = await db.collection('settings').findOne({ _id: 'site' })
    if (!doc) throw new Error('settings document is missing')
    return settingsSchema.parse(toPlain(doc))
  }
  return settingsSchema.parse(settings)
})

// ── Auth support ─────────────────────────────────────

export const getSecurityQuestions = cache(async () => {
  if (provider() === 'atlas') {
    const db = await getDb()
    const docs = await db.collection('securityQuestions').find({}).toArray()
    return docs.map((d) => securityQuestionSchema.parse(toPlain(d)))
  }
  return securityQuestions.map((q) => securityQuestionSchema.parse(q))
})

export const getAvatars = cache(async () => {
  if (provider() === 'atlas') {
    const db = await getDb()
    const docs = await db.collection('avatars').find({}).toArray()
    return docs.map((d) => avatarSchema.parse(toPlain(d)))
  }
  return avatars.map((a) => avatarSchema.parse(a))
})

export async function getUserByPhone(phone) {
  if (provider() === 'atlas') {
    const db = await getDb()
    const doc =
      (await db.collection('users').findOne({ phone })) ??
      (await db.collection('admins').findOne({ phone }))
    return doc ? toPlain(doc) : null
  }
  return users.find((u) => u.phone === phone) ?? admins.find((a) => a.phone === phone) ?? null
}

// Players only (never admins). The counter uses this to decide whether a
// pending extra can be paid in the app, or must be collected now.
export async function getPlayerByPhone(phone) {
  if (provider() === 'atlas') {
    const db = await getDb()
    const doc = await db.collection('users').findOne({ phone })
    return doc ? toPlain(doc) : null
  }
  return users.find((u) => u.phone === phone) ?? null
}

// Staff lookup by email. Admins are created by the Main Super-Admin (or the
// one-time bootstrap script); players may also carry an email. Atlas checks
// both collections.
export async function getUserByEmail(email) {
  if (provider() === 'atlas') {
    const db = await getDb()
    const doc =
      (await db.collection('admins').findOne({ email })) ??
      (await db.collection('users').findOne({ email }))
    return doc ? toPlain(doc) : null
  }
  return admins.find((a) => a.email === email) ?? users.find((u) => u.email === email) ?? null
}

export async function getUserById(id) {
  if (provider() === 'atlas') {
    const db = await getDb()
    // Exact string match first (all app-created rows use string _ids).
    // The ObjectId fallback tolerates hand-created Atlas docs — without
    // it a seeded admin logs in (200) then bounces on every gate.
    const direct =
      (await db.collection('users').findOne({ _id: id })) ??
      (await db.collection('admins').findOne({ _id: id }))
    if (direct) return toPlain(direct)
    if (typeof id === 'string' && /^[0-9a-fA-F]{24}$/.test(id)) {
      try {
        const oid = new ObjectId(id)
        const legacy =
          (await db.collection('users').findOne({ _id: oid })) ??
          (await db.collection('admins').findOne({ _id: oid }))
        if (legacy) return toPlain(legacy)
      } catch {
        // Malformed id — treated as unknown below.
      }
    }
    return null
  }
  return users.find((u) => u.id === id) ?? admins.find((a) => a.id === id) ?? null
}

// Super-Admin team list. Never returns password hashes. The Main
// Super-Admin sorts first so the console shows who owns the role.
export async function getSuperAdmins() {
  const shape = (doc) => {
    const plain = toPlain(doc)
    return {
      id: plain.id,
      username: plain.username ?? '',
      email: plain.email ?? '',
      isMainSuperAdmin: plain.isMainSuperAdmin === true,
      createdAt:
        plain.createdAt instanceof Date
          ? plain.createdAt.toISOString()
          : (plain.createdAt ?? null),
    }
  }
  if (provider() === 'atlas') {
    const db = await getDb()
    const docs = await db
      .collection('admins')
      .find({ role: 'super-admin' })
      .sort({ isMainSuperAdmin: -1, createdAt: 1 })
      .toArray()
    return docs.map(shape)
  }
  return admins
    .filter((a) => a.role === 'super-admin')
    .sort((a, b) => Number(b.isMainSuperAdmin === true) - Number(a.isMainSuperAdmin === true))
    .map(shape)
}

// Player directory: registered players plus manual counter buyers. A person
// with no account who left a name + phone at the counter belongs in Manual.
// Safe fields only — never passwords, security answers or payment secrets.
const DIRECTORY_KINDS = ['all', 'registered', 'manual', 'unregistered']
const DIRECTORY_SORTS = ['newest', 'oldest', 'name', 'nameDesc', 'phone']

function isoValue(value) {
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'string' && value) return value
  return null
}

export async function getPlayersDirectory({
  page = 1,
  pageSize = 12,
  query = '',
  sort = 'newest',
  kind = 'all',
} = {}) {
  const safePageSize = Math.min(Math.max(Number(pageSize) || 12, 6), 48)
  const safeSort = DIRECTORY_SORTS.includes(sort) ? sort : 'newest'
  const safeKind = DIRECTORY_KINDS.includes(kind) ? kind : 'all'
  const term = String(query ?? '').trim().slice(0, 80)

  const userShape = (doc) => {
    const plain = toPlain(doc)
    return {
      id: plain.id,
      kind: 'registered',
      username: plain.username ?? 'Player',
      phone: plain.phone ?? '',
      email: plain.email ?? '',
      tagline: plain.tagline ?? '',
      avatarId: plain.avatarId ?? null,
      avatarBg: plain.avatarBg ?? null,
      createdAt: isoValue(plain.createdAt),
    }
  }

  let userDocs = []
  let manualDocs = []
  if (provider() === 'atlas') {
    const db = await getDb()
    const [usersRaw, bookingsRaw] = await Promise.all([
      db.collection('users').find({ role: 'player' }).toArray(),
      db
        .collection('bookings')
        .find({})
        .project({ _id: 1, userPhone: 1, customerName: 1, orderId: 1, createdAt: 1, date: 1 })
        .toArray(),
    ])
    userDocs = usersRaw.map(userShape)
    manualDocs = bookingsRaw
  } else {
    userDocs = users.filter((user) => user.role === 'player').map(userShape)
    manualDocs = bookings
  }

  // Counter rows are the source of truth for manual buyers. Older sales
  // predate order rows, so never rely on `orders.source='counter'` alone.
  const manualByPhone = new Map()
  for (const booking of manualDocs) {
    const id = String(booking._id ?? booking.id ?? '')
    const orderId = String(booking.orderId ?? '')
    if (!id.startsWith('bk-manual-') && !orderId.startsWith('manual-')) continue
    const phone = String(booking.userPhone ?? '').trim()
    if (!phone) continue
    const at = isoValue(booking.createdAt) ?? isoValue(booking.date)
    const previous = manualByPhone.get(phone)
    const latest = !previous?.latestAt || (at && at > previous.latestAt) ? at : previous.latestAt
    manualByPhone.set(phone, {
      name: latest === at && booking.customerName ? String(booking.customerName).trim() : previous?.name ?? '',
      count: (previous?.count ?? 0) + 1,
      latestAt: latest,
      lastDate:
        !previous?.lastDate || String(booking.date ?? '') > String(previous.lastDate)
          ? String(booking.date ?? previous?.lastDate ?? '')
          : previous.lastDate,
    })
  }

  const userByPhone = new Map(userDocs.filter((user) => user.phone).map((user) => [user.phone, user]))
  const entries = userDocs.map((user) => {
    const manual = manualByPhone.get(user.phone)
    return {
      ...user,
      manualCount: manual?.count ?? 0,
      lastManualDate: manual?.lastDate ?? null,
      sortAt: user.createdAt,
    }
  })

  // Manual is one bucket for every counter sale — registered or not. People
  // with no account still get a row with the name/number noted at the counter.
  const manualEntries = []
  for (const [phone, manual] of manualByPhone) {
    const user = userByPhone.get(phone)
    if (user) {
      manualEntries.push({
        ...user,
        id: `manual-${phone}`,
        kind: 'manual',
        username: manual.name || user.username,
        createdAt: manual.latestAt,
        manualCount: manual.count,
        lastManualDate: manual.lastDate || null,
        sortAt: manual.latestAt,
      })
      continue
    }
    const row = {
      id: `unregistered-${phone}`,
      kind: 'unregistered',
      username: manual.name || 'Manual guest',
      phone,
      email: '',
      tagline: '',
      avatarId: null,
      avatarBg: null,
      createdAt: manual.latestAt,
      manualCount: manual.count,
      lastManualDate: manual.lastDate || null,
      sortAt: manual.latestAt,
    }
    entries.push(row)
    manualEntries.push({ ...row, id: `manual-${phone}`, kind: 'manual' })
  }

  const registeredTotal = entries.filter((entry) => entry.kind === 'registered').length
  const unregisteredTotal = entries.filter((entry) => entry.kind === 'unregistered').length
  const manualTotal = manualEntries.length
  const allTotal = entries.length
  const now = new Date()
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).toISOString()
  const newThisMonth = entries.filter((entry) => entry.sortAt && entry.sortAt >= monthStart).length

  const needle = term.toLowerCase()
  const pool = safeKind === 'manual' ? manualEntries : entries
  const filtered = pool
    .filter((entry) => safeKind === 'all' || entry.kind === safeKind)
    .filter((entry) => {
      if (!needle) return true
      return `${entry.username} ${entry.phone} ${entry.email}`.toLowerCase().includes(needle)
    })
    .sort((a, b) => {
      if (safeSort === 'oldest') return String(a.sortAt ?? '').localeCompare(String(b.sortAt ?? ''))
      if (safeSort === 'name') {
        return String(a.username ?? '').localeCompare(String(b.username ?? ''), 'en', { sensitivity: 'base' })
      }
      if (safeSort === 'nameDesc') {
        return String(b.username ?? '').localeCompare(String(a.username ?? ''), 'en', { sensitivity: 'base' })
      }
      if (safeSort === 'phone') return String(a.phone ?? '').localeCompare(String(b.phone ?? ''))
      return String(b.sortAt ?? '').localeCompare(String(a.sortAt ?? ''))
    })

  const total = filtered.length
  const pages = Math.max(1, Math.ceil(total / safePageSize))
  const safePage = Math.min(Math.max(Number(page) || 1, 1), pages)
  return {
    items: filtered.slice((safePage - 1) * safePageSize, safePage * safePageSize),
    total,
    allTotal,
    registeredTotal,
    manualTotal,
    unregisteredTotal,
    newThisMonth,
    page: safePage,
    pages,
    pageSize: safePageSize,
    query: term,
    sort: safeSort,
    kind: safeKind,
  }
}

// One player profile: account (when registered), booking ledger, payments and
// charges. Manual-only people have no account but still get the full history.
export async function getPlayerAdminDetail(phone) {
  const cleanPhone = String(phone ?? '').trim()
  if (!/^\+?\d{10,15}$/.test(cleanPhone)) return null
  const account = await getUserByPhone(cleanPhone)
  const player = account?.role === 'player' ? account : null
  const bookingRows = await getBookingsByPhone(cleanPhone)
  const bookingIds = bookingRows.map((booking) => booking.id)
  const [paymentRows, chargeRows, orderRows] = await Promise.all([
    getPaymentsByBookings(bookingIds),
    getExtraChargesByBookings(bookingIds),
    getOrdersByPhone(cleanPhone),
  ])
  const manualBookings = bookingRows.filter(
    (booking) => String(booking.id).startsWith('bk-manual-') || String(booking.orderId ?? '').startsWith('manual-'),
  )
  if (!player && bookingRows.length === 0) return null
  const latest = [...bookingRows].sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')))[0]
  const totalPaise = bookingRows.reduce((sum, booking) => sum + (booking.amountPaise ?? 0), 0)
  const paidPaise = bookingRows.reduce((sum, booking) => sum + (booking.paidPaise ?? 0), 0)
  const duePaise = bookingRows
    .filter((booking) => booking.status === 'pending' || booking.status === 'paid')
    .reduce((sum, booking) => sum + Math.max(0, (booking.amountPaise ?? 0) - (booking.paidPaise ?? 0)), 0)
  return {
    phone: cleanPhone,
    player: player
      ? {
          id: player.id,
          username: player.username ?? '',
          phone: player.phone ?? '',
          email: player.email ?? '',
          tagline: player.tagline ?? '',
          avatarId: player.avatarId ?? null,
          avatarBg: player.avatarBg ?? null,
          createdAt: isoValue(player.createdAt),
        }
      : null,
    displayName: player?.username || latest?.customerName || 'Player',
    latestBookingDate: latest?.date ?? null,
    bookings: [...bookingRows].sort((a, b) =>
      `${b.date ?? ''} ${b.slotStart ?? ''}`.localeCompare(`${a.date ?? ''} ${a.slotStart ?? ''}`),
    ),
    payments: [...paymentRows].sort((a, b) =>
      String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')),
    ),
    charges: chargeRows,
    orders: orderRows,
    manualCount: manualBookings.length,
    stats: {
      bookings: bookingRows.length,
      manualSlots: manualBookings.length,
      totalPaise,
      paidPaise,
      duePaise,
    },
  }
}

// Admin accounts (role `admin`) — leadership above players, below Super-Admins.
export async function getAdmins() {
  const shape = (doc) => {
    const plain = toPlain(doc)
    return {
      id: plain.id,
      username: plain.username ?? '',
      phone: plain.phone ?? '',
      createdAt: isoValue(plain.createdAt),
      updatedAt: isoValue(plain.updatedAt),
      lastLoginAt: isoValue(plain.lastLoginAt),
    }
  }
  if (provider() === 'atlas') {
    const db = await getDb()
    const docs = await db
      .collection('admins')
      .find({ role: 'admin' })
      .sort({ createdAt: 1 })
      .toArray()
    return docs.map(shape)
  }
  return admins.filter((admin) => admin.role === 'admin').map(shape)
}

// ── Bookings + payments ──────────────────────────────

export async function getBookingsByPhone(phone) {
  if (provider() === 'atlas') {
    const db = await getDb()
    const docs = await db.collection('bookings').find({ userPhone: phone }).sort({ date: -1 }).toArray()
    return docs.map((d) => bookingSchema.parse(toPlain(d)))
  }
  return bookings.filter((b) => b.userPhone === phone).map((b) => bookingSchema.parse(b))
}

export async function getBooking(id) {
  if (provider() === 'atlas') {
    const db = await getDb()
    const doc = await db.collection('bookings').findOne({ _id: id })
    return doc ? bookingSchema.parse(toPlain(doc)) : null
  }
  const row = bookings.find((b) => b.id === id)
  return row ? bookingSchema.parse(row) : null
}

// Staff list: newest bookings first, capped. No filters yet — the
// Phase 7 transactions calendar brings those.
export async function getRecentBookings(limit = 100) {
  if (provider() === 'atlas') {
    const db = await getDb()
    const docs = await db.collection('bookings').find({}).sort({ _id: -1 }).toArray()
    return docs.slice(0, limit).map((d) => bookingSchema.parse(toPlain(d)))
  }
  return bookings.slice(-limit).reverse().map((b) => bookingSchema.parse(b))
}

// Staff pages: cursor-paged bookings by status group. Cursor is the
// last seen `_id` (app ids embed creation time, newest first).
// Returns the page plus the next cursor, or null at the end.
/** @param {string[]} ids */
export async function getBookingsByIds(ids) {
  const wanted = [...new Set(ids.filter(Boolean))]
  if (wanted.length === 0) return []
  if (provider() === 'atlas') {
    const db = await getDb()
    const docs = await db.collection('bookings').find({ _id: { $in: wanted } }).toArray()
    return docs.map((d) => bookingSchema.parse(toPlain(d)))
  }
  return bookings.filter((b) => wanted.includes(b.id)).map((b) => bookingSchema.parse(b))
}

/** @param {{ statuses: string[], page?: number, limit?: number, date?: string | null, phone?: string | null, phones?: string[] | null, splitCharges?: boolean, from?: string | null, to?: string | null }} args */
export async function getBookingsPage({ statuses, page = 1, limit = 20, date = null, phone = null, phones = null, splitCharges = false, from = null, to = null }) {
  // Numbered pages need offsets, not cursors: jumping to page N must
  // not walk N-1 pages first. The (date + status + _id) index keeps
  // skip+limit instant into the thousands — staff tooling, not a feed.
  // Phone search is exact E.164 on the indexed userPhone (the
  // user types 10 digits; normalization happens at the route).
  // `phones` is an exact-match set for legacy rows stored without +91;
  // it still uses the userPhone index instead of a regex scan.
  // splitCharges moves the line: a paid booking with open charges is
  // still Active; without them it is Completed. `hasPendingCharges`
  // is maintained at every charge/capture write so tabs and counts
  // stay single-query.
  const safePage = Math.max(1, Math.floor(page) || 1)
  const activeSet = statuses.length === 1 && statuses[0] === 'pending'
  const phoneList = [
    ...new Set(
      (Array.isArray(phones) ? phones : phone ? [phone] : [])
        .map((value) => String(value ?? '').trim())
        .filter(Boolean),
    ),
  ]
  const buildQuery = () => {
    const base = {}
    if (from && to) base.date = { $gte: from, $lte: to }
    else if (date) base.date = date
    if (phoneList.length === 1) base.userPhone = phoneList[0]
    else if (phoneList.length > 1) base.userPhone = { $in: phoneList }
    if (!splitCharges) return { ...base, status: { $in: statuses } }
    if (activeSet) {
      return { ...base, $or: [{ status: { $in: statuses } }, { status: 'paid', hasPendingCharges: true }] }
    }
    return {
      ...base,
      $or: [
        { status: { $in: statuses.filter((s) => s !== 'paid') } },
        { status: 'paid', hasPendingCharges: { $ne: true } },
      ],
    }
  }
  const matches = (b) => {
    if (from && to) {
      if (b.date < from || b.date > to) return false
    } else if (date && b.date !== date) return false
    if (phoneList.length > 0 && !phoneList.includes(b.userPhone)) return false
    if (!splitCharges) return statuses.includes(b.status)
    if (activeSet) return statuses.includes(b.status) || (b.status === 'paid' && b.hasPendingCharges === true)
    if (statuses.includes(b.status) && b.status !== 'paid') return true
    return b.status === 'paid' && b.hasPendingCharges !== true
  }
  if (provider() === 'atlas') {
    const db = await getDb()
    const query = buildQuery()
    const total = await db.collection('bookings').countDocuments(query)
    const docs = await db
      .collection('bookings')
      .find(query)
      .sort({ _id: -1 })
      .skip((safePage - 1) * limit)
      .limit(limit)
      .toArray()
    return { items: docs.map((d) => bookingSchema.parse(toPlain(d))), total, page: safePage }
  }
  const rows = bookings.filter(matches).sort((a, b) => (a.id < b.id ? 1 : -1))
  return {
    items: rows.slice((safePage - 1) * limit, safePage * limit).map((b) => bookingSchema.parse(b)),
    total: rows.length,
    page: safePage,
  }
}

// Staff calendar dots: per-day active/completed counts for one month.
// One aggregation — the grid never fans out per day.
export async function getBookingMonthCounts({ from, to }) {
  const tally = (rows) => {
    const map = new Map()
    for (const b of rows) {
      const slot = map.get(b.date) ?? { active: 0, completed: 0 }
      if (b.status === 'pending') slot.active += 1
      else slot.completed += 1
      map.set(b.date, slot)
    }
    return map
  }
  if (provider() === 'atlas') {
    const db = await getDb()
    const rows = await db
      .collection('bookings')
      .find({ date: { $gte: from, $lte: to } }, { projection: { date: 1, status: 1 } })
      .toArray()
    return tally(rows)
  }
  return tally(bookings.filter((b) => b.date >= from && b.date <= to))
}

// Batched identity lookup for staff lists: one query for many phones.
// Walk-ins and deleted accounts simply miss the map (initials fallback).
export async function getUsersByPhones(phones) {
  const unique = [...new Set(phones.filter(Boolean))]
  if (unique.length === 0) return new Map()
  if (provider() === 'atlas') {
    const db = await getDb()
    const docs = await db
      .collection('users')
      .find({ phone: { $in: unique } })
      .toArray()
    return new Map(docs.map((d) => [d.phone, toPlain(d)]))
  }
  const { users } = await import('./mock/people/users.js')
  return new Map(users.filter((u) => unique.includes(u.phone)).map((u) => [u.phone, u]))
}

export async function getPaymentsByBooking(bookingId) {
  if (provider() === 'atlas') {
    const db = await getDb()
    const docs = await db.collection('payments').find({ bookingId }).toArray()
    return docs.map((d) => paymentSchema.parse(toPlain(d)))
  }
  return payments.filter((p) => p.bookingId === bookingId).map((p) => paymentSchema.parse(p))
}

// Batch doorways for the Money tally (one day's rows in a few reads).
// Mock rows are filtered in memory; Atlas reads carry the bookingId index.
export async function getBookingsByDate(date) {
  if (provider() === 'atlas') {
    const db = await getDb()
    const docs = await db.collection('bookings').find({ date }).toArray()
    return docs.map((d) => bookingSchema.parse(toPlain(d)))
  }
  const { bookings } = await import('./mock/booking/bookings.js')
  return bookings.filter((b) => b.date === date).map((b) => bookingSchema.parse(b))
}

export async function getPaymentsByBookings(bookingIds) {
  const ids = [...new Set(bookingIds.filter(Boolean))]
  if (ids.length === 0) return []
  if (provider() === 'atlas') {
    const db = await getDb()
    const docs = await db.collection('payments').find({ bookingId: { $in: ids } }).toArray()
    return docs.map((d) => paymentSchema.parse(toPlain(d)))
  }
  const { payments } = await import('./mock/booking/payments.js')
  return payments.filter((p) => ids.includes(p.bookingId)).map((p) => paymentSchema.parse(p))
}

export async function getExtraChargesByBookings(bookingIds) {
  const ids = [...new Set(bookingIds.filter(Boolean))]
  if (ids.length === 0) return []
  if (provider() === 'atlas') {
    const db = await getDb()
    const docs = await db.collection('extraCharges').find({ bookingId: { $in: ids } }).toArray()
    return docs.map((d) => extraChargeSchema.parse(toPlain(d)))
  }
  const { extraCharges } = await import('./mock/booking/extra-charges.js')
  return extraCharges.filter((c) => ids.includes(c.bookingId)).map((c) => extraChargeSchema.parse(c))
}

export async function getRefundsByBookings(bookingIds) {
  const ids = [...new Set(bookingIds.filter(Boolean))]
  if (ids.length === 0) return []
  if (provider() === 'atlas') {
    const db = await getDb()
    const docs = await db.collection('refunds').find({ bookingId: { $in: ids } }).toArray()
    return docs.map((d) => refundSchema.parse(toPlain(d)))
  }
  const { refunds } = await import('./mock/booking/refunds.js')
  return refunds.filter((r) => ids.includes(r.bookingId)).map((r) => refundSchema.parse(r))
}

// Whole-order receipt: every payment + booking sharing one order id.
// Ownership is checked by the caller (all bookings must belong to the
// player) — this doorway returns null when the order does not exist.
// ── Orders ──────────────────────────────────────

/*
 * Orders are real rows, not a payment side-effect. One row = one sale
 * (app checkout or counter booking) with every slot inside it. The
 * bookings of an order are found through the payments that carry the
 * order id, so the two can never drift apart.
 */

export async function saveOrder(order) {
  if (provider() === 'atlas') {
    const { getDb } = await import('../lib/db')
    const db = await getDb()
    await db.collection('orders').replaceOne({ _id: order.id }, { ...order, _id: order.id }, { upsert: true })
    return order
  }
  const at = orders.findIndex((o) => o.id === order.id)
  if (at >= 0) orders[at] = order
  else orders.push(order)
  return order
}

// Every payment of the given orders, in one batched read.
export async function getPaymentsByOrderIds(orderIds) {
  const wanted = [...new Set(orderIds.filter(Boolean))]
  if (wanted.length === 0) return []
  if (provider() === 'atlas') {
    const db = await getDb()
    const docs = await db.collection('payments').find({ orderId: { $in: wanted } }).toArray()
    return docs.map((d) => ({ bookingId: d.bookingId, orderId: d.orderId }))
  }
  return payments.filter((p) => wanted.includes(p.orderId)).map((p) => ({ bookingId: p.bookingId, orderId: p.orderId }))
}

// One captured payment row (counter money). The doorway owns the store.
export async function savePaymentRow(payment) {
  if (provider() === 'atlas') {
    const db = await getDb()
    await db.collection('payments').insertOne({
      _id: payment.id,
      bookingId: payment.bookingId,
      orderId: payment.orderId,
      razorpayPaymentId: payment.razorpayPaymentId,
      amountPaise: payment.amountPaise,
      currency: 'INR',
      status: 'captured',
      method: payment.method,
      createdAt: payment.createdAt,
    })
    return payment
  }
  payments.push(payment)
  return payment
}

function updateApplied(result) {
  const rec = /** @type {{ matchedCount?: number, modifiedCount?: number } | null | undefined} */ (result)
  return (rec?.matchedCount ?? rec?.modifiedCount ?? 0) === 1
}

function paidPaiseFilter(value) {
  if (value === undefined || value === null) {
    return { $or: [{ paidPaise: { $exists: false } }, { paidPaise: null }] }
  }
  return { paidPaise: value }
}

// Add money to one booking without losing a concurrent credit. CAS on the
// exact paidPaise that was read (or its missing/null state) so two credits
// can never overwrite each other; bounded retries report busy instead of
// looping forever. Refuses overpay so a ledger row always matches the move.
/**
 * @param {string} bookingId
 * @param {number} amountPaise
 * @returns {Promise<{ ok: true, paidPaise: number, status: string } | { ok: false, code: 'invalid' | 'no-booking' | 'not-live' | 'overpay' | 'busy' }>}
 */
export async function creditBookingPaid(bookingId, amountPaise) {
  if (typeof bookingId !== 'string' || !bookingId || !Number.isInteger(amountPaise) || amountPaise <= 0) {
    return { ok: false, code: 'invalid' }
  }
  if (provider() === 'atlas') {
    const db = await getDb()
    const col = db.collection('bookings')
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const doc = await col.findOne({ _id: bookingId })
      if (!doc) return { ok: false, code: 'no-booking' }
      if (doc.status !== 'pending' && doc.status !== 'paid') return { ok: false, code: 'not-live' }
      if (!Number.isInteger(doc.amountPaise) || doc.amountPaise <= 0) return { ok: false, code: 'invalid' }
      const paidBefore = doc.paidPaise ?? 0
      if (!Number.isInteger(paidBefore) || paidBefore < 0) return { ok: false, code: 'invalid' }
      if (paidBefore + amountPaise > doc.amountPaise) return { ok: false, code: 'overpay' }
      const paidPaise = paidBefore + amountPaise
      const status = paidPaise >= doc.amountPaise ? 'paid' : 'pending'
      const upd = await col.updateOne(
        { _id: bookingId, status: doc.status, ...paidPaiseFilter(doc.paidPaise) },
        { $set: { paidPaise, status } },
      )
      if (updateApplied(upd)) return { ok: true, paidPaise, status }
    }
    return { ok: false, code: 'busy' }
  }
  const row = bookings.find((x) => x.id === bookingId)
  if (!row) return { ok: false, code: 'no-booking' }
  if (row.status !== 'pending' && row.status !== 'paid') return { ok: false, code: 'not-live' }
  if (!Number.isInteger(row.amountPaise) || row.amountPaise <= 0) return { ok: false, code: 'invalid' }
  const paidBefore = row.paidPaise ?? 0
  if (!Number.isInteger(paidBefore) || paidBefore < 0) return { ok: false, code: 'invalid' }
  if (paidBefore + amountPaise > row.amountPaise) return { ok: false, code: 'overpay' }
  const paidPaise = paidBefore + amountPaise
  const status = paidPaise >= row.amountPaise ? 'paid' : 'pending'
  row.paidPaise = paidPaise
  row.status = status
  return { ok: true, paidPaise, status }
}

// Undo a credit (order-payment rollback): clamp at zero, CAS on the row
// state that was read, and leave closed bookings' status untouched.
/**
 * @param {string} bookingId
 * @param {number} amountPaise
 * @returns {Promise<{ ok: true, paidPaise: number, status: string } | { ok: false, code: 'invalid' | 'no-booking' | 'busy' }>}
 */
export async function reverseBookingPaid(bookingId, amountPaise) {
  if (typeof bookingId !== 'string' || !bookingId || !Number.isInteger(amountPaise) || amountPaise <= 0) {
    return { ok: false, code: 'invalid' }
  }
  if (provider() === 'atlas') {
    const db = await getDb()
    const col = db.collection('bookings')
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const doc = await col.findOne({ _id: bookingId })
      if (!doc) return { ok: false, code: 'no-booking' }
      const paidBefore = doc.paidPaise ?? 0
      if (
        !Number.isInteger(paidBefore) ||
        paidBefore < 0 ||
        !Number.isInteger(doc.amountPaise) ||
        doc.amountPaise <= 0
      ) {
        return { ok: false, code: 'invalid' }
      }
      const paidPaise = Math.max(0, paidBefore - amountPaise)
      const live = doc.status === 'pending' || doc.status === 'paid'
      const status = live ? (paidPaise >= doc.amountPaise ? 'paid' : 'pending') : doc.status
      const upd = await col.updateOne(
        { _id: bookingId, status: doc.status, ...paidPaiseFilter(doc.paidPaise) },
        { $set: { paidPaise, status } },
      )
      if (updateApplied(upd)) return { ok: true, paidPaise, status }
    }
    return { ok: false, code: 'busy' }
  }
  const row = bookings.find((x) => x.id === bookingId)
  if (!row) return { ok: false, code: 'no-booking' }
  const paidBefore = row.paidPaise ?? 0
  if (!Number.isInteger(paidBefore) || paidBefore < 0 || !Number.isInteger(row.amountPaise) || row.amountPaise <= 0) {
    return { ok: false, code: 'invalid' }
  }
  const paidPaise = Math.max(0, paidBefore - amountPaise)
  row.paidPaise = paidPaise
  if (row.status === 'pending' || row.status === 'paid') {
    row.status = paidPaise >= row.amountPaise ? 'paid' : 'pending'
  }
  return { ok: true, paidPaise, status: row.status }
}

// Void a just-written manual payment row when the matching booking credit
// could not land, so a failed record call never leaves captured money behind.
export async function voidPaymentRow(paymentId) {
  if (typeof paymentId !== 'string' || !paymentId) return false
  if (provider() === 'atlas') {
    const db = await getDb()
    const upd = await db
      .collection('payments')
      .updateOne(
        { _id: paymentId, status: { $in: ['captured', 'created'] } },
        { $set: { status: 'failed' } },
      )
    return updateApplied(upd)
  }
  const row = payments.find((p) => p.id === paymentId)
  if (!row || (row.status !== 'captured' && row.status !== 'created')) return false
  row.status = 'failed'
  return true
}

// Add money to one booking. Returns the new paid amount and status.
export async function bumpBookingPaid(bookingId, amountPaise) {
  const result = await creditBookingPaid(bookingId, amountPaise)
  return result.ok ? { paidPaise: result.paidPaise, status: result.status } : null
}

// Counter sale rows (a booking + its payment). The doorway owns the
// store, so callers never import the mock files themselves — one writer,
// one truth, whichever provider is running.
export async function saveCounterRows(bookingDocs, paymentDocs) {
  if (provider() === 'atlas') {
    const db = await getDb()
    for (const p of paymentDocs) {
      await db.collection('payments').insertOne({
        _id: p.id,
        bookingId: p.bookingId,
        orderId: p.orderId,
        razorpayPaymentId: p.razorpayPaymentId,
        amountPaise: p.amountPaise,
        currency: 'INR',
        status: p.status,
        method: p.method,
        createdAt: p.createdAt,
      })
    }
    for (const b of bookingDocs) {
      await db.collection('bookings').insertOne({
        _id: b.id,
        userPhone: b.userPhone,
        customerName: b.customerName,
        sportSlug: b.sportSlug,
        date: b.date,
        courtId: b.courtId,
        slotStart: b.slotStart,
        slotEnd: b.slotEnd,
        status: b.status,
        amountPaise: b.amountPaise,
        advancePaise: b.advancePaise,
        paidPaise: b.paidPaise,
        paymentMode: b.paymentMode,
        orderId: b.orderId,
        createdAt: b.createdAt,
      })
    }
    return
  }
  for (const p of paymentDocs) payments.push(p)
  for (const b of bookingDocs) bookings.push(b)
}

// Counter extras: one order-level charge per extra, plus (for cash/GPay)
// the captured payment row the existing staff extra-charge writer makes.
// `pendingBookingId` is set only when an extra is left for the app; it
// keeps that paid booking in the active money view.
export async function saveCounterExtras(chargeDocs, paymentDocs, { pendingBookingId } = {}) {
  if (provider() === 'atlas') {
    const db = await getDb()
    for (const c of chargeDocs) {
      await db.collection('extraCharges').insertOne({
        _id: c.id,
        bookingId: c.bookingId,
        ...(c.orderId ? { orderId: c.orderId } : {}),
        label: c.label,
        amountPaise: c.amountPaise,
        recordedBy: c.recordedBy,
        paymentMode: c.paymentMode,
        status: c.status,
        createdAt: c.createdAt,
      })
    }
    for (const p of paymentDocs) {
      await db.collection('payments').insertOne({
        _id: p.id,
        bookingId: p.bookingId,
        chargeId: p.chargeId,
        razorpayPaymentId: p.razorpayPaymentId,
        amountPaise: p.amountPaise,
        currency: 'INR',
        status: p.status,
        method: p.method,
        createdAt: p.createdAt,
      })
    }
    if (pendingBookingId) {
      await db.collection('bookings').updateOne({ _id: pendingBookingId }, { $set: { hasPendingCharges: true } })
    }
    return
  }
  for (const c of chargeDocs) extraCharges.push(extraChargeSchema.parse(c))
  for (const p of paymentDocs) payments.push(p)
  if (pendingBookingId) {
    const bk = bookings.find((x) => x.id === pendingBookingId)
    if (bk) bk.hasPendingCharges = true
  }
}

// Roll back a counter batch that failed halfway. Slot payments are deleted
// here (a refused sale leaves no money row); Atlas callers may prefer to
// keep failed slot payments for forensics — this is the counter-safe path.
/**
 * @param {{
 *   bookingIds?: string[],
 *   paymentIds?: string[],
 *   chargeIds?: string[],
 *   chargePaymentIds?: string[],
 *   orderId?: string | null,
 * }} [options]
 */
export async function removeCounterRows({ bookingIds = [], paymentIds = [], chargeIds = [], chargePaymentIds = [], orderId = null } = {}) {
  if (provider() === 'atlas') {
    const db = await getDb()
    if (paymentIds.length) await db.collection('payments').deleteMany({ _id: { $in: paymentIds } })
    if (chargePaymentIds.length) await db.collection('payments').deleteMany({ _id: { $in: chargePaymentIds } })
    if (chargeIds.length) await db.collection('extraCharges').deleteMany({ _id: { $in: chargeIds } })
    if (bookingIds.length) await db.collection('bookings').deleteMany({ _id: { $in: bookingIds } })
    if (orderId) await db.collection('orders').deleteOne({ _id: orderId })
    return
  }
  const payIds = new Set([...paymentIds, ...chargePaymentIds])
  if (payIds.size) {
    for (let i = payments.length - 1; i >= 0; i -= 1) {
      if (payIds.has(payments[i].id)) payments.splice(i, 1)
    }
  }
  if (chargeIds.length) {
    const chargeSet = new Set(chargeIds)
    for (let i = extraCharges.length - 1; i >= 0; i -= 1) {
      if (chargeSet.has(extraCharges[i].id)) extraCharges.splice(i, 1)
    }
  }
  if (bookingIds.length) {
    const bookingSet = new Set(bookingIds)
    for (let i = bookings.length - 1; i >= 0; i -= 1) {
      if (bookingSet.has(bookings[i].id)) bookings.splice(i, 1)
    }
  }
  if (orderId) {
    const at = orders.findIndex((o) => o.id === orderId)
    if (at >= 0) orders.splice(at, 1)
  }
}

export async function getOrderById(orderId) {
  if (provider() === 'atlas') {
    const { getDb } = await import('../lib/db')
    const db = await getDb()
    const doc = await db.collection('orders').findOne({ _id: orderId })
    if (!doc) return null
    const { _id, ...rest } = doc
    return { ...rest, id: String(_id) }
  }
  return orders.find((o) => o.id === orderId) ?? null
}

export async function getOrdersByIds(ids) {
  const wanted = [...new Set(ids.filter(Boolean))]
  if (wanted.length === 0) return []
  if (provider() === 'atlas') {
    const db = await getDb()
    const docs = await db.collection('orders').find({ _id: { $in: wanted } }).toArray()
    return docs.map((d) => {
      const { _id, ...rest } = d
      return { ...rest, id: String(_id) }
    })
  }
  return orders.filter((o) => wanted.includes(o.id))
}

// Cancel bookings by id (one order, one slot, or many). The doorway
// owns the store, so the change is visible to every reader. Returns the
// rows that were actually changed.
export async function setBookingsCancelled(ids, reason) {
  const wanted = [...new Set(ids.filter(Boolean))]
  if (wanted.length === 0) return []
  if (provider() === 'atlas') {
    const db = await getDb()
    await db
      .collection('bookings')
      .updateMany(
        { _id: { $in: wanted } },
        reason ? { $set: { status: 'cancelled', cancelReason: reason } } : { $set: { status: 'cancelled' } },
      )
    const docs = await db.collection('bookings').find({ _id: { $in: wanted } }).toArray()
    return docs.map((d) => bookingSchema.parse(toPlain(d)))
  }
  const changed = []
  for (const row of bookings) {
    if (!wanted.includes(row.id)) continue
    row.status = 'cancelled'
    if (reason) row.cancelReason = reason
    changed.push(bookingSchema.parse(row))
  }
  return changed
}

// Restore bookings by id. Rows carry the status they must return to
// (paid when the money covers the slot, pending otherwise); the cancel
// reason is cleared. The doorway owns the store.
export async function setBookingsRestored(rows) {
  if (rows.length === 0) return []
  if (provider() === 'atlas') {
    const db = await getDb()
    for (const r of rows) {
      await db.collection('bookings').updateOne({ _id: r.id }, { $set: { status: r.status }, $unset: { cancelReason: '' } })
    }
    return getBookingsByIds(rows.map((r) => r.id))
  }
  for (const r of rows) {
    const row = bookings.find((b) => b.id === r.id)
    if (!row) continue
    row.status = r.status
    delete row.cancelReason
  }
  return getBookingsByIds(rows.map((r) => r.id))
}

// Every booking of one order (the rows carry the order id).
export async function getBookingsByOrderId(orderId) {
  if (provider() === 'atlas') {
    const db = await getDb()
    const docs = await db.collection('bookings').find({ orderId }).toArray()
    return docs.map((d) => bookingSchema.parse(toPlain(d)))
  }
  return bookings.filter((b) => b.orderId === orderId).map((b) => bookingSchema.parse(b))
}

// Counter search: a name, or any run of digits from the phone. Staff
// rarely have the full number — the last four are enough. Atlas matches
// with a regex (fine at venue scale); the mock filters in memory.
export async function searchBookings(q, { page = 1, limit = 1000 } = {}) {
  const term = String(q ?? '').trim()
  if (term.length === 0) return { items: [], total: 0, page: 1 }
  const digits = term.replace(/\D/g, '')
  const onlyDigits = digits.length >= 1 && /^[\d\s+()-]+$/.test(term)
  if (provider() === 'atlas') {
    const db = await getDb()
    const esc = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    let query
    if (onlyDigits) {
      query = { userPhone: { $regex: digits, $options: 'i' } }
    } else {
      const matchingUsers = await db
        .collection('users')
        .find({ username: { $regex: esc, $options: 'i' } })
        .project({ phone: 1 })
        .toArray()
      const phones = matchingUsers.map((u) => u.phone).filter(Boolean)
      query = { $or: [{ customerName: { $regex: esc, $options: 'i' } }, { userPhone: { $in: phones } }] }
    }
    const total = await db.collection('bookings').countDocuments(query)
    const docs = await db
      .collection('bookings')
      .find(query)
      .sort({ _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .toArray()
    return { items: docs.map((d) => bookingSchema.parse(toPlain(d))), total, page }
  }
  const { users } = await import('./mock/people/users.js')
  const needle = term.toLowerCase()
  const phones = users
    .filter((u) => (u.username ?? '').toLowerCase().includes(needle))
    .map((u) => u.phone)
    .filter(Boolean)
  const rows = bookings
    .filter((b) => {
      if (onlyDigits) return (b.userPhone ?? '').replace(/\D/g, '').includes(digits)
      return (b.customerName ?? '').toLowerCase().includes(needle) || phones.includes(b.userPhone)
    })
    .sort((a, b) => (a.id < b.id ? 1 : -1))
  return {
    items: rows.slice((page - 1) * limit, page * limit).map((b) => bookingSchema.parse(b)),
    total: rows.length,
    page,
  }
}

// Every booking of one day, newest first.
export async function getOrdersByDate(date) {
  if (provider() === 'atlas') {
    const { getDb } = await import('../lib/db')
    const db = await getDb()
    const docs = await db.collection('orders').find({ date }).sort({ createdAt: -1 }).toArray()
    return docs.map((d) => {
      const { _id, ...rest } = d
      return { ...rest, id: String(_id) }
    })
  }
  return orders.filter((o) => o.date === date).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
}

// Orders of one phone (staff search).
export async function getOrdersByPhone(phone) {
  if (provider() === 'atlas') {
    const { getDb } = await import('../lib/db')
    const db = await getDb()
    const docs = await db.collection('orders').find({ userPhone: phone }).sort({ createdAt: -1 }).toArray()
    return docs.map((d) => {
      const { _id, ...rest } = d
      return { ...rest, id: String(_id) }
    })
  }
  return orders.filter((o) => o.userPhone === phone).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
}

// Whole-order receipt: the order row plus every booking and payment
// that belongs to it.
export async function getOrderReceipt(orderId) {
  if (provider() === 'atlas') {
    const db = await getDb()
    const payDocs = await db.collection('payments').find({ orderId }).toArray()
    if (payDocs.length === 0) return null
    const bookingIds = [...new Set(payDocs.map((p) => p.bookingId))]
    const bookDocs = await db
      .collection('bookings')
      .find({ _id: { $in: bookingIds } })
      .toArray()
    return {
      orderId,
      bookings: bookDocs.map((d) => bookingSchema.parse(toPlain(d))),
      payments: payDocs.map((d) => paymentSchema.parse(toPlain(d))),
    }
  }
  const found = payments.filter((p) => p.orderId === orderId)
  if (found.length === 0) return null
  const ids = [...new Set(found.map((p) => p.bookingId))]
  return {
    orderId,
    bookings: bookings.filter((b) => ids.includes(b.id)).map((b) => bookingSchema.parse(b)),
    payments: found.map((p) => paymentSchema.parse(p)),
  }
}

export async function getExtraChargesByBooking(bookingId) {
  if (provider() === 'atlas') {
    const db = await getDb()
    const docs = await db.collection('extraCharges').find({ bookingId }).toArray()
    return docs.map((d) => extraChargeSchema.parse(toPlain(d)))
  }
  return extraCharges.filter((x) => x.bookingId === bookingId).map((x) => extraChargeSchema.parse(x))
}

export async function getRefundsByBooking(bookingId) {
  if (provider() === 'atlas') {
    const db = await getDb()
    const docs = await db.collection('refunds').find({ bookingId }).toArray()
    return docs.map((d) => refundSchema.parse(toPlain(d)))
  }
  return refunds.filter((x) => x.bookingId === bookingId).map((x) => refundSchema.parse(x))
}

// ── Home ─────────────────────────────────────────────

export const getHomeHero = cache(async () => {
  if (provider() === 'atlas') {
    const db = await getDb()
    const doc = await db.collection('siteContent').findOne({ slug: 'home-hero' })
    if (!doc) throw new Error('home-hero content is missing')
    const plain = toPlain(doc)
    const hero = homeHeroSchema.parse(plain.hero)
    return {
      hero,
      slideSeconds: hero.slideSeconds,
      sections: homeSectionsSchema.parse(plain.sections),
    }
  }
  const hero = homeHeroSchema.parse(homeHero)
  return {
    hero,
    slideSeconds: hero.slideSeconds,
    sections: homeSectionsSchema.parse(homeSections),
  }
})

export const getTestimonials = cache(async () => {
  if (provider() === 'atlas') {
    const db = await getDb()
    const docs = await db
      .collection('testimonials')
      .find({})
      .sort({ order: 1, _id: 1 })
      .toArray()
    return docs.map((d) => testimonialSchema.parse(toPlain(d)))
  }
  return testimonials.map((t) => testimonialSchema.parse(t))
})

// ── About page ──────────────────────────────────────

export const getAboutHero = cache(async () => {
  if (provider() === 'atlas') {
    const db = await getDb()
    const doc = await db.collection('siteContent').findOne({ slug: 'about-hero' })
    if (!doc) throw new Error('about-hero content is missing')
    const plain = toPlain(doc)
    return {
      hero: aboutHeroSchema.parse(plain.hero),
      video: aboutVideoSchema.parse(plain.video),
      owner: aboutOwnerSchema.parse(plain.owner),
      faq: aboutFaqSchema.parse(plain.faq),
      closer: aboutCloserSchema.parse(plain.closer),
    }
  }
  return {
    hero: aboutHeroSchema.parse(aboutHero),
    video: aboutVideoSchema.parse(aboutVideo),
    owner: aboutOwnerSchema.parse(aboutOwner),
    faq: aboutFaqSchema.parse(aboutFaq),
    closer: aboutCloserSchema.parse(aboutCloser),
  }
})

// ── Public pages (dedicated modules) ─────────────

export const getEventsPage = cache(async () => {
  if (provider() === 'atlas') {
    const db = await getDb()
    const doc = await db.collection('siteContent').findOne({ slug: 'events-page' })
    if (!doc) throw new Error('events-page content is missing')
    return eventsPageSchema.parse(toPlain(doc).page)
  }
  return eventsPageSchema.parse(eventsPage)
})

// ── UI strings ─────────────────────────────────────────

// Deep-merge Atlas copy over the mock defaults: a doc seeded before a
// new key ships still renders (with the mock word) instead of throwing
// a ZodError and 500ing every page. Seeding refreshes the words later.
export function mergeUi(base, override) {
  if (Array.isArray(base)) return Array.isArray(override) ? override : base
  if (base && typeof base === 'object') {
    const out = { ...base }
    if (override && typeof override === 'object' && !Array.isArray(override)) {
      for (const key of Object.keys(override)) {
        out[key] = key in base ? mergeUi(base[key], override[key]) : override[key]
      }
    }
    return out
  }
  return override === undefined ? base : override
}

export const getUi = cache(async () => {
  if (provider() === 'atlas') {
    const db = await getDb()
    const doc = await db.collection('settings').findOne({ _id: 'ui' })
    if (!doc) throw new Error('ui strings document is missing')
    const merged = mergeUi(ui, toPlain(doc).ui)
    // Nav is code-owned: labels, icons, order and role visibility ship with
    // the build. Older database UI docs still carry retired tabs ("Console",
    // the old /super-admin landing), so never let them re-enter the menu.
    merged.staffTabs = ui.staffTabs ?? []
    return uiSchema.parse(merged)
  }
  return uiSchema.parse(ui)
})

// ── Enquiries + disabled days ────────────────────────

export const getEnquiryPage = cache(async () => {
  if (provider() === 'atlas') {
    const db = await getDb()
    const doc = await db.collection('siteContent').findOne({ slug: 'enquiry-page' })
    if (!doc) throw new Error('enquiry-page content is missing')
    return enquiryPageSchema.parse(toPlain(doc).page)
  }
  return enquiryPageSchema.parse(enquiryPage)
})

export const getRegisterPage = cache(async () => {
  if (provider() === 'atlas') {
    const db = await getDb()
    const doc = await db.collection('siteContent').findOne({ slug: 'register-page' })
    if (!doc) throw new Error('register-page content is missing')
    // New form fields ship with code defaults; older content documents keep
    // overriding the copy they already carry.
    return registerPageSchema.parse(mergeUi(registerPage, toPlain(doc).page))
  }
  return registerPageSchema.parse(registerPage)
})

export const getLoginPage = cache(async () => {
  if (provider() === 'atlas') {
    const db = await getDb()
    const doc = await db.collection('siteContent').findOne({ slug: 'login-page' })
    if (!doc) throw new Error('login-page content is missing')
    return loginPageSchema.parse(toPlain(doc).page)
  }
  return loginPageSchema.parse(loginPage)
})

export const getSuperAdminLoginPage = cache(async () => {
  if (provider() === 'atlas') {
    const db = await getDb()
    const doc = await db.collection('siteContent').findOne({ slug: 'super-admin-login' })
    if (!doc) throw new Error('super-admin-login content is missing')
    return superAdminLoginPageSchema.parse(toPlain(doc).page)
  }
  return superAdminLoginPageSchema.parse(superAdminLoginPage)
})

export const getAdminLoginPage = cache(async () => {
  if (provider() === 'atlas') {
    try {
      const db = await getDb()
      const doc = await db.collection('siteContent').findOne({ slug: 'admin-login' })
      if (doc) return superAdminLoginPageSchema.parse(toPlain(doc).page)
    } catch {
      // Fall back to the built-in copy if the optional document is absent.
    }
  }
  return superAdminLoginPageSchema.parse(adminLoginPage)
})

export async function getEnquiries() {
  if (provider() === 'atlas') {
    const db = await getDb()
    const docs = await db.collection('enquiries').find({}).sort({ createdAt: -1 }).toArray()
    return docs.map((d) => enquirySchema.parse(toPlain(d)))
  }
  return enquiries.map((e) => enquirySchema.parse(e))
}

export async function getDisabledDays() {
  if (provider() === 'atlas') {
    const db = await getDb()
    const docs = await db.collection('disabledDays').find({}).toArray()
    return docs.map((d) => disabledDaySchema.parse(toPlain(d)))
  }
  return disabledDays.map((d) => disabledDaySchema.parse(d))
}

export const getClosures = cache(async () => {
  if (provider() === 'atlas') {
    const db = await getDb()
    const docs = await db.collection('closures').find({}).toArray()
    return docs.map((d) => {
      const plain = toPlain(d)
      return { ...closureSchema.parse(plain), id: plain.id }
    })
  }
  return closures.map((c) => ({ ...closureSchema.parse(c), id: c.id ?? null }))
})

export async function isDateDisabled(date) {
  const days = await getDisabledDays()
  return days.some((d) => d.date === date)
}
