import 'server-only'
import { MongoClient } from 'mongodb'

const uri = process.env.MONGODB_URI
const dbName = process.env.MONGODB_DB ?? 'saif-sports'

let clientPromise = null

function getClient() {
  if (!uri) {
    throw new Error('MONGODB_URI is not set. Set DATA_PROVIDER=mock or configure MONGODB_URI.')
  }
  if (!clientPromise) {
    clientPromise = new MongoClient(uri, {
      maxPoolSize: 10,
      minPoolSize: 2,
      maxIdleTimeMS: 30000,
      retryWrites: true,
      serverSelectionTimeoutMS: 5000,
      readConcern: { level: 'majority' },
      writeConcern: { w: 'majority' },
    }).connect()
  }
  return clientPromise
}

export async function getDb() {
  const client = await getClient()
  return client.db(dbName)
}

/** Normalize a Mongo doc: `_id` → `id`, drop internal fields. */
export function toPlain(doc) {
  if (!doc || typeof doc !== 'object') return doc
  const { _id, ...rest } = doc
  return { id: String(_id), ...rest }
}
