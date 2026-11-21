import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'

async function staffSession() {
  const jar = await cookies()
  const { sessionUser } = await import('@/lib/auth.js')
  const session = await sessionUser(jar.get('saif_access')?.value)
  if (!session || (session.role !== 'admin' && session.role !== 'super-admin')) return null
  return session
}

export async function GET(request: Request) {
  const session = await staffSession()
  if (!session) return NextResponse.json({ ok: false, code: 'unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const from = searchParams.get('from') ?? ''
  const to = searchParams.get('to') ?? ''
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) {
    return NextResponse.json({ ok: false, code: 'invalid' }, { status: 422 })
  }

  try {
    const { getBookingMonthCounts } = await import('@/data/site')
    const counts = await getBookingMonthCounts({ from, to })
    const dates: Record<string, { active: number; completed: number }> = {}
    for (const [date, c] of counts) dates[date] = c as { active: number; completed: number }
    return NextResponse.json({ ok: true, dates }, { status: 200 })
  } catch {
    return NextResponse.json({ ok: false, code: 'store-failed' }, { status: 503 })
  }
}
