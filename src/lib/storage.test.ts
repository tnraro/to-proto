import { beforeEach, describe, expect, test } from 'bun:test'
import 'fake-indexeddb/auto'
import { dbGet, dbGetAll, dbPut, dbTxn, resetDbForTests } from './db'
import {
  catExists,
  deleteCatAtomic,
  deleteMediaAtomic,
  deleteRecordAtomic,
  getAllPhotoKeys,
  getMediaEntry,
  getPhotoCount,
  markerTypeExists,
  putMediaPoster,
  saveRecordWithPhotos,
  updateRecordWithPhotos,
  uid,
} from './storage'
import type { Cat, Marker, PhotoEntry, ThresholdRule, VomitRecord } from '../types'

const blob = (n: number) => new Blob([new Uint8Array([n])], { type: 'image/jpeg' })

async function seed(): Promise<{
  cat: Cat
  otherCat: Cat
  record: VomitRecord
  markerSolo: Marker
  markerKept: Marker
  catRule: ThresholdRule
  globalRule: ThresholdRule
  catPhotoId: string
  recordPhotoId: string
  markerPhotoId: string
}> {
  const catId = uid()
  const otherCatId = uid()
  const catPhotoId = uid()
  const recordPhotoId = uid()
  const markerPhotoId = uid()
  const cat: Cat = { id: catId, name: '토토', photoId: catPhotoId }
  const otherCat: Cat = { id: otherCatId, name: '몽이' }
  const record: VomitRecord = {
    id: uid(),
    datetime: '2026-08-01T10:00:00.000Z',
    catId,
    types: ['food'],
    photos: [recordPhotoId],
    memo: '',
    createdAt: '2026-08-01T10:00:00.000Z',
    updatedAt: '2026-08-01T10:00:00.000Z',
  }
  const markerSolo: Marker = {
    id: uid(),
    datetime: '2026-08-01T11:00:00.000Z',
    typeId: 't1',
    catIds: [catId],
    photos: [markerPhotoId],
    createdAt: '2026-08-01T11:00:00.000Z',
    updatedAt: '2026-08-01T11:00:00.000Z',
  }
  const markerKept: Marker = {
    id: uid(),
    datetime: '2026-08-01T12:00:00.000Z',
    typeId: 't2',
    catIds: [catId, otherCatId],
    photos: [],
    createdAt: '2026-08-01T12:00:00.000Z',
    updatedAt: '2026-08-01T12:00:00.000Z',
  }
  const catRule: ThresholdRule = { id: uid(), catId, windowDays: 1, maxCount: 3, type: null, enabled: true }
  const globalRule: ThresholdRule = { id: uid(), catId: null, windowDays: 7, maxCount: 7, type: null, enabled: true }
  await dbPut('cats', cat)
  await dbPut('cats', otherCat)
  await dbPut('records', record)
  await dbPut('markers', markerSolo)
  await dbPut('markers', markerKept)
  await dbPut('rules', catRule)
  await dbPut('rules', globalRule)
  await dbPut('photos', { id: catPhotoId, blob: blob(1) } satisfies PhotoEntry)
  await dbPut('photos', { id: recordPhotoId, blob: blob(2) } satisfies PhotoEntry)
  await dbPut('photos', { id: markerPhotoId, blob: blob(3) } satisfies PhotoEntry)
  return { cat, otherCat, record, markerSolo, markerKept, catRule, globalRule, catPhotoId, recordPhotoId, markerPhotoId }
}

describe('deleteCatAtomic', () => {
  test('deletes records, photos, rules, and the cat; only trims marker catIds (kept even at 0)', async () => {
    const s = await seed()
    const result = await deleteCatAtomic(s.cat.id)

    expect(await dbGet<Cat>('cats', s.cat.id)).toBeUndefined()
    expect(await dbGet<Cat>('cats', s.otherCat.id)).toBeDefined()
    expect(await dbGet<VomitRecord>('records', s.record.id)).toBeUndefined()
    expect(await dbGet<Marker>('markers', s.markerSolo.id)).toEqual({ ...s.markerSolo, catIds: [] })
    expect(await dbGet<Marker>('markers', s.markerKept.id)).toEqual({ ...s.markerKept, catIds: [s.otherCat.id] })
    expect(await dbGet<ThresholdRule>('rules', s.catRule.id)).toBeUndefined()
    expect(await dbGet<ThresholdRule>('rules', s.globalRule.id)).toBeDefined()
    expect(await dbGet('photos', s.catPhotoId)).toBeUndefined()
    expect(await dbGet('photos', s.recordPhotoId)).toBeUndefined()
    expect(await dbGet('photos', s.markerPhotoId)).toBeDefined()

    const byId = new Map(result.updatedMarkers.map((m) => [m.id, m]))
    expect(byId.get(s.markerSolo.id)?.catIds).toEqual([])
    expect(byId.get(s.markerKept.id)?.catIds).toEqual([s.otherCat.id])
  })

  test('leaves data for other cats untouched', async () => {
    const s = await seed()
    await deleteCatAtomic(s.cat.id)
    const records = await dbGetAll<VomitRecord>('records')
    const markers = await dbGetAll<Marker>('markers')
    expect(records).toHaveLength(0)
    expect(markers.map((m) => m.id).sort()).toEqual([s.markerSolo.id, s.markerKept.id].sort())
  })
})

