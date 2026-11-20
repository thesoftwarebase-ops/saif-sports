import { NextResponse } from 'next/server'

/*
 * GET /api/otp/inbox — dev-only peephole into pending OTPs (codes included).
 * Lets automated checks complete a real register flow without reading the
 * server terminal. Refused in production; the Phase 7 dashboard never shows
 * OTPs. Same scaffolding philosophy as GET /api/enquiries.
 */

export async function GET() {
  if (process.env.NODE_ENV === 'production') {
    return NextResponse.json({ ok: false }, { status: 404 })
  }
  const { getMockInbox } = await import('@/lib/notify.js')
  try {
    return NextResponse.json({ ok: true, items: getMockInbox() })
  } catch {
    return NextResponse.json({ ok: false }, { status: 404 })
  }
}
