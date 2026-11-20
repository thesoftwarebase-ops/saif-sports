import { NextResponse } from 'next/server'

export async function GET() {
  let db = 'mock'
  if (process.env.DATA_PROVIDER === 'atlas') {
    try {
      const { getDb } = await import('@/lib/db')
      await getDb()
      db = 'connected'
    } catch {
      db = 'unreachable'
    }
  }
  const healthy = db !== 'unreachable'
  return NextResponse.json(
    {
      status: healthy ? 'ok' : 'degraded',
      provider: process.env.DATA_PROVIDER ?? 'mock',
      db,
      time: new Date().toISOString(),
    },
    { status: healthy ? 200 : 503 },
  )
}
