import { afterAll, beforeAll, test } from 'bun:test'
import type { Browser, Page } from 'puppeteer-core'
import { closeBrowser, launchBrowser, withPage } from './helpers/browser'
import { testId, waitForTestId, waitForText } from './helpers/dom'
import { addMarker, openTab } from './helpers/app'

const DB_NAME = 'to-app'
const LEGACY_VERSION = 1
const LEGACY_STORES = ['cats', 'records', 'rules', 'alertLog', 'photos', 'draft'] as const

let browser: Browser

beforeAll(async () => {
  browser = await launchBrowser()
}, 60_000)

afterAll(async () => {
  await closeBrowser(browser)
})

test('an existing v1 database upgrades in place and keeps records and new stores', async () => {
  await withPage(
    browser,
    'migration-v1',
    async (page) => {
      await waitForTestId(page, 'tab-record')
      await openTab(page, 'record')
      await waitForText(page, '업그레이드 기록', testId('record-browser'))

      // The data migration seeds the default marker type into the new stores
      await addMarker(page, { typeName: '식사', catNames: ['모모'], memo: '업그레이드 후 마커' })
      await waitForText(page, '업그레이드 후 마커', testId('record-browser'))
      await waitForText(page, '업그레이드 기록', testId('record-browser'))
    },
    { seed: seedLegacyDatabase },
  )
}, 60_000)

async function seedLegacyDatabase(page: Page): Promise<void> {
  await page.evaluate(
    async ({ dbName, version, stores }) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(dbName, version)
        request.onupgradeneeded = () => {
          const database = request.result
          for (const name of stores) {
            const store = database.createObjectStore(name, { keyPath: 'id' })
            if (name === 'records') store.createIndex('catId', 'catId')
          }
        }
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })

      const now = new Date().toISOString()
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(['cats', 'records'], 'readwrite')
        tx.objectStore('cats').put({ id: 'cat-legacy', name: '모모' })
        tx.objectStore('records').put({
          id: 'record-legacy',
          datetime: now,
          catId: 'cat-legacy',
          types: ['food'],
          photos: [],
          memo: '업그레이드 기록',
          createdAt: now,
          updatedAt: now,
        })
        tx.oncomplete = () => resolve()
        tx.onerror = () => reject(tx.error)
      })
      db.close()
    },
    { dbName: DB_NAME, version: LEGACY_VERSION, stores: [...LEGACY_STORES] },
  )
}
