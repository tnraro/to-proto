import { afterAll, beforeAll, expect, test } from 'bun:test'
import { join } from 'node:path'
import type { Browser, ElementHandle, Page } from 'puppeteer-core'
import { closeBrowser, launchBrowser, queueDialog, withPage } from './helpers/browser'
import { clickAriaLabel, clickSelector, clickTestId, clickText, count, testId, waitForText, waitForTestId, waitForTestIdGone } from './helpers/dom'
import { addRecord, applyCrop, onboard, openAddRecord, openTab, selectHeaderCat, submitRecord } from './helpers/app'
import { analyze, withoutContrast } from './helpers/a11y'

const PHOTO = join(process.cwd(), 'e2e/fixtures/photo.png')
const VIDEO = join(process.cwd(), 'e2e/fixtures/video.webm')

let browser: Browser

beforeAll(async () => {
  browser = await launchBrowser()
}, 60_000)

afterAll(async () => {
  await closeBrowser(browser)
})

test('media gallery filters record and marker attachments and opens the viewer', async () => {
  await withPage(browser, 'media-library', async (page) => {
    await onboard(page, ['모모', '나나'])
    await openTab(page, 'media')
    await waitForText(page, '기록·마커·고양이 프로필에 사진이나 영상을 추가해 보세요', testId('media-view'))

    await openTab(page, 'record')
    await openAddRecord(page)
    await uploadMedia(page, 'record-form', PHOTO, VIDEO)
    await page.waitForSelector('[data-media-status="ready"] video[aria-label="영상 미리보기"]', { timeout: 60_000 })
    await submitRecord(page, { types: ['food'], memo: '모모 기록' })

    await openAddRecord(page)
    await uploadMedia(page, 'record-form', PHOTO)
    await page.waitForSelector('img[alt="사진 미리보기"]')
    await submitRecord(page, { types: ['hairball'], catName: '나나', memo: '나나 기록' })

    await clickTestId(page, 'fab-add')
    await clickTestId(page, 'fab-add-marker')
    await waitForTestId(page, 'marker-form')
    await uploadMedia(page, 'marker-form', PHOTO)
    await page.waitForSelector(`${testId('marker-form')} img[alt="사진 미리보기"]`)
    await clickText(page, '모모', 'button', testId('marker-form'))
    await clickTestId(page, 'marker-submit')
    await waitForTestIdGone(page, 'marker-form')
    await openTab(page, 'media')
    await waitForMediaCount(page, 4)
    await clickTestId(page, 'filter-toggle')

    await clickText(page, '영상', 'button', '[aria-label="파일 종류 필터"]')
    await waitForMediaCount(page, 1)
    expect(await count(page, `${testId('media-grid')} img[alt="기록 영상 썸네일"]`)).toBe(1)

    await clickText(page, '사진', 'button', '[aria-label="파일 종류 필터"]')
    await waitForMediaCount(page, 3)
    await clickText(page, '마커', 'button', '[aria-label="출처 필터"]')
    await waitForMediaCount(page, 1)
    await page.waitForSelector(`${testId('media-grid')} img[alt="마커 사진"]`)

    await clickText(page, '전체', 'button', '[aria-label="파일 종류 필터"]')
    await clickText(page, '전체', 'button', '[aria-label="출처 필터"]')
    await waitForMediaCount(page, 4)
    await clickSelector(page, 'button[aria-label="기록 영상 열기"]')
    await page.waitForSelector('video[aria-label="기록 영상 재생"]')
    await waitForText(page, '구토 기록', '[role="dialog"]')
    await page.waitForFunction(
      () => /\d+(\.\d+)?\s(B|KB|MB|GB)/.test(document.querySelector('[role="dialog"]')?.textContent ?? ''),
    )
    await clickAriaLabel(page, '닫기')

    await selectHeaderCat(page, '모모')
    await waitForMediaCount(page, 3)
    await selectHeaderCat(page, '나나')
    await waitForMediaCount(page, 1)
    await selectHeaderCat(page, '전체')
    await waitForMediaCount(page, 4)

    expect(withoutContrast(await analyze(page, testId('media-view')))).toEqual([])
  })
}, 120_000)

