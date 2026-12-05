import { describe, expect, test } from 'bun:test'
import 'fake-indexeddb/auto'
import { request, resetDbForTests, txDone } from './db'
import { runDataMigrations, DATA_MIGRATIONS, type DataMigration } from './dataMigrations'
import { runMigrations } from './migrations'

const DB_NAME = 'to-app'

async function openLegacyV2(): Promise<IDBDatabase> {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 2)
    req.onupgradeneeded = () => {
      const db = req.result
      for (const name of ['cats', 'rules', 'alertLog', 'photos', 'draft']) {
        db.createObjectStore(name, { keyPath: 'id' })
      }
      const records = db.createObjectStore('records', { keyPath: 'id' })
      records.createIndex('catId', 'catId')
      db.createObjectStore('markers', { keyPath: 'id' })
      db.createObjectStore('markerTypes', { keyPath: 'id' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function putRaw(db: IDBDatabase, store: string, value: unknown): Promise<void> {
  const tx = db.transaction(store, 'readwrite')
  tx.objectStore(store).put(value)
  await txDone(tx)
}

async function putLegacyRecord(value: unknown): Promise<void> {
  const db = await openLegacyV2()
  await putRaw(db, 'records', value)
  db.close()
}

async function openAtDbVersion(): Promise<IDBDatabase> {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 3)
    req.onupgradeneeded = (e) => {
      runMigrations(req.result, (e as IDBVersionChangeEvent).oldVersion, req.transaction!)
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function getAll<T>(db: IDBDatabase, store: string): Promise<T[]> {
  return request(db.transaction(store, 'readonly').objectStore(store).getAll() as IDBRequest<T[]>)
}

async function getMarker(db: IDBDatabase): Promise<number | undefined> {
  const marker = await request(
    db.transaction('meta', 'readonly').objectStore('meta').get('dataVersion') as IDBRequest<
      { id: string; value: number } | undefined
    >,
  )
  return marker?.value
}

const renameDtToDate: DataMigration = {
  version: 1,
  name: 'rename dt to datetime',
  stores: ['records'],
  up: async (tx) => {
    const store = tx.objectStore('records')
    const rows = await request(store.getAll() as IDBRequest<Array<Record<string, unknown>>>)
    for (const row of rows) {
      const { dt, ...rest } = row
      store.put({ ...rest, datetime: dt })
    }
  },
}

describe('data migrations', () => {
  test('existing install: transforms data and records the marker', async () => {
    await resetDbForTests()
    await putLegacyRecord({ id: 'r1', dt: '2026-08-13T10:00:00.000Z' })

    const db = await openAtDbVersion()
    await runDataMigrations(db, [renameDtToDate])

    const rows = await getAll<Record<string, unknown>>(db, 'records')
    expect(rows).toEqual([{ id: 'r1', datetime: '2026-08-13T10:00:00.000Z' }])
    expect(await getMarker(db)).toBe(1)
    db.close()
  })

  test('skips migrations that are already applied', async () => {
    await resetDbForTests()
    await putLegacyRecord({ id: 'r1', dt: '2026-08-13T10:00:00.000Z' })

    const db = await openAtDbVersion()
    await runDataMigrations(db, [renameDtToDate])

    let rerunCount = 0
    const counted: DataMigration = {
      ...renameDtToDate,
      up: async (tx) => {
        rerunCount++
        await renameDtToDate.up(tx)
      },
    }
    const addSource: DataMigration = {
      version: 2,
      name: 'add source field',
      stores: ['records'],
      up: async (tx) => {
        const store = tx.objectStore('records')
        const rows = await request(store.getAll() as IDBRequest<Array<Record<string, unknown>>>)
        for (const row of rows) store.put({ ...row, source: 'imported' })
      },
    }
    await runDataMigrations(db, [counted, addSource])

    expect(rerunCount).toBe(0)
    const rows = await getAll<Record<string, unknown>>(db, 'records')
    expect(rows).toEqual([{ id: 'r1', datetime: '2026-08-13T10:00:00.000Z', source: 'imported' }])
    expect(await getMarker(db)).toBe(2)
    db.close()
  })

  test('aborts the tx on failure: no data or marker changes, can rerun', async () => {
    await resetDbForTests()
    await putLegacyRecord({ id: 'r1', dt: '2026-08-13T10:00:00.000Z' })

    const db = await openAtDbVersion()
    const failing: DataMigration = {
      ...renameDtToDate,
      up: async () => {
        throw new Error('boom')
      },
    }
    await expect(runDataMigrations(db, [failing])).rejects.toThrow('boom')

    const rows = await getAll<Record<string, unknown>>(db, 'records')
    expect(rows).toEqual([{ id: 'r1', dt: '2026-08-13T10:00:00.000Z' }])
    expect(await getMarker(db)).toBeUndefined()

    await runDataMigrations(db, [renameDtToDate])
    expect(await getMarker(db)).toBe(1)
    db.close()
  })

  test('fresh install: no-op on empty stores, then records the marker', async () => {
    await resetDbForTests()
    const db = await openAtDbVersion()

    await runDataMigrations(db, [renameDtToDate])

    expect(await getAll<unknown>(db, 'records')).toEqual([])
    expect(await getMarker(db)).toBe(1)
    db.close()
  })

  test('meal seed: adds the default marker type on a fresh install', async () => {
    await resetDbForTests()
    const db = await openAtDbVersion()

    await runDataMigrations(db)

    const types = await getAll<{ id: string; name: string }>(db, 'markerTypes')
    expect(types).toEqual([{ id: 'meal', name: '식사' }])
    expect(await getMarker(db)).toBe(DATA_MIGRATIONS.length)
    db.close()
  })

  test('meal seed: adds the type when missing from an existing install', async () => {
    await resetDbForTests()
    const oldDb = await openLegacyV2()
    oldDb.close()

    const db = await openAtDbVersion()
    await runDataMigrations(db)

    const types = await getAll<{ id: string; name: string }>(db, 'markerTypes')
    expect(types).toEqual([{ id: 'meal', name: '식사' }])
    db.close()
  })

  test('meal seed: adds the type when only other types exist', async () => {
    await resetDbForTests()
    const oldDb = await openLegacyV2()
    await putRaw(oldDb, 'markerTypes', { id: 't2', name: '건강 검진' })
    oldDb.close()

    const db = await openAtDbVersion()
    await runDataMigrations(db)

    const types = await getAll<{ id: string; name: string }>(db, 'markerTypes')
    expect(types).toEqual([
      { id: 'meal', name: '식사' },
      { id: 't2', name: '건강 검진' },
    ])
    db.close()
  })

  test('meal seed: normalizes same-name type ids and cascades markers', async () => {
    await resetDbForTests()
    const oldDb = await openLegacyV2()
    await putRaw(oldDb, 'markerTypes', { id: 'uuid-1', name: '식사' })
    await putRaw(oldDb, 'markerTypes', { id: 't2', name: '건강 검진' })
    await putRaw(oldDb, 'markers', {
      id: 'm1',
      datetime: '2026-08-13T12:00:00.000Z',
      typeId: 'uuid-1',
      catIds: ['c1'],
      photos: [],
      createdAt: '2026-08-13T12:00:00.000Z',
      updatedAt: '2026-08-13T12:00:00.000Z',
    })
    await putRaw(oldDb, 'markers', {
      id: 'm2',
      datetime: '2026-08-14T12:00:00.000Z',
      typeId: 't2',
      catIds: ['c1'],
      photos: [],
      createdAt: '2026-08-14T12:00:00.000Z',
      updatedAt: '2026-08-14T12:00:00.000Z',
    })
    oldDb.close()

    const db = await openAtDbVersion()
    await runDataMigrations(db)

    const types = await getAll<{ id: string; name: string }>(db, 'markerTypes')
    expect(types).toEqual([
      { id: 'meal', name: '식사' },
      { id: 't2', name: '건강 검진' },
    ])
    const markers = await getAll<{ id: string; typeId: string }>(db, 'markers')
    expect(markers.map((m) => ({ id: m.id, typeId: m.typeId }))).toEqual([
      { id: 'm1', typeId: 'meal' },
      { id: 'm2', typeId: 't2' },
    ])
    db.close()
  })

  test('meal seed: does not resurrect a type after deletion', async () => {
    await resetDbForTests()
    const db = await openAtDbVersion()
    await runDataMigrations(db)

    const tx = db.transaction('markerTypes', 'readwrite')
    tx.objectStore('markerTypes').delete('meal')
    await txDone(tx)
    await runDataMigrations(db)

    expect(await getAll<unknown>(db, 'markerTypes')).toEqual([])
    db.close()
  })
})
