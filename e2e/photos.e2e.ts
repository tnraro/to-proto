import { afterAll, beforeAll, expect, test } from 'bun:test'
import { join } from 'node:path'
import type { Browser, ElementHandle } from 'puppeteer-core'
import { closeBrowser, launchBrowser, withPage } from './helpers/browser'
import {
  clickAriaLabel,
  clickSelector,
  clickTestId,
  clickText,
  count,
  testId,
  text,
  waitForTestId,
  waitForTestIdGone,
  waitForText,
} from './helpers/dom'
import { addRecord, applyCrop, onboard, openAddRecord, openTab, submitRecord } from './helpers/app'

const PHOTO = join(process.cwd(), 'e2e/fixtures/photo.png')

let browser: Browser

beforeAll(async () => {
  browser = await launchBrowser()
}, 60_000)

afterAll(async () => {
  await closeBrowser(browser)
})

test('record photo is persisted in IndexedDB, opens in the lightbox and is deleted with the record', async () => {
  await withPage(browser, 'photos', async (page) => {
    await onboard(page, ['모모'])
    await openTab(page, 'record')
    await openAddRecord(page)
    await clickTestId(page, 'record-type-food')
    await page.waitForSelector(`${testId('record-form')} ${testId('photo-input')}`)
    const input = (await page.$(
      `${testId('record-form')} ${testId('photo-input')}`,
    )) as ElementHandle<HTMLInputElement> | null
    if (!input) throw new Error('photo input missing')
    await input.uploadFile(PHOTO)
    await page.waitForSelector('img[alt="사진 미리보기"]')
    await submitRecord(page, { memo: '사진 기록' })

    await page.waitForSelector(`${testId('record-browser')} img[alt="기록 사진"]`)
    expect(await count(page, 'img[alt="기록 사진"]')).toBe(1)

    await clickSelector(page, 'img[alt="기록 사진"]')
    await page.waitForSelector('img[alt="기록 사진 확대"]')
    await waitForText(page, '1 / 1', '[role="dialog"]')
    await clickAriaLabel(page, '닫기')
    await page.waitForFunction(() => !document.querySelector('img[alt="기록 사진 확대"]'))

    await page.reload({ waitUntil: 'domcontentloaded' })
    await waitForTestId(page, 'tab-record')
    await openTab(page, 'record')
    await page.waitForSelector(`${testId('record-browser')} img[alt="기록 사진"]`)

    await openTab(page, 'settings')
    await waitForText(page, '1', testId('photo-stat-count'))

    await openTab(page, 'record')
    await clickAriaLabel(page, '기록 메뉴')
    await clickTestId(page, 'record-edit')
    await waitForTestId(page, 'record-form')
    await clickAriaLabel(page, '사진 제거')
    await clickTestId(page, 'record-submit')
    await waitForTestIdGone(page, 'record-form')
    await page.waitForFunction(() => !document.querySelector('img[alt="기록 사진"]'))
    await waitForText(page, '사진 기록', testId('record-browser'))

    await openTab(page, 'settings')
    await waitForText(page, '0', testId('photo-stat-count'))
  })
}, 90_000)

test('cat photo is cropped, applied and removed through the settings picker', async () => {
  await withPage(browser, 'photos-cat', async (page) => {
    await onboard(page, ['모모'])
    await openTab(page, 'settings')
    await clickAriaLabel(page, '사진 추가')
    const input = (await page.$('input[type="file"]')) as ElementHandle<HTMLInputElement> | null
    if (!input) throw new Error('cat photo input missing')
    await input.uploadFile(PHOTO)
    await applyCrop(page)
    await page.waitForSelector(`${testId('settings-view')} img[alt="모모"]`)
    await waitForText(page, '1', testId('photo-stat-count'))

    await clickAriaLabel(page, '모모 메뉴')
    await clickText(page, '사진 삭제')
    await page.waitForFunction(() => !document.querySelector('[data-testid="settings-view"] img[alt="모모"]'))
    await waitForText(page, '0', testId('photo-stat-count'))
  })
}, 90_000)

test('there is one photo input per form', async () => {
  await withPage(browser, 'photos-input', async (page) => {
    await onboard(page, ['모모'])
    await openTab(page, 'record')
    await openAddRecord(page)
    expect(await count(page, testId('photo-input'))).toBe(1)
    await clickTestId(page, 'record-cancel')
    await waitForTestIdGone(page, 'record-form')

    await addRecord(page, { types: ['food'] })
    expect(await count(page, testId('photo-input'))).toBe(0)
    expect((await text(page, testId('record-browser'))).includes('모모')).toBe(true)
  })
}, 60_000)
