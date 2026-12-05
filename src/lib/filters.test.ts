import { describe, expect, test } from 'bun:test'
import type { Marker, VomitRecord } from '../types'
import { EMPTY_FILTERS, filterMarkers, filterRecords, type RecordFilters } from './filters'

function rec(datetime: string, catId: string, types: VomitRecord['types'], memo = ''): VomitRecord {
  return {
    id: `${datetime}-${catId}-${types.join('')}`,
    datetime,
    catId,
    types,
    memo,
    photos: [],
    createdAt: datetime,
    updatedAt: datetime,
  }
}

function marker(datetime: string, catIds: string[], memo?: string): Marker {
  return {
    id: `${datetime}-${catIds.join('')}`,
    datetime,
    typeId: 't1',
    catIds,
    memo,
    photos: [],
    createdAt: datetime,
    updatedAt: datetime,
  }
}

const records = [
  rec('2026-08-13T10:00:00', 'c1', ['food', 'foam'], '밥 먹고 토함'),
  rec('2026-08-13T08:00:00', 'c2', ['food'], ''),
  rec('2026-08-10T12:00:00', 'c1', ['hairball'], '털뭉치'),
  rec('2026-07-30T09:00:00', 'c2', ['bile'], ''),
  rec('2025-12-31T23:00:00', 'c1', ['bloody'], '피 발견'),
]

describe('filterRecords', () => {
  test('empty filters return everything', () => {
    expect(filterRecords(records, EMPTY_FILTERS)).toHaveLength(5)
  })

  test('user example: (A or B) AND (food or foam) AND (since 2026)', () => {
    const f: RecordFilters = {
      ...EMPTY_FILTERS,
      catIds: ['c1', 'c2'],
      types: ['food', 'foam'],
      dateMode: 'after',
      dateAfter: '2026-01-01',
    }
    const result = filterRecords(records, f)
    expect(result).toHaveLength(2)
    expect(result.map((r) => r.id)).toContain('2026-08-13T10:00:00-c1-foodfoam')
    expect(result.map((r) => r.id)).toContain('2026-08-13T08:00:00-c2-food')
  })

  test('multiple cats selected use OR', () => {
    const f: RecordFilters = { ...EMPTY_FILTERS, catIds: ['c1', 'c2'] }
    expect(filterRecords(records, f)).toHaveLength(5)
  })

  test('single cat selected', () => {
    const f: RecordFilters = { ...EMPTY_FILTERS, catIds: ['c1'] }
    expect(filterRecords(records, f)).toHaveLength(3)
  })

  test('multiple types selected use OR (inclusion matching)', () => {
    const f: RecordFilters = { ...EMPTY_FILTERS, types: ['hairball', 'bloody'] }
    expect(filterRecords(records, f)).toHaveLength(2)
  })

  test('before: earlier than the reference date (excludes the day)', () => {
    const f: RecordFilters = { ...EMPTY_FILTERS, dateMode: 'before', dateBefore: '2026-08-10' }
    expect(filterRecords(records, f)).toHaveLength(2) // 07-30, 12-31
  })

  test('after: on or after the reference date (includes the day)', () => {
    const f: RecordFilters = { ...EMPTY_FILTERS, dateMode: 'after', dateAfter: '2026-08-10' }
    expect(filterRecords(records, f)).toHaveLength(3) // 08-10, 08-13 x2
  })

  test('range: includes both ends', () => {
    const f: RecordFilters = {
      ...EMPTY_FILTERS,
      dateMode: 'range',
      dateRangeStart: '2026-08-01',
      dateRangeEnd: '2026-08-13',
    }
    expect(filterRecords(records, f)).toHaveLength(3)
  })

  test('memo: case-insensitive substring', () => {
    const f: RecordFilters = { ...EMPTY_FILTERS, memo: '털' }
    expect(filterRecords(records, f)).toHaveLength(1)
    expect(filterRecords(records, f)[0].memo).toBe('털뭉치')
  })

  test('dates use local time (timezone-independent): a local 08-13 23:30 record is included in after(08-13)', () => {
    const late = rec(new Date(2026, 7, 13, 23, 30).toISOString(), 'c1', ['food'])
    const f: RecordFilters = { ...EMPTY_FILTERS, dateMode: 'after', dateAfter: '2026-08-13' }
    expect(filterRecords([late], f)).toHaveLength(1)
  })

  test('AND across categories: memo + type', () => {
    const f: RecordFilters = { ...EMPTY_FILTERS, memo: '토', types: ['hairball'] }
    expect(filterRecords(records, f)).toHaveLength(0)
    const f2: RecordFilters = { ...EMPTY_FILTERS, memo: '토', types: ['food'] }
    expect(filterRecords(records, f2)).toHaveLength(1)
  })
})

