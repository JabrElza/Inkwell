import test from 'node:test'
import assert from 'node:assert/strict'
import { resolveHolidayTheme } from '../src/lib/holidayTheme.js'

test('Auto selects holiday seasons and normal appearance', () => {
  for (const [date, expected] of [['2026-11-19','thanksgiving'], ['2026-12-20','christmas'], ['2026-12-31','new_years'], ['2027-01-07','new_years'], ['2027-01-08','default'], ['2027-02-15','default']]) {
    assert.equal(resolveHolidayTheme('auto', new Date(`${date}T12:00:00`)), expected)
  }
})
test('Manual selection overrides the calendar', () => {
  for (const value of ['default','thanksgiving','christmas','new_years']) assert.equal(resolveHolidayTheme(value, new Date('2026-12-20T12:00:00')), value)
})
