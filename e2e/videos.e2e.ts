import { afterAll, beforeAll, expect, test } from 'bun:test'
import { join } from 'node:path'
import type { Browser, ElementHandle, Page } from 'puppeteer-core'
import { closeBrowser, launchBrowser, withPage } from './helpers/browser'
import { clickAriaLabel, clickSelector, clickTestId, count, testId, waitForText, waitForTestId } from './helpers/dom'
import { onboard, openAddRecord, openTab, submitRecord } from './helpers/app'

const VIDEO = join(process.cwd(), 'e2e/fixtures/video.webm')
const INVALID_VIDEO = join(process.cwd(), 'e2e/fixtures/invalid.webm')

let browser: Browser

beforeAll(async () => {
  browser = await launchBrowser()
}, 60_000)

afterAll(async () => {
  await closeBrowser(browser)
})

test('record video is converted to MP4, persisted and played', async () => {
  await withPage(browser, 'video-conversion', async (page) => {
    await onboard(page, ['모모'])
    await openTab(page, 'record')
    await openAddRecord(page)
    await clickTestId(page, 'record-type-food')
    await uploadVideo(page, VIDEO)
    await page.waitForSelector('[data-media-status="ready"] video[aria-label="영상 미리보기"][poster]', { timeout: 60_000 })
    await submitRecord(page, { memo: '영상 기록' })

    await page.waitForSelector(`${testId('record-browser')} img[alt="기록 영상 썸네일"]`)
    expect((await storedMedia(page)).map((media) => media.type)).toEqual(['video/mp4'])
    expect((await storedMedia(page)).every((media) => media.posterType === 'image/jpeg' && (media.posterSize ?? 0) > 0)).toBe(true)
    expect(await posterHasVisiblePixels(page)).toBe(true)

    await clickSelector(page, 'button[aria-label="기록 영상 열기"]')
    await page.waitForSelector('video[aria-label="기록 영상 재생"][poster]')
    expect(await page.$eval('video[aria-label="기록 영상 재생"]', (element) => (element as HTMLVideoElement).poster.length > 0)).toBe(true)
    await page.waitForFunction(() => {
      const video = document.querySelector<HTMLVideoElement>('video[aria-label="기록 영상 재생"]')
      return video !== null && video.readyState >= 1 && video.duration > 0
    })
    await page.$eval('video[aria-label="기록 영상 재생"]', async (element) => {
      const video = element as HTMLVideoElement
      video.muted = true
      await video.play()
    })
    await page.waitForFunction(() => {
      const video = document.querySelector<HTMLVideoElement>('video[aria-label="기록 영상 재생"]')
      return video !== null && video.currentTime > 0
    })

    await page.reload({ waitUntil: 'domcontentloaded' })
    await waitForTestId(page, 'tab-record')
    await openTab(page, 'record')
    await page.waitForSelector(`${testId('record-browser')} img[alt="기록 영상 썸네일"]`)
    expect((await storedMedia(page)).map((media) => media.type)).toEqual(['video/mp4'])
    expect((await storedMedia(page)).every((media) => media.posterType === 'image/jpeg' && (media.posterSize ?? 0) > 0)).toBe(true)
    expect(await posterHasVisiblePixels(page)).toBe(true)

    await removeStoredPosters(page)
    await page.reload({ waitUntil: 'domcontentloaded' })
    await waitForTestId(page, 'tab-record')
    await openTab(page, 'record')
    await page.waitForSelector(`${testId('record-browser')} img[alt="기록 영상 썸네일"]`, { timeout: 60_000 })
    expect((await storedMedia(page)).every((media) => media.posterType === 'image/jpeg')).toBe(true)
  })
}, 90_000)

test('failed video conversion neither saves the original nor allows submission', async () => {
  await withPage(browser, 'video-conversion-failure', async (page) => {
    await onboard(page, ['모모'])
    await openTab(page, 'record')
    await openAddRecord(page)
    await clickTestId(page, 'record-type-food')
    await uploadVideo(page, INVALID_VIDEO)
    await page.waitForSelector('[data-media-status="error"]', { timeout: 30_000 })
    await waitForText(page, '변환 실패', testId('record-form'))

    expect(await page.$eval(testId('record-submit'), (element) => (element as HTMLButtonElement).disabled)).toBe(true)
    expect(await count(page, testId('timeline-item'))).toBe(0)
    expect(await storedMedia(page)).toEqual([])

    await clickAriaLabel(page, '영상 제거')
    await submitRecord(page, { memo: '영상 없음' })
    expect(await count(page, testId('timeline-item'))).toBe(1)
    expect(await storedMedia(page)).toEqual([])
  })
}, 60_000)

async function uploadVideo(page: Page, path: string): Promise<void> {
  const input = (await page.$(
    `${testId('record-form')} ${testId('photo-input')}`,
  )) as ElementHandle<HTMLInputElement> | null
  if (!input) throw new Error('media input missing')
  await input.uploadFile(path)
}

async function storedMedia(
  page: Page,
): Promise<Array<{ type: string; size: number; posterType?: string; posterSize?: number }>> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('to-app')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const request = db.transaction('photos', 'readonly').objectStore('photos').getAll()
    const entries = await new Promise<Array<{ blob: Blob; poster?: Blob }>>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const media = entries.map((entry) => ({
      type: entry.blob.type,
      size: entry.blob.size,
      posterType: entry.poster?.type,
      posterSize: entry.poster?.size,
    }))
    db.close()
    return media
  })
}

async function removeStoredPosters(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('to-app')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const tx = db.transaction('photos', 'readwrite')
    const store = tx.objectStore('photos')
    const request = store.getAll()
    const entries = await new Promise<Array<{ id: string; blob: Blob }>>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    for (const entry of entries) store.put({ id: entry.id, blob: entry.blob })
    await new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
    db.close()
  })
}

async function posterHasVisiblePixels(page: Page): Promise<boolean> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('to-app')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const request = db.transaction('photos', 'readonly').objectStore('photos').getAll()
    const entries = await new Promise<Array<{ poster?: Blob }>>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const poster = entries.find((entry) => entry.poster)?.poster
    if (!poster) return false
    const bitmap = await createImageBitmap(poster)
    const canvas = document.createElement('canvas')
    canvas.width = bitmap.width
    canvas.height = bitmap.height
    const context = canvas.getContext('2d')
    if (!context) return false
    context.drawImage(bitmap, 0, 0)
    bitmap.close()
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i] + pixels[i + 1] + pixels[i + 2] > 60) return true
    }
    return false
  })
}
