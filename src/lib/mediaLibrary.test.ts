import { describe, expect, test } from 'bun:test'
import type { Marker, VomitRecord } from '../types'
import { buildMediaLibrary, EMPTY_MEDIA_FILTERS, filterMediaLibrary } from './mediaLibrary'

const record = (id: string, datetime: string, catId: string, photos: string[]): VomitRecord => ({
  id,
  datetime,
  catId,
  types: ['food'],
  photos,
  memo: '',
  createdAt: datetime,
  updatedAt: datetime,
})

const marker = (id: string, datetime: string, catIds: string[], photos: string[]): Marker => ({
  id,
  datetime,
  typeId: 'meal',
  catIds,
  photos,
  createdAt: datetime,
  updatedAt: datetime,
})

describe('buildMediaLibrary', () => {
  test('기록과 마커 첨부를 최신순으로 합치고 첨부 순서를 유지', () => {
    const items = buildMediaLibrary(
      [record('r1', '2026-01-02T00:00:00.000Z', 'c1', ['p1', 'p2']), record('r2', '2026-01-01T00:00:00.000Z', 'c2', ['p3'])],
      [marker('m1', '2026-01-03T00:00:00.000Z', ['c1', 'c2'], ['v1'])],
      null,
    )

    expect(items.map((item) => item.mediaId)).toEqual(['v1', 'p1', 'p2', 'p3'])
    expect(items.map((item) => item.sourceKind)).toEqual(['marker', 'record', 'record', 'record'])
    expect(new Set(items.map((item) => item.key)).size).toBe(items.length)
  })

  test('선택한 고양이 범위만 포함', () => {
    const records = [record('r1', '2026-01-02T00:00:00.000Z', 'c1', ['p1']), record('r2', '2026-01-01T00:00:00.000Z', 'c2', ['p2'])]
    const markers = [marker('m1', '2026-01-03T00:00:00.000Z', ['c1', 'c2'], ['v1']), marker('m2', '2026-01-04T00:00:00.000Z', [], ['v2'])]

    expect(buildMediaLibrary(records, markers, 'c1').map((item) => item.mediaId)).toEqual(['v1', 'p1'])
    expect(buildMediaLibrary(records, markers, 'c2').map((item) => item.mediaId)).toEqual(['v1', 'p2'])
    expect(buildMediaLibrary(records, markers, null)).toHaveLength(4)
  })

  test('첨부가 없는 기록과 마커는 항목을 만들지 않음', () => {
    expect(buildMediaLibrary([record('r1', '2026-01-01T00:00:00.000Z', 'c1', [])], [marker('m1', '2026-01-02T00:00:00.000Z', ['c1'], [])], null)).toEqual([])
  })
})

describe('filterMediaLibrary', () => {
  const items = buildMediaLibrary(
    [record('r1', '2026-01-02T00:00:00.000Z', 'c1', ['image', 'missing'])],
    [marker('m1', '2026-01-03T00:00:00.000Z', ['c1'], ['video'])],
    null,
  ).map((item) => ({ ...item, mediaKind: item.mediaId === 'missing' ? null : item.mediaId === 'image' ? ('image' as const) : ('video' as const) }))

  test('출처와 파일 종류를 함께 필터링', () => {
    expect(filterMediaLibrary(items, { source: 'record', media: 'all' }).map((item) => item.mediaId)).toEqual(['image', 'missing'])
    expect(filterMediaLibrary(items, { source: 'all', media: 'video' }).map((item) => item.mediaId)).toEqual(['video'])
    expect(filterMediaLibrary(items, { source: 'marker', media: 'image' })).toEqual([])
    expect(filterMediaLibrary(items, EMPTY_MEDIA_FILTERS)).toHaveLength(3)
  })
})
