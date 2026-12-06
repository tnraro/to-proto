import { afterAll, beforeAll, expect, test } from 'bun:test'
import type { Browser } from 'puppeteer-core'
import { closeBrowser, launchBrowser, queueDialog, waitForDialog, withPage } from './helpers/browser'
import {
  clickTestId,
  clickText,
  text,
  waitForTestId,
  waitForTestIdGone,
  waitForText,
} from './helpers/dom'
import { addRecord, addRule, onboard, openTab } from './helpers/app'

let browser: Browser

beforeAll(async () => {
  browser = await launchBrowser()
}, 60_000)

afterAll(async () => {
  await closeBrowser(browser)
})

test('threshold rule raises a modal, logs history and clears', async () => {
  await withPage(browser, 'alerts', async (page) => {
    await onboard(page, ['모모'])
    await addRule(page, { windowDays: 1, maxCount: 1 })
    await waitForText(page, '전체 고양이 · 종류 무관', '[data-testid="alert-view"]')

    await openTab(page, 'record')
    await addRecord(page, { types: ['food'], memo: '경고 유발' })

    await waitForTestId(page, 'alert-modal')
    await waitForText(page, '전체 고양이', '[data-testid="alert-modal"]')
    await waitForText(page, '종류 무관 · 1일 내 1회 이상 (현재 1회)', '[data-testid="alert-modal"]')

    await clickTestId(page, 'alert-confirm')
    await waitForTestIdGone(page, 'alert-modal')
    await waitForTestId(page, 'alert-badge')
    expect(await text(page, '[data-testid="alert-badge"]')).toBe('1')

    await openTab(page, 'alert')
    await waitForText(page, '전체 고양이 · 종류 무관 · 1일 내 1회 이상 (현재 1회)', '[data-testid="alert-view"]')
    await waitForText(page, '경고 이력 (1)', '[data-testid="alert-view"]')

    queueDialog(page, 'accept')
    await clickText(page, '전체 지우기')
    await waitForDialog(page, '경고 이력을 모두 지울까요?')
    await waitForText(page, '경고 이력이 없습니다', '[data-testid="alert-view"]')
    await waitForTestIdGone(page, 'alert-badge')

    await page.reload({ waitUntil: 'domcontentloaded' })
    await waitForTestId(page, 'tab-record')
    await openTab(page, 'alert')
    await waitForText(page, '1일 내 1회 이상 시 경고', '[data-testid="alert-view"]')
    await waitForText(page, '경고 이력이 없습니다', '[data-testid="alert-view"]')
  })
}, 60_000)
