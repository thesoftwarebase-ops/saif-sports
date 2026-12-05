/**
 * Index + seed migration (STACK §3).
 *
 * Run: `npm run migrate`
 * - Creates every collection index. Idempotent — safe to re-run.
 * - Marks the oldest existing Super-Admin as the Main Super-Admin when no
 *   main exists yet. On a fresh database, run `npm run main-admin` once to
 *   create the first Main Super-Admin — no credentials live in `.env`.
 */
const { MongoClient } = require('mongodb')

// Local convenience: load .env when vars aren't already set (production
// env wins — nothing here overrides it).
try {
  const fs = require('fs')
  const path = require('path')
  const envFile = path.join(__dirname, '..', '.env')
  if (fs.existsSync(envFile)) {
    for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
      if (!line || line.startsWith('#')) continue
      const i = line.indexOf('=')
      if (i < 0) continue
      const key = line.slice(0, i)
      let value = line.slice(i + 1)
      if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1)
      if (!(key in process.env)) process.env[key] = value
    }
  }
} catch {
  // No local .env — fall through to the process environment.
}

const uri = process.env.MONGODB_URI
const dbName = process.env.MONGODB_DB ?? 'saif-sports'

if (!uri) {
  console.error('MONGODB_URI is not set. Skipping migration (mock mode).')
  process.exit(0)
}

const client = new MongoClient(uri, {
  maxPoolSize: 10,
  minPoolSize: 2,
  maxIdleTimeMS: 30000,
  retryWrites: true,
  serverSelectionTimeoutMS: 5000,
})

