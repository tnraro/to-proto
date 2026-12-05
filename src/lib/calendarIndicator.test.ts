import { describe, expect, test } from 'bun:test'
import { parseCalendarIndicator } from './calendarIndicator'

describe('parseCalendarIndicator', () => {
  test('defaults to summary when absent', () => {
    expect(parseCalendarIndicator(null)).toBe('summary')
  })

  test('keeps valid values as-is', () => {
    expect(parseCalendarIndicator('summary')).toBe('summary')
    expect(parseCalendarIndicator('count')).toBe('count')
    expect(parseCalendarIndicator('pie')).toBe('pie')
  })

  test('migrates the legacy boolean value: 1 → pie', () => {
    expect(parseCalendarIndicator('1')).toBe('pie')
  })

  test('migrates the legacy boolean value: 0 → summary', () => {
    expect(parseCalendarIndicator('0')).toBe('summary')
  })

  test('falls back to the default for unknown values', () => {
    expect(parseCalendarIndicator('foo')).toBe('summary')
  })
})