describe('saveRecordWithPhotos / updateRecordWithPhotos', () => {
  test('commits new photos, record, and alerts in one transaction', async () => {
    const photoId = uid()
    const record: VomitRecord = {
      id: uid(),
      datetime: '2026-08-02T09:00:00.000Z',
      catId: 'c1',
      types: ['hairball'],
      photos: [photoId],
      memo: 'x',
      createdAt: '2026-08-02T09:00:00.000Z',
      updatedAt: '2026-08-02T09:00:00.000Z',
    }
    const poster = new Blob(['poster'], { type: 'image/jpeg' })
    await saveRecordWithPhotos(record, [{ id: photoId, blob: blob(4), poster }], [])
    expect((await dbGet<{ blob: Blob }>('photos', photoId))?.blob.size).toBe(1)
    expect((await getMediaEntry(photoId))?.poster?.type).toBe('image/jpeg')
    expect((await getMediaEntry(photoId))?.poster?.size).toBe(poster.size)
    expect(await dbGet<VomitRecord>('records', record.id)).toEqual(record)
  })

  test('on edit, removed photos are deleted and new photos are committed', async () => {
    const s = await seed()
    const newPhotoId = uid()
    const updated = { ...s.record, photos: [newPhotoId], memo: '수정' }
    await updateRecordWithPhotos(updated, [{ id: newPhotoId, blob: blob(5) }], [s.recordPhotoId])
    expect((await dbGet('photos', s.recordPhotoId))).toBeUndefined()
    expect((await dbGet<{ blob: Blob }>('photos', newPhotoId))?.blob.size).toBe(1)
    expect(await dbGet<VomitRecord>('records', s.record.id)).toEqual(updated)
  })
})

describe('dbTxn rollback', () => {
  test('rolls back the whole transaction when fn throws', async () => {
    await dbPut('cats', { id: 'pre', name: '기존' })
    await expect(
      dbTxn(['cats', 'records'], 'readwrite', async (tx) => {
        tx.objectStore('cats').put({ id: 'a', name: 'A' })
        tx.objectStore('records').put({
          id: 'r',
          datetime: '2026-08-03T00:00:00.000Z',
          catId: 'a',
          types: [],
          photos: [],
          memo: '',
          createdAt: '2026-08-03T00:00:00.000Z',
          updatedAt: '2026-08-03T00:00:00.000Z',
        })
        throw new Error('boom')
      }),
    ).rejects.toThrow('boom')
    expect(await dbGet<Cat>('cats', 'a')).toBeUndefined()
    expect(await dbGet('records', 'r')).toBeUndefined()
    expect(await dbGet<Cat>('cats', 'pre')).toEqual({ id: 'pre', name: '기존' })
  })
})

describe('catExists / markerTypeExists', () => {
  test('detects presence and absence (direct IDB lookup)', async () => {
    const s = await seed()
    expect(await catExists(s.cat.id)).toBe(true)
    expect(await catExists('없는-고양이')).toBe(false)
    await dbPut('markerTypes', { id: 't1', name: '건강 검진' })
    expect(await markerTypeExists('t1')).toBe(true)
    expect(await markerTypeExists('없는-종류')).toBe(false)
  })
})

describe('getPhotoCount', () => {
  test('actual count in the photos store (SSoT)', async () => {
    await seed()
    expect(await getPhotoCount()).toBe(3)
    await dbPut('photos', { id: uid(), blob: blob(9) } satisfies PhotoEntry)
    expect(await getPhotoCount()).toBe(4)
  })
})

