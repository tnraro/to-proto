import { describe, expect, test } from 'bun:test'
import type { Cat, Marker, VomitRecord } from '../types'
import {
  buildMediaLibrary,
  EMPTY_MEDIA_FILTERS,
  filterMediaLibrary,
  type MediaLibraryItem,
} from './mediaLibrary'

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

const cat = (id: string, photoId?: string): Cat => ({ id, name: id, photoId })

describe('buildMediaLibrary', () => {
  test('merges owners per blob, keeps the newest owner first and appends unreferenced blobs', () => {
    const items = buildMediaLibrary(
      [record('r1', '2026-01-02T00:00:00.000Z', 'c1', ['p1', 'p2']), record('r2', '2026-01-01T00:00:00.000Z', 'c2', ['p3'])],
      [marker('m1', '2026-01-05T00:00:00.000Z', ['c1', 'c2'], ['v1', 'p1'])],
      [cat('c1', 'cat1'), cat('c2')],
      ['p1', 'p2', 'p3', 'v1', 'cat1', 'orphan'],
      null,
    )

    expect(items.map((item) => item.mediaId)).toEqual(['p1', 'v1', 'p2', 'p3', 'cat1', 'orphan'])
    const shared = items[0]
    expect(shared.owners.map((owner) => owner.kind)).toEqual(['marker', 'record'])
    expect(shared.owners).toHaveLength(2)
    expect(shared.datetime).toBe('2026-01-05T00:00:00.000Z')
    expect(items.find((item) => item.mediaId === 'cat1')?.owners).toEqual([
      { kind: 'cat', id: 'c1', catIds: ['c1'] },
    ])
    expect(items.find((item) => item.mediaId === 'orphan')?.owners).toEqual([])
  })

  test('limits records, markers and cat photos to the selected cat and hides orphans', () => {
    const records = [record('r1', '2026-01-02T00:00:00.000Z', 'c1', ['p1']), record('r2', '2026-01-01T00:00:00.000Z', 'c2', ['p2'])]
    const markers = [marker('m1', '2026-01-03T00:00:00.000Z', ['c1', 'c2'], ['v1'])]
    const cats = [cat('c1', 'cat1'), cat('c2', 'cat2')]
    const keys = ['p1', 'p2', 'v1', 'cat1', 'cat2', 'orphan']

    expect(buildMediaLibrary(records, markers, cats, keys, 'c1').map((item) => item.mediaId)).toEqual([
      'v1',
      'p1',
      'cat1',
    ])
    expect(buildMediaLibrary(records, markers, cats, keys, null)).toHaveLength(6)
  })

  test('counts a duplicate attachment once per owner', () => {
    const items = buildMediaLibrary([record('r1', '2026-01-01T00:00:00.000Z', 'c1', ['p1', 'p1'])], [], [], ['p1'], null)
    expect(items).toHaveLength(1)
    expect(items[0].owners).toHaveLength(1)
  })

  test('records and markers without attachments yield no items', () => {
    expect(buildMediaLibrary([record('r1', '2026-01-01T00:00:00.000Z', 'c1', [])], [], [], [], null)).toEqual([])
  })
})

describe('filterMediaLibrary', () => {
  const base = buildMediaLibrary(
    [
      record('r1', '2026-01-02T00:00:00.000Z', 'c1', ['image', 'missing']),
      record('r2', '2026-01-01T00:00:00.000Z', 'c1', ['other']),
    ],
    [marker('m1', '2026-01-03T00:00:00.000Z', ['c1'], ['video'])],
    [cat('c1', 'cat')],
    ['image', 'other', 'video', 'cat', 'orphan'],
    null,
  ).map((item): MediaLibraryItem => {
    if (item.mediaId === 'missing') return { ...item, mediaKind: 'image', missing: true }
    if (item.mediaId === 'video') return { ...item, mediaKind: 'video' }
    return { ...item, mediaKind: 'image' }
  })

  const ids = (items: MediaLibraryItem[]) => items.map((item) => item.mediaId).sort()

  test('filters by source and media kind together', () => {
    expect(ids(filterMediaLibrary(base, { ...EMPTY_MEDIA_FILTERS, source: 'record' }))).toEqual([
      'image',
      'missing',
      'other',
    ])
    expect(ids(filterMediaLibrary(base, { ...EMPTY_MEDIA_FILTERS, source: 'marker' }))).toEqual(['video'])
    expect(ids(filterMediaLibrary(base, { ...EMPTY_MEDIA_FILTERS, source: 'cat' }))).toEqual(['cat'])
    expect(ids(filterMediaLibrary(base, { ...EMPTY_MEDIA_FILTERS, source: 'orphan' }))).toEqual(['orphan'])
    expect(ids(filterMediaLibrary(base, { ...EMPTY_MEDIA_FILTERS, media: 'video' }))).toEqual(['video'])
  })

  test('filters missing references independently from the source', () => {
    expect(ids(filterMediaLibrary(base, { ...EMPTY_MEDIA_FILTERS, state: 'missing' }))).toEqual(['missing'])
    expect(
      ids(filterMediaLibrary(base, { ...EMPTY_MEDIA_FILTERS, source: 'record', state: 'missing' })),
    ).toEqual(['missing'])
    expect(
      ids(filterMediaLibrary(base, { ...EMPTY_MEDIA_FILTERS, source: 'marker', state: 'missing' })),
    ).toEqual([])
  })

  test('returns everything for the empty filter', () => {
    expect(filterMediaLibrary(base, EMPTY_MEDIA_FILTERS)).toHaveLength(6)
  })
})
