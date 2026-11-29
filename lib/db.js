import 'server-only'
import { MongoClient } from 'mongodb'

const uri = process.env.MONGODB_URI
const dbName = process.env.MONGODB_DB ?? 'saif-sports'

let clientPromise = null
let activeClient = null

function getClient() {
  if (!uri) {
    throw new Error('MONGODB_URI is not set. Set DATA_PROVIDER=mock or configure MONGODB_URI.')
  }
  if (!clientPromise) {
    const client = new MongoClient(uri, {
      maxPoolSize: 10,
      minPoolSize: 2,
      maxIdleTimeMS: 30000,
      retryWrites: true,
      serverSelectionTimeoutMS: 5000,
      readConcern: { level: 'majority' },
      writeConcern: { w: 'majority' },
    })
    activeClient = client
    clientPromise = client.connect()
  }
  return clientPromise
}

async function resetClient() {
  const stale = activeClient
  clientPromise = null
  activeClient = null
  if (stale) await stale.close().catch(() => {})
}

export async function getDb() {
  try {
    const client = await getClient()
    return client.db(dbName)
  } catch {
    // Atlas can move the primary and leave a stale pool. The old code kept
    // the rejected promise forever, so every request failed until a dev-server
    // restart. Drop it and retry once with a fresh client.
    await resetClient()
    const client = await getClient()
    return client.db(dbName)
  }
}

/** Normalize a Mongo doc: `_id` → `id`, drop internal fields. */
export function toPlain(doc) {
  if (!doc || typeof doc !== 'object') return doc
  const { _id, ...rest } = doc
  return { id: String(_id), ...rest }
}