async function main() {
  await client.connect()
  const db = client.db(dbName)

  // ── Indexes ──────────────────────────────────────
  await db.collection('users').createIndex({ phone: 1 }, { unique: true })
  await db.collection('users').createIndex({ email: 1 }, { unique: true, sparse: true })
  // Admins log in with phone; Super-Admins keep email. Both identifiers are
  // optional per role, so the unique indexes must be sparse.
  const adminIndexes = await db.collection('admins').listIndexes().toArray()
  const emailIndex = adminIndexes.find((ix) => ix.name === 'email_1')
  if (emailIndex && !emailIndex.sparse) await db.collection('admins').dropIndex('email_1')
  await db.collection('admins').createIndex({ email: 1 }, { unique: true, sparse: true })
  await db.collection('admins').createIndex({ phone: 1 }, { unique: true, sparse: true })
  // Exactly one Main Super-Admin. Existing rows without the field stay out
  // of the partial index; the promotion below sets the first one.
  await db.collection('admins').createIndex(
    { isMainSuperAdmin: 1 },
    {
      unique: true,
      partialFilterExpression: { isMainSuperAdmin: true },
      name: 'one_main_super_admin',
    },
  )
  await db.collection('sports').createIndex({ slug: 1 }, { unique: true })
  await db.collection('courts').createIndex({ sportId: 1, order: 1 })
  await db.collection('slotPrices').createIndex({ courtId: 1, date: 1, slotStart: 1 }, { unique: true })

  // Partial unique: only one ACTIVE hold per slot. Expired holds coexist.
  // The filter embeds a timestamp, so re-creating it every run would
  // collide with the existing same-named index — create once, skip after.
  // (An older timestamp only widens the covered set; active holds always
  // expire in the future, so they stay covered either way.)
  const holdIndexes = await db.collection('slotHolds').listIndexes().toArray()
  if (!holdIndexes.some((ix) => ix.name === 'active_hold_unique')) {
    await db.collection('slotHolds').createIndex(
      { courtId: 1, date: 1, slotStart: 1 },
      {
        unique: true,
        partialFilterExpression: { expiresAt: { $gt: new Date() } },
        name: 'active_hold_unique',
      },
    )
  }
  // TTL is cleanup only. Availability queries always filter expiresAt > now.
  await db.collection('slotHolds').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })

  // One live booking per slot. Cancelled / refund-done rows stay as
  // history but never block a resale (same guard shape as holds).
  const bookingIndexes = await db.collection('bookings').listIndexes().toArray()
  if (!bookingIndexes.some((ix) => ix.name === 'booked_slot_unique')) {
    await db.collection('bookings').createIndex(
      { courtId: 1, date: 1, slotStart: 1 },
      {
        unique: true,
        partialFilterExpression: { status: { $in: ['pending', 'paid'] } },
        name: 'booked_slot_unique',
      },
    )
  }

  await db.collection('bookings').createIndex({ userPhone: 1, date: -1 })
  await db.collection('bookings').createIndex({ date: 1, courtId: 1, status: 1 })
  await db.collection('bookings').createIndex({ status: 1, _id: -1 })
  await db.collection('bookings').createIndex({ date: 1, status: 1, _id: -1 })
  await db.collection('bookings').createIndex({ status: 1, paidPaise: 1, unpaidExpiresAt: 1 })
  // One sale, many slots: the slot rows carry the order id, so an order's
  // bookings read in one indexed query.
  await db.collection('bookings').createIndex({ orderId: 1 })
  await db.collection('payments').createIndex({ bookingId: 1 })
  // One gateway payment can cover EVERY slot in an order, so uniqueness
  // must be (gateway payment, booking), never the gateway id alone. The
  // old single-field unique index silently dropped the second slot's
  // payment row and split the sale in the staff list.
  const paymentIndexes = await db.collection('payments').listIndexes().toArray()
  if (paymentIndexes.some((ix) => ix.name === 'razorpayPaymentId_1' && ix.unique)) {
    await db.collection('payments').dropIndex('razorpayPaymentId_1')
  }
  const paymentBookingIndex = paymentIndexes.find((ix) => ix.name === 'razorpay_payment_booking_unique')
  if (!paymentBookingIndex) {
    await db.collection('payments').createIndex(
      { razorpayPaymentId: 1, bookingId: 1 },
      { unique: true, name: 'razorpay_payment_booking_unique' },
    )
  }
  await db.collection('payments').createIndex({ createdAt: -1 })
  await db.collection('paymentLogs').createIndex({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 3600 })
  await db.collection('extraCharges').createIndex({ bookingId: 1 })
  // An order-level charge lives with the order; this finds them by order.
  await db.collection('extraCharges').createIndex({ orderId: 1 }, { sparse: true })
  await db.collection('refunds').createIndex({ bookingId: 1 }, { unique: true })
  // Orders are real rows: a day's list, a phone search, and one receipt.
  await db.collection('orders').createIndex({ date: 1, createdAt: -1 })
  await db.collection('orders').createIndex({ userPhone: 1, createdAt: -1 })
  // "This cart was already handled" records only matter for a short retry
  // window — they must not pile up forever.
  await db.collection('manualIdem').createIndex({ createdAt: 1 }, { expireAfterSeconds: 24 * 3600 })
  await db.collection('enquiries').createIndex({ createdAt: -1 })
  await db.collection('refreshTokens').createIndex({ tokenHash: 1 }, { unique: true })
  await db.collection('refreshTokens').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
  await db.collection('auditLogs').createIndex({ createdAt: 1 }, { expireAfterSeconds: 365 * 24 * 3600 })
  await db.collection('auditLogs').createIndex({ actor: 1 })
  await db.collection('disabledDays').createIndex({ date: 1 }, { unique: true })
  await db.collection('closures').createIndex({ date: 1, sport: 1, court: 1, start: 1, end: 1 }, { unique: true })

  // One-time move: venue-wide disabled days become all-sports closures.
  // Runs only while closures is empty — never duplicates. Old rows stay
  // until every reader switches (separate step).
  if ((await db.collection('closures').countDocuments()) === 0) {
    const olds = await db.collection('disabledDays').find({}).toArray()
    for (const o of olds) {
      await db.collection('closures').insertOne({
        date: o.date,
        note: o.note,
        sport: null,
        court: null,
        start: null,
        end: null,
        movedFrom: 'disabledDays',
        createdAt: new Date(),
      })
    }
  }

  // ── One Main Super-Admin ────────────────────────
  // Credentials never come from `.env`. On an existing database the oldest
  // Super-Admin becomes Main; on a fresh database use `npm run main-admin`.
  const main = await db.collection('admins').findOne({ isMainSuperAdmin: true })
  if (main) {
    console.log(`Main Super-Admin: ${main.email}`)
  } else {
    const oldest = await db
      .collection('admins')
      .findOne({ role: 'super-admin' }, { sort: { createdAt: 1, _id: 1 } })
    if (oldest) {
      await db.collection('admins').updateOne(
        { _id: oldest._id },
        { $set: { isMainSuperAdmin: true, updatedAt: new Date() } },
      )
      console.log(`Marked Main Super-Admin: ${oldest.email}`)
    } else {
      console.log('No Super-Admin yet. Run `npm run main-admin` to create the Main Super-Admin.')
    }
  }

  console.log('Migration complete.')
  await client.close()
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
