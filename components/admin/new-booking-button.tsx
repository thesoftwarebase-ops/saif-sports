'use client'

/*
 * The Admin's counter booking, on the bookings console (BRIEF 7.1 / STACK
 * 15): the Admin books at the desk like the Super-Admin does - free
 * slots, the cash/GPay hand, and extra charges - but only the Admin's own
 * pages are in reach.
 *
 * The console keeps the day it shows on the URL, so the booking always
 * lands on the day that is on screen. After the sale the console rows are
 * asked to reload, so the new order appears straight away.
 */

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Plus } from 'lucide-react'
import { BookingSheet } from '@/components/admin/booking-sheet'
import type { BookingCourt, BookingSheetCopy } from '@/components/admin/booking-sheet'
import { authedFetch } from '@/components/lib/authed-fetch'

export function NewBookingButton({
  date,
  sports,
  copy,
  label,
}: {
  date: string
  sports: Array<{ slug: string; name: string }>
  copy: BookingSheetCopy
  label: string
}) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [day, setDay] = useState(date)
  const [warm, setWarm] = useState<{ key: string; courts: BookingCourt[] } | null>(null)

  // Availability is the slow read, so it is warmed in the background: the
  // sheet then opens with its slots already in hand.
  useEffect(() => {
    const slug = sports[0]?.slug
    if (!slug || !date) return
    let live = true
    const key = `${slug}|${date}`
    void (async () => {
      try {
        const res = await authedFetch(`/api/availability?sport=${encodeURIComponent(slug)}&date=${date}`, {
          session: true,
        })
        const data = await res.json().catch(() => null)
        if (!live) return
        setWarm({
          key,
          courts: (data?.courts ?? []).map((c: { id: string; name: string; slots: BookingCourt['slots'] }) => ({
            id: c.id,
            name: c.name,
            slots: c.slots ?? [],
          })),
        })
      } catch {
        // The sheet fetches for itself if the warm-up failed.
      }
    })()
    return () => {
      live = false
    }
  }, [sports, date])

  const show = () => {
    // The console moves the day on the URL as the staff browse, so the
    // booking must follow the day on screen.
    let picked = date
    try {
      const q = new URLSearchParams(window.location.search).get('date')
      if (q && /^\d{4}-\d{2}-\d{2}$/.test(q)) picked = q
    } catch {
      // The URL is decoration; the default day is fine.
    }
    setDay(picked)
    setOpen(true)
  }

  return (
    <>
      <button
        type="button"
        onClick={show}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-red px-4 text-[13px] font-extrabold text-white shadow-[0_10px_30px_rgba(220,38,38,0.4)] transition-all hover:brightness-110 active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        <Plus aria-hidden className="h-4 w-4" />
        {label}
      </button>
      {open && (
        <BookingSheet
          date={day}
          sports={sports}
          copy={copy}
          warm={warm}
          onClose={() => setOpen(false)}
          onCreated={() => {
            setOpen(false)
            try {
              window.dispatchEvent(new Event('saif-bookings-changed'))
            } catch {
              // The refresh below still repaints the page.
            }
            router.refresh()
          }}
        />
      )}
    </>
  )
}
