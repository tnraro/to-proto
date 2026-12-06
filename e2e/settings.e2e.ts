import { afterAll, beforeAll, expect, test } from 'bun:test'
import type { Browser } from 'puppeteer-core'
import { closeBrowser, launchBrowser, withPage } from './helpers/browser'
import {
  clickTestId,
  count,
  fillTestId,
  testId,
  waitForTestId,
  waitForTestIdGone,
  waitForText,
} from './helpers/dom'
import { addCat, addRecord, onboard, openTab, renameCat, selectHeaderCat, todayKey } from './helpers/app'

let browser: Browser

beforeAll(async () => {
  browser = await launchBrowser()
}, 60_000)

afterAll(async () => {
  await closeBrowser(browser)
})

test('cats can be added and renamed, header filter scopes calendar and stats, reset returns to onboarding', async () => {
  await withPage(browser, 'settings', async (page) => {
    await onboard(page, ['모모'])
    await addCat(page, '코코')
    await renameCat(page, '코코', '보리')

    await openTab(page, 'record')
    await addRecord(page, { types: ['food'], catName: '모모', memo: '모모 기록' })
    await addRecord(page, { types: ['hairball'], catName: '보리', memo: '보리 기록' })
    await waitForText(page, '모모 기록', testId('record-browser'))
    await waitForText(page, '보리 기록', testId('record-browser'))

    // The record tab shows every cat even while the header filter is set
    await selectHeaderCat(page, '모모')
    await waitForText(page, '보리 기록', testId('record-browser'))

    await openTab(page, 'stats')
    await waitForText(page, '최근 30일 총 1회', testId('stats-total'))
    await selectHeaderCat(page, '전체')
    await waitForText(page, '최근 30일 총 2회', testId('stats-total'))

    // Count indicator makes the calendar filter observable
    await openTab(page, 'settings')
    await clickTestId(page, 'indicator-count')
    await openTab(page, 'calendar')
    const today = todayKey()
    await waitForText(page, '2', `${testId(`day-cell-${today}`)} ${testId('day-indicator-count')}`)
    await selectHeaderCat(page, '모모')
    await waitForText(page, '1', `${testId(`day-cell-${today}`)} ${testId('day-indicator-count')}`)

    // Reset wipes every store and drops back to onboarding
    await openTab(page, 'settings')
    await clickTestId(page, 'settings-reset')
    await clickTestId(page, 'settings-reset-confirm')
    await waitForTestId(page, 'onboarding')
    expect(await count(page, testId('tab-record'))).toBe(0)
  })
}, 90_000)

test('media stat in the data overview opens the media tab', async () => {
  await withPage(browser, 'settings-media-stat', async (page) => {
    await onboard(page, ['모모'])
    await openTab(page, 'settings')
    await clickTestId(page, 'photo-stat-count')
    await waitForTestId(page, 'media-view')
  })
}, 60_000)

test('cat management form rejects blank names', async () => {
  await withPage(browser, 'settings-cat-form', async (page) => {
    await onboard(page, ['모모'])
    await openTab(page, 'settings')
    await clickTestId(page, 'cat-add')
    await waitForTestId(page, 'cat-form')
    expect(await page.$eval(testId('cat-submit'), (el) => (el as HTMLButtonElement).disabled)).toBe(true)
    await fillTestId(page, 'cat-name', '   ')
    expect(await page.$eval(testId('cat-submit'), (el) => (el as HTMLButtonElement).disabled)).toBe(true)
    await fillTestId(page, 'cat-name', '코코')
    await clickTestId(page, 'cat-submit')
    await waitForTestIdGone(page, 'cat-form')
    await waitForText(page, '코코', testId('settings-view'))
  })
}, 60_000)
