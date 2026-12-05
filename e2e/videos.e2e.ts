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
    await page.waitForSelector('[data-media-status="ready"] video[aria-label="영상 미리보기"]', { timeout: 60_000 })
    await submitRecord(page, { memo: '영상 기록' })

    await page.waitForSelector(`${testId('record-browser')} video[aria-label="기록 영상"]`)
    expect((await storedMedia(page)).map((media) => media.type)).toEqual(['video/mp4'])

    await clickSelector(page, 'button[aria-label="기록 영상 열기"]')
    await page.waitForSelector('video[aria-label="기록 영상 재생"]')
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
    await page.waitForSelector(`${testId('record-browser')} video[aria-label="기록 영상"]`)
    expect((await storedMedia(page)).map((media) => media.type)).toEqual(['video/mp4'])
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

async function storedMedia(page: Page): Promise<Array<{ type: string; size: number }>> {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('to-app')
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const request = db.transaction('photos', 'readonly').objectStore('photos').getAll()
    const entries = await new Promise<Array<{ blob: Blob }>>((resolve, reject) => {
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const media = entries.map((entry) => ({ type: entry.blob.type, size: entry.blob.size }))
    db.close()
    return media
  })
}
