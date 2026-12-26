import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }) => createElement('a', { href, ...rest }, children),
}))

import { MoneyBoard, MoneyDetailPopup, bookingActionLinks, buildMoneyCards } from '@/components/super-admin/money-board'
import { ui } from '@/data/mock/ui.js'

const TALLY_15 = {
  inOnline: 150000,
  inCash: 0,
  inGpay: 0,
  inTotal: 150000,
  inOpen: 0,
  inSettled: 150000,
  outTotal: 0,
  outCash: 0,
  outGpay: 0,
  outCount: 0,
  expected: 150000,
  expectedBooking: 150000,
  expectedSettled: 0,
  owed: 0,
  owedShut: 0,
  owedShutCount: 0,
  refundsOwed: 0,
  refundsOwedCount: 0,
  failedCount: 0,
  failedTotal: 0,
  gap: 0,
  bookings: 1,
}

const line = (slot) => ({
  section: 'in',
  method: 'online',
  player: 'Asha Rao',
  phone: '+919123456789',
  bookingId: 'bk-1',
  avatar: null,
  status: 'paid',
  bookingStatus: 'paid',
  shut: false,
  slot,
  orderId: 'ord-1',
  amount: 150000,
  total: 150000,
  paid: 150000,
  balance: 0,
  openExtras: 0,
  totalDue: 0,
  firstHand: 'online',
  note: '',
  tag: '',
  chargeLabel: '',
  extrasList: [],
  recordedBy: '',
  createdAt: '2026-12-14T10:00:00.000Z',
  refundAmount: 0,
  refundMethod: null,
  refundNote: '',
  refundRecordedBy: '',
})

const LINES = [
  line('Cricket / Football · Court 1 · 07:00–07:30'),
  line('Cricket / Football · Court 1 · 07:30–08:00'),
]

function render(overrides = {}) {
  return renderToStaticMarkup(
    createElement(MoneyBoard, {
      date: '2026-12-16',
      today: '2026-12-18',
      year: 2026,
      monthIdx: 11,
      days: {},
      monthLoading: false,
      monthFailed: false,
      onPickDate: () => {},
      onMonth: () => {},
      onMonthRetry: () => {},
      tally: TALLY_15,
      lines: LINES,
      gaps: { under: [], over: [] },
      dayLoading: false,
      dayFailed: false,
      slowDown: 0,
      onDayRetry: () => {},
      sports: [{ slug: 'cricket-football', name: 'Cricket / Football' }],
      pending: [],
      copy: ui.money,
      onRefresh: () => {},
      ...overrides,
    }),
  )
}

describe('MoneyDetailPopup booking buttons', () => {
  const multiOrderLines = [
    {
      ...line('Cricket / Football · Court 1 · 10:00–11:00'),
      section: 'owed',
      status: 'pending',
      bookingStatus: 'pending',
      bookingId: 'bk-mxyque1sf66f-0',
      orderId: 'order_UF6sElS6mZbM1M',
      player: 'Anish king',
      phone: '+919488990495',
      balance: 96000,
      totalDue: 146000,
    },
    {
      ...line('Cricket / Football · Court 1 · 11:00–12:00'),
      section: 'owed',
      status: 'pending',
      bookingStatus: 'pending',
      bookingId: 'bk-mxyque1sf66f-1',
      orderId: 'order_UF6sElS6mZbM1M',
      player: 'Anish king',
      phone: '+919488990495',
      balance: 96000,
      totalDue: 96000,
    },
  ]

  it('labels each booking button with its slot time instead of the booking id', () => {
    const [card] = buildMoneyCards(multiOrderLines)
    expect(card.bookingIds).toEqual(['bk-mxyque1sf66f-0', 'bk-mxyque1sf66f-1'])

    expect(bookingActionLinks(card, ui.money)).toEqual([
      { id: 'bk-mxyque1sf66f-0', label: 'Open booking · 10:00–11:00' },
      { id: 'bk-mxyque1sf66f-1', label: 'Open booking · 11:00–12:00' },
    ])

    const html = renderToStaticMarkup(
      createElement(MoneyDetailPopup, {
        dialogRef: { current: null },
        card,
        copy: ui.money,
        onClose: () => {},
      }),
    )
    expect(html).toContain('Open booking · 10:00–11:00')
    expect(html).toContain('Open booking · 11:00–12:00')
    // Detail rows keep the full IDs, but button labels never show raw suffixes.
    expect(html).not.toMatch(/Open booking[^<]*f66f/)
  })

  it('falls back to numbered labels when a booking has no slot text', () => {
    const noSlotLines = multiOrderLines.map((l) => ({ ...l, slot: '' }))
    const [card] = buildMoneyCards(noSlotLines)
    expect(bookingActionLinks(card, ui.money)).toEqual([
      { id: 'bk-mxyque1sf66f-0', label: 'Open booking 1' },
      { id: 'bk-mxyque1sf66f-1', label: 'Open booking 2' },
    ])

    const single = { ...card, bookingIds: [card.bookingIds[0]], lines: card.lines.filter((l) => l.bookingId === card.bookingIds[0]) }
    expect(bookingActionLinks(single, ui.money)).toEqual([
      { id: 'bk-mxyque1sf66f-0', label: 'Open booking' },
    ])
  })
})

describe('MoneyBoard selected-day header', () => {
  it('hides the previous day summary and counts while the next day loads', () => {
    const html = render({ dayLoading: true })
    expect(html).toContain('Wed · 16 December 2026')
    expect(html).toContain(ui.money.loadingLabel)
    expect(html).not.toContain('₹1,500')
    expect(html).not.toContain('1 orders')
    expect(html).not.toContain('2 Booked')
  })

  it('shows the loaded summary and booked count once the day arrives', () => {
    const html = render({ dayLoading: false })
    expect(html).toContain('1 orders · ₹1,500 Money in')
    expect(html).toContain('2 Booked')
  })
})