test('media gallery paginates 24 attachments and resets after empty results', async () => {
  await withPage(browser, 'media-pagination', async (page) => {
    await onboard(page, ['모모'])
    await openTab(page, 'record')
    await openAddRecord(page)
    await uploadMedia(page, 'record-form', ...Array.from({ length: 25 }, () => PHOTO))
    await page.waitForFunction(() => document.querySelectorAll('img[alt="사진 미리보기"]').length === 25)
    await submitRecord(page, { types: ['food'] })

    await openTab(page, 'media')
    await waitForMediaCount(page, 24)
    await waitForText(page, '25개', testId('media-view'))
    await waitForText(page, '1 / 2', testId('media-view'))
    await clickText(page, '다음 ›', 'button', testId('media-view'))
    await waitForMediaCount(page, 1)
    await waitForText(page, '2 / 2', testId('media-view'))
    await clickText(page, '‹ 이전', 'button', testId('media-view'))
    await waitForMediaCount(page, 24)
    await clickTestId(page, 'filter-toggle')

    await clickText(page, '영상', 'button', '[aria-label="파일 종류 필터"]')
    await waitForText(page, '조건에 맞는 미디어가 없습니다', testId('media-view'))
    await clickText(page, '필터 초기화', 'button', testId('media-view'))
    await waitForMediaCount(page, 24)
  })
}, 90_000)

test('cat profile photo appears, opens and is deleted without removing the cat', async () => {
  await withPage(browser, 'media-cat-photo', async (page) => {
    await onboard(page, ['모모'])
    await openTab(page, 'settings')
    await clickAriaLabel(page, '사진 추가')
    const input = (await page.$('input[type="file"]')) as ElementHandle<HTMLInputElement> | null
    if (!input) throw new Error('cat photo input missing')
    await input.uploadFile(PHOTO)
    await applyCrop(page)
    await page.waitForSelector(`${testId('settings-view')} img[alt="모모"]`)

    await openTab(page, 'media')
    await waitForMediaCount(page, 1)
    await waitForText(page, '고양이', testId('media-grid'))
    expect(withoutContrast(await analyze(page, testId('media-view')))).toEqual([])

    await clickSelector(page, `${testId('media-grid')} button[aria-label="고양이 사진 열기"]`)
    await waitForText(page, '고양이 · 모모', '[role="dialog"]')
    await waitForText(page, '프로필 사진', '[role="dialog"]')
    queueDialog(page, 'accept')
    await clickTestId(page, 'media-delete')
    await page.waitForFunction(() => !document.querySelector('[role="dialog"]'))
    await waitForText(page, '기록·마커·고양이 프로필에 사진이나 영상을 추가해 보세요', testId('media-view'))

    await openTab(page, 'settings')
    await page.waitForSelector('button[aria-label="모모 메뉴"]')
    await waitForText(page, '0', testId('photo-stat-count'))
    await page.waitForFunction(
      (selector) => !document.querySelector(selector),
      {},
      `${testId('settings-view')} img[alt="모모"]`,
    )
  })
}, 90_000)

test('deleting a record attachment keeps the record', async () => {
  await withPage(browser, 'media-delete-record', async (page) => {
    await onboard(page, ['모모'])
    await openTab(page, 'record')
    await openAddRecord(page)
    await uploadMedia(page, 'record-form', PHOTO)
    await page.waitForSelector('img[alt="사진 미리보기"]')
    await submitRecord(page, { types: ['food'], memo: '사진 기록' })

    await openTab(page, 'media')
    await waitForMediaCount(page, 1)
    await clickSelector(page, `${testId('media-grid')} button[aria-label="기록 사진 열기"]`)
    await waitForText(page, '구토 기록', '[role="dialog"]')
    queueDialog(page, 'accept')
    await clickTestId(page, 'media-delete')
    await page.waitForFunction(() => !document.querySelector('[role="dialog"]'))
    await waitForText(page, '기록·마커·고양이 프로필에 사진이나 영상을 추가해 보세요', testId('media-view'))

    await openTab(page, 'record')
    await waitForText(page, '사진 기록', testId('record-browser'))
    await page.waitForFunction(
      (selector) => !document.querySelector(selector),
      {},
      `${testId('record-browser')} img[alt="기록 사진"]`,
    )

    await openTab(page, 'settings')
    await waitForText(page, '0', testId('photo-stat-count'))
  })
}, 90_000)