const markers = [
  marker('2026-08-13T11:00:00', ['c1', 'c2'], '건강 검진 다녀옴'),
  marker('2026-08-10T12:00:00', ['c1']),
  marker('2026-07-30T09:00:00', [], '사료 교체'),
]

describe('filterMarkers', () => {
  test('empty filters return everything', () => {
    expect(filterMarkers(markers, EMPTY_FILTERS)).toHaveLength(3)
  })

  test('cat selection: only markers linked to the cat (empty catIds excluded)', () => {
    const f: RecordFilters = { ...EMPTY_FILTERS, catIds: ['c1'] }
    const result = filterMarkers(markers, f)
    expect(result).toHaveLength(2)
    expect(result.every((m) => m.catIds.includes('c1'))).toBe(true)
  })

  test('no cat selected: shows all', () => {
    const f: RecordFilters = { ...EMPTY_FILTERS, catIds: [] }
    expect(filterMarkers(markers, f)).toHaveLength(3)
  })

  test('ignores the types filter', () => {
    const f: RecordFilters = { ...EMPTY_FILTERS, types: ['food'] }
    expect(filterMarkers(markers, f)).toHaveLength(3)
  })

  test('applies the date filter (after)', () => {
    const f: RecordFilters = { ...EMPTY_FILTERS, dateMode: 'after', dateAfter: '2026-08-10' }
    expect(filterMarkers(markers, f)).toHaveLength(2) // 08-13, 08-10
  })

  test('memo: case-insensitive substring (passes when absent)', () => {
    const f: RecordFilters = { ...EMPTY_FILTERS, memo: '검진' }
    expect(filterMarkers(markers, f)).toHaveLength(1)
    const f2: RecordFilters = { ...EMPTY_FILTERS, memo: '없는단어' }
    expect(filterMarkers(markers, f2)).toHaveLength(0)
  })

  test('combines cat and date', () => {
    const f: RecordFilters = {
      ...EMPTY_FILTERS,
      catIds: ['c2'],
      dateMode: 'after',
      dateAfter: '2026-08-01',
    }
    expect(filterMarkers(markers, f)).toHaveLength(1)
  })

  test('marker type filter: only selected types (empty array = all)', () => {
    const t1 = marker('2026-08-13T11:00:00', ['c1'], '검진')
    const t2 = marker('2026-08-13T12:00:00', ['c1'], '사료 교체')
    t2.typeId = 't2'
    const f: RecordFilters = { ...EMPTY_FILTERS, markerTypeIds: ['t1'] }
    expect(filterMarkers([t1, t2], f)).toHaveLength(1)
    expect(filterMarkers([t1, t2], { ...EMPTY_FILTERS, markerTypeIds: [] })).toHaveLength(2)
  })

  test('combines marker type, cat, and date', () => {
    const f: RecordFilters = {
      ...EMPTY_FILTERS,
      markerTypeIds: ['t1'],
      catIds: ['c2'],
      dateMode: 'after',
      dateAfter: '2026-08-01',
    }
    expect(filterMarkers(markers, f)).toHaveLength(1)
  })
})
