import { afterAll, beforeAll, expect, test } from 'bun:test'
import { join } from 'node:path'
import type { Browser, ElementHandle, Page } from 'puppeteer-core'
import { closeBrowser, launchBrowser, withPage } from './helpers/browser'
import { clickAriaLabel, clickSelector, clickTestId, clickText, count, testId, waitForText, waitForTestId, waitForTestIdGone } from './helpers/dom'
import { onboard, openAddRecord, openTab, selectHeaderCat, submitRecord } from './helpers/app'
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
    await waitForText(page, '기록이나 마커에 사진·영상을 추가해 보세요', testId('media-view'))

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
