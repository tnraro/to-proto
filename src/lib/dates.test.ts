import { describe, expect, test } from 'bun:test'
import { addDays, dayLabel, startOfWeek, toDateKey, weekDayKeys } from './dates'

describe('addDays', () => {
  test('shifts by the given number of days', () => {
    expect(toDateKey(addDays(new Date(2026, 7, 10), 3))).toBe('2026-08-13')
  })

  test('crosses a month boundary', () => {
    expect(toDateKey(addDays(new Date(2026, 6, 31), 1))).toBe('2026-08-01')
  })

  test('crosses a year boundary and shifts negative', () => {
    expect(toDateKey(addDays(new Date(2026, 0, 1), -1))).toBe('2025-12-31')
  })

  test('does not mutate the source Date', () => {
    const d = new Date(2026, 7, 10)
    addDays(d, 5)
    expect(d.getDate()).toBe(10)
  })
})

describe('startOfWeek', () => {
  test('keeps Sunday as-is', () => {
    expect(toDateKey(startOfWeek(new Date(2026, 7, 16)))).toBe('2026-08-16')
  })

  test('maps Wednesday to Sunday of the same week', () => {
    expect(toDateKey(startOfWeek(new Date(2026, 7, 19)))).toBe('2026-08-16')
  })

  test('handles a week boundary at the start of a month', () => {
    expect(toDateKey(startOfWeek(new Date(2026, 7, 3)))).toBe('2026-08-02')
  })
})

describe('weekDayKeys', () => {
  test('returns seven keys from Sunday to Saturday for the selected week', () => {
    expect(weekDayKeys('2026-08-19')).toEqual([
      '2026-08-16',
      '2026-08-17',
      '2026-08-18',
      '2026-08-19',
      '2026-08-20',
      '2026-08-21',
      '2026-08-22',
    ])
  })

  test('handles a week spanning a month boundary', () => {
    expect(weekDayKeys('2026-09-01')).toEqual([
      '2026-08-30',
      '2026-08-31',
      '2026-09-01',
      '2026-09-02',
      '2026-09-03',
      '2026-09-04',
      '2026-09-05',
    ])
  })
})

describe('dayLabel', () => {
  test('formats a Korean label', () => {
    expect(dayLabel('2026-08-16')).toBe('8월 16일 (일)')
  })

  test('crosses a month boundary', () => {
    expect(dayLabel('2026-09-01')).toBe('9월 1일 (화)')
  })
})
