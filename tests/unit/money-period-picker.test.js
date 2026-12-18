import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import {
  MoneyPeriodPicker,
  MonthPickerPanel,
  YearPickerPanel,
  pickerYearWindowStart,
} from '@/components/super-admin/money-period-picker'
import { ui } from '@/data/mock/ui.js'
import { uiSchema } from '@/data/schemas.js'

const copy = ui.money

function renderPicker(overrides = {}) {
  return renderToStaticMarkup(
    createElement(MoneyPeriodPicker, {
      year: 2026,
      monthIdx: 11,
      today: '2026-12-18',
      onMonth: () => {},
      onToday: () => {},
      copy,
      ...overrides,
    }),
  )
}

function buttonFor(html, attribute) {
  return html.match(new RegExp(`<button[^>]*${attribute}[^>]*>[\\s\\S]*?</button>`))?.[0] ?? ''
}

describe('MoneyPeriodPicker', () => {
  it('puts labelled month and year picker triggers beside the month arrows and Today', () => {
    const html = renderPicker()
    expect(html).toContain('aria-label="Month: December 2026"')
    expect(html).toContain('aria-label="Year: 2026"')
    expect(html).toContain('aria-label="Previous month"')
    expect(html).toContain('aria-label="Next month"')
    expect(html).toContain(`aria-label="${copy.calendarNavLabel}"`)
    expect(html.match(/aria-haspopup="dialog"/g)).toHaveLength(2)
    expect(html.match(/aria-expanded="false"/g)).toHaveLength(2)
    expect(html).not.toContain('role="dialog"')
    expect(html).toContain(copy.todayLabel)
  })

  it('offers all twelve months with a tick on the chosen one and a dot on today', () => {
    const html = renderToStaticMarkup(
      createElement(MonthPickerPanel, {
        year: 2026,
        monthIdx: 10,
        todayYear: 2026,
        todayMonth: 11,
        copy,
        onPickMonth: () => {},
      }),
    )
    expect(html).toContain(`aria-label="${copy.monthPickerHeading} 2026"`)
    expect(html.match(/aria-pressed="(true|false)"/g)).toHaveLength(12)
    const selected = buttonFor(html, 'aria-label="November 2026"')
    expect(selected).toContain('aria-pressed="true"')
    expect(selected).toContain('<svg')
    const today = buttonFor(html, 'aria-label="December 2026"')
    expect(today).toContain('aria-pressed="false"')
    expect(today).toContain('aria-current="date"')
    expect(today).toContain('rounded-full bg-red')
  })

  it('centres twelve years on the chosen one and marks the current year separately', () => {
    expect(pickerYearWindowStart(2026)).toBe(2021)
    const html = renderToStaticMarkup(
      createElement(YearPickerPanel, {
        year: 2024,
        todayYear: 2026,
        yearStart: pickerYearWindowStart(2024),
        copy,
        onPickYear: () => {},
        onStepYears: () => {},
      }),
    )
    expect(html).toContain('2019\u20132030')
    expect(html).toContain('aria-label="Earlier years"')
    expect(html).toContain('aria-label="Later years"')
    for (let year = 2019; year <= 2030; year++) {
      expect(html).toContain(`<span>${year}</span>`)
    }
    expect(html).not.toContain('<span>2031</span>')
    const selected = buttonFor(html, 'aria-pressed="true"')
    expect(selected).toContain('<span>2024</span>')
    expect(selected).toContain('<svg')
    const current = buttonFor(html, 'aria-current="date"')
    expect(current).toContain('<span>2026</span>')
    expect(current).toContain('aria-pressed="false"')
    expect(current).toContain('rounded-full bg-red')
  })

  it('ships every picker word through the shared UI schema', () => {
    const parsed = uiSchema.parse(ui)
    expect(parsed.money.monthPickerLabel).toBe('Month')
    expect(parsed.money.monthPickerHeading).toBe('Pick a month')
    expect(parsed.money.yearPickerHeading).toBe('Pick a year')
    expect(parsed.money.earlierYearsLabel).toBe('Earlier years')
    expect(parsed.money.laterYearsLabel).toBe('Later years')
    expect(parsed.money.calendarNavLabel).toBeTruthy()
  })
})
