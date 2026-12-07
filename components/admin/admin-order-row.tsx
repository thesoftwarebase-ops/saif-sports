'use client'

/*
 * One order, one line: when, who, what it is worth, what is still owed and
 * where to open it. Shared by the Admin console (ongoing orders), the weekly
 * calendar and the Admin bookings history so all three read identically.
 * Every word arrives via props - nothing hardcoded.
 */

import Link from 'next/link'
import { ChevronRight } from 'lucide-react'

export interface AdminOrderRowCopy {
  orderLabel: string
  customerLabel: string
  dueLabel: string
  paidLabel: string
  slotsLabel: string
  openOrderLabel: string
  statusPaid: string
  statusPending: string
  statusCancelled: string
  statusRefundDone: string
}

export interface AdminOrderRowData {
  id: string
  customerName: string
  sportName: string
  date: string
  slotTimes: string[]
  slots: number
  status: string
  paid: number
  due: number
  total: number
  chargeLines?: Array<{ id: string; amountPaise: number; status: string }>
}

const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN')}`

function statusTone(status: string) {
  if (status === 'paid') return 'bg-emerald-400/10 text-emerald-200 ring-emerald-400/40'
  if (status === 'pending') return 'bg-red/10 text-red-200 ring-red/400/40'
  if (status === 'refund-done') return 'bg-teal-400/10 text-teal-200 ring-teal-400/40'
  return 'bg-white/[0.06] text-white/55 ring-white/15'
}

export function AdminOrderRow({
  order,
  copy,
  hrefBase = '/admin',
  showDate = false,
}: {
  order: AdminOrderRowData
  copy: AdminOrderRowCopy
  hrefBase?: string
  showDate?: boolean
}) {
  const statusLabel =
    order.status === 'paid'
      ? copy.statusPaid
      : order.status === 'pending'
        ? copy.statusPending
        : order.status === 'refund-done'
          ? copy.statusRefundDone
          : copy.statusCancelled
  const openCharges = (order.chargeLines ?? []).filter((c) => c.status === 'pending')
  const chargesDue = openCharges.reduce((n, c) => n + c.amountPaise, 0)

  return (
    <div className="rounded-2xl bg-white/[0.03] px-3.5 py-3 ring-1 ring-white/[0.07] transition-colors hover:bg-white/[0.05]">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-[14px] font-extrabold text-white">
            {order.slotTimes.length > 0 ? order.slotTimes.join(', ') : order.sportName}
          </p>
          <p className="mt-0.5 truncate text-[12px] font-semibold text-white/50">
            {showDate ? `${order.date} · ` : ''}
            {order.sportName} · {order.customerName}
          </p>
          <p className="mt-1 text-[11px] font-bold text-white/35">
            {order.slots} {copy.slotsLabel}
            {openCharges.length > 0 ? ` · ${openCharges.length} extra` : ''}
          </p>
        </div>
        <span
          className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-[0.12em] ring-1 ${statusTone(order.status)}`}
        >
          {statusLabel}
        </span>
      </div>

      <div className="mt-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-[12px] font-bold tabular-nums">
          <span className="text-emerald-200">
            {copy.paidLabel} {inr(order.paid)}
          </span>
          {order.due > 0 && (
            <span className="text-red-200">
              {copy.dueLabel} {inr(order.due)}
            </span>
          )}
          {chargesDue > 0 && <span className="text-amber-200">+{inr(chargesDue)} extra</span>}
        </div>
        <Link
          href={`${hrefBase}/orders/${order.id}`}
          className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl bg-white/[0.06] px-3 text-[11px] font-extrabold text-white/75 ring-1 ring-white/10 transition-all hover:bg-white/[0.1] hover:text-white active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red"
        >
          {copy.openOrderLabel}
          <ChevronRight aria-hidden className="h-3.5 w-3.5" />
        </Link>
      </div>
    </div>
  )
}