test('orphan blobs and broken references are listed, filtered and cleaned', async () => {
  await withPage(browser, 'media-anomalies', async (page) => {
    await onboard(page, ['모모'])
    await openTab(page, 'record')
    await addRecord(page, { types: ['food'], memo: '기존 기록' })
    await page.evaluate(async () => {
      const blob = await (await fetch('./icon.svg')).blob()
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('to-app')
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
      try {
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction(['photos', 'records'], 'readwrite')
          const records = tx.objectStore('records').getAll()
          records.onsuccess = () => {
            const record = records.result[0] as { id: string; photos: string[]; updatedAt: string } | undefined
            if (!record) {
              reject(new Error('record missing'))
              return
            }
            tx.objectStore('photos').put({ id: 'orphan-photo', blob })
            tx.objectStore('records').put({ ...record, photos: ['missing-photo'], updatedAt: new Date().toISOString() })
          }
          tx.oncomplete = () => resolve()
          tx.onerror = () => reject(tx.error)
        })
      } finally {
        db.close()
      }
    })
    await page.reload({ waitUntil: 'domcontentloaded' })
    await waitForTestId(page, 'tab-media')
    await openTab(page, 'media')
    await waitForText(page, '연결 없음 1개', testId('media-summary'))
    await waitForText(page, '파일 없음 1개', testId('media-summary'))
    await waitForMediaCount(page, 2)

    await clickTestId(page, 'filter-toggle')
    await clickText(page, '연결 없음', 'button', '[aria-label="출처 필터"]')
    await waitForMediaCount(page, 1)
    await clickSelector(page, `${testId('media-grid')} button[aria-label="연결 없음 사진 열기"]`)
    await waitForText(page, '연결되지 않은 미디어', '[role="dialog"]')
    queueDialog(page, 'accept')
    await clickTestId(page, 'media-delete')
    await page.waitForFunction(() => !document.querySelector('[role="dialog"]'))
    await waitForText(page, '조건에 맞는 미디어가 없습니다', testId('media-view'))

    await clickText(page, '전체', 'button', '[aria-label="출처 필터"]')
    await waitForMediaCount(page, 1)
    await clickText(page, '파일 없음', 'button', '[aria-label="상태 필터"]')
    await clickSelector(page, `${testId('media-grid')} button[aria-label="파일 없음"]`)
    await waitForText(page, '파일 없음', '[role="dialog"]')
    queueDialog(page, 'accept')
    await clickTestId(page, 'media-clean-ref')
    await page.waitForFunction(() => !document.querySelector('[role="dialog"]'))
    await waitForText(page, '기록·마커·고양이 프로필에 사진이나 영상을 추가해 보세요', testId('media-view'))

    await openTab(page, 'record')
    await waitForText(page, '기존 기록', testId('record-browser'))
    await openTab(page, 'settings')
    await waitForText(page, '0', testId('photo-stat-count'))
  })
}, 120_000)

test('opening the owner from the viewer opens the record form', async () => {
  await withPage(browser, 'media-open-owner', async (page) => {
    await onboard(page, ['모모'])
    await openTab(page, 'record')
    await openAddRecord(page)
    await uploadMedia(page, 'record-form', PHOTO)
    await page.waitForSelector('img[alt="사진 미리보기"]')
    await submitRecord(page, { types: ['food'], memo: '원본 기록' })

    await openTab(page, 'media')
    await waitForMediaCount(page, 1)
    await clickSelector(page, `${testId('media-grid')} button[aria-label="기록 사진 열기"]`)
    await waitForText(page, '구토 기록', '[role="dialog"]')
    await waitForText(page, '기록 수정', '[role="dialog"]')
    await clickTestId(page, 'media-open-owner')
    await waitForTestId(page, 'record-form')
    const memo = await page.$eval(
      `${testId('record-form')} ${testId('record-memo')}`,
      (element) => (element as HTMLTextAreaElement).value,
    )
    expect(memo).toBe('원본 기록')
  })
}, 90_000)

test('selection mode deletes multiple media while keeping their records', async () => {
  await withPage(browser, 'media-bulk-delete', async (page) => {
    await onboard(page, ['모모'])
    await openTab(page, 'record')
    await openAddRecord(page)
    await uploadMedia(page, 'record-form', PHOTO, PHOTO)
    await page.waitForFunction(() => document.querySelectorAll('img[alt="사진 미리보기"]').length === 2)
    await submitRecord(page, { types: ['food'], memo: '두 장' })

    await openTab(page, 'media')
    await waitForMediaCount(page, 2)
    await clickTestId(page, 'media-select-toggle')
    await clickText(page, '페이지 전체', 'button', testId('media-view'))
    await waitForText(page, '2개 선택', testId('media-view'))
    queueDialog(page, 'accept')
    await clickText(page, '삭제', 'button', testId('media-view'))
    await waitForText(page, '기록·마커·고양이 프로필에 사진이나 영상을 추가해 보세요', testId('media-view'))

    await openTab(page, 'record')
    await waitForText(page, '두 장', testId('record-browser'))
    await page.waitForFunction(
      (selector) => !document.querySelector(selector),
      {},
      `${testId('record-browser')} img[alt="기록 사진"]`,
    )
  })
}, 90_000)

async function uploadMedia(page: Page, form: string, ...paths: string[]): Promise<void> {
  const input = (await page.$(
    `${testId(form)} ${testId('photo-input')}`,
  )) as ElementHandle<HTMLInputElement> | null
  if (!input) throw new Error('media input missing')
  await input.uploadFile(...paths)
}

async function waitForMediaCount(page: Page, expected: number): Promise<void> {
  await page.waitForFunction(
    (count) => document.querySelectorAll('[data-testid="media-grid"] [data-media-id]').length === count,
    { timeout: 60_000 },
    expected,
  )
}