describe('deleteRecordAtomic', () => {
  test('deletes the record and photos together', async () => {
    const s = await seed()
    await deleteRecordAtomic(s.record.id, s.record.photos)
    expect(await dbGet('records', s.record.id)).toBeUndefined()
    expect(await dbGet('photos', s.recordPhotoId)).toBeUndefined()
    expect(await dbGet('photos', s.markerPhotoId)).toBeDefined()
  })
})

describe('getAllPhotoKeys', () => {
  test('returns every stored key', async () => {
    const s = await seed()
    expect((await getAllPhotoKeys()).sort()).toEqual([s.catPhotoId, s.recordPhotoId, s.markerPhotoId].sort())
  })
})

describe('deleteMediaAtomic', () => {
  test('deletes blobs and strips references while keeping owners', async () => {
    const s = await seed()
    const result = await deleteMediaAtomic([s.recordPhotoId, s.markerPhotoId, s.catPhotoId])

    expect(await dbGet('photos', s.recordPhotoId)).toBeUndefined()
    expect(await dbGet('photos', s.markerPhotoId)).toBeUndefined()
    expect(await dbGet('photos', s.catPhotoId)).toBeUndefined()
    expect((await dbGet<VomitRecord>('records', s.record.id))?.photos).toEqual([])
    expect((await dbGet<Marker>('markers', s.markerSolo.id))?.photos).toEqual([])
    expect((await dbGet<Cat>('cats', s.cat.id))?.photoId).toBeUndefined()
    expect(result.records.map((record) => record.id)).toEqual([s.record.id])
    expect(result.markers.map((marker) => marker.id)).toEqual([s.markerSolo.id])
    expect(result.cats.map((cat) => cat.id)).toEqual([s.cat.id])
  })

  test('strips shared references before deleting the blob', async () => {
    const shared = 'shared-photo'
    const record: VomitRecord = {
      id: uid(),
      datetime: '2026-08-01T10:00:00.000Z',
      catId: 'c1',
      types: ['food'],
      photos: [shared],
      memo: '',
      createdAt: '2026-08-01T10:00:00.000Z',
      updatedAt: '2026-08-01T10:00:00.000Z',
    }
    const marker: Marker = {
      id: uid(),
      datetime: '2026-08-01T11:00:00.000Z',
      typeId: 't1',
      catIds: ['c1'],
      photos: [shared],
      createdAt: '2026-08-01T11:00:00.000Z',
      updatedAt: '2026-08-01T11:00:00.000Z',
    }
    await dbPut('records', record)
    await dbPut('markers', marker)
    await dbPut('photos', { id: shared, blob: blob(7) } satisfies PhotoEntry)

    await deleteMediaAtomic([shared])

    expect((await dbGet<VomitRecord>('records', record.id))?.photos).toEqual([])
    expect((await dbGet<Marker>('markers', marker.id))?.photos).toEqual([])
    expect(await dbGet('photos', shared)).toBeUndefined()
  })

  test('ignores empty and unknown ids', async () => {
    const s = await seed()
    await deleteMediaAtomic([])
    await deleteMediaAtomic(['unknown-photo'])
    expect(await getPhotoCount()).toBe(3)
    expect(await dbGet<VomitRecord>('records', s.record.id)).toEqual(s.record)
  })
})

describe('putMediaPoster', () => {
  test('adds only the poster, preserving the original', async () => {
    const original = new Blob(['video'], { type: 'video/mp4' })
    const poster = new Blob(['poster'], { type: 'image/jpeg' })
    await dbPut('photos', { id: 'video', blob: original })

    expect((await putMediaPoster('video', poster))?.size).toBe(poster.size)
    const entry = await getMediaEntry('video')
    expect(entry?.blob.type).toBe(original.type)
    expect(entry?.blob.size).toBe(original.size)
    expect(entry?.poster?.type).toBe(poster.type)
    expect(entry?.poster?.size).toBe(poster.size)
  })

  test('does not overwrite an existing poster', async () => {
    const first = new Blob(['first'], { type: 'image/jpeg' })
    const second = new Blob(['second'], { type: 'image/jpeg' })
    await dbPut('photos', { id: 'video', blob: new Blob(['video'], { type: 'video/mp4' }), poster: first })

    expect((await putMediaPoster('video', second))?.size).toBe(first.size)
    expect((await getMediaEntry('video'))?.poster?.size).toBe(first.size)
  })

  test('does not recreate a deleted video', async () => {
    expect(await putMediaPoster('deleted', new Blob(['poster'], { type: 'image/jpeg' }))).toBeUndefined()
    expect(await getMediaEntry('deleted')).toBeUndefined()
  })
})

beforeEach(() => resetDbForTests())
