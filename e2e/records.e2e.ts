import { afterAll, beforeAll, expect, test } from 'bun:test'
import type { Browser } from 'puppeteer-core'
import { closeBrowser, launchBrowser, queueDialog, waitForDialog, withPage } from './helpers/browser'
import {
  clickAriaLabel,
  clickTestId,
  count,
  waitForTestId,
  waitForText,
  waitForTextGone,
} from './helpers/dom'
import { addRecord, deleteRecord, editRecord, markerCount, onboard, openTab, recordCount } from './helpers/app'

let browser: Browser

beforeAll(async () => {
  browser = await launchBrowser()
}, 60_000)

afterAll(async () => {
  await closeBrowser(browser)
})

test('record create, edit, delete and persistence', async () => {
  await withPage(browser, 'records', async (page) => {
    await onboard(page, ['모모'])
    await openTab(page, 'record')

    await addRecord(page, { types: ['food'], memo: '첫 기록' })
    await waitForText(page, '첫 기록', '[data-testid="record-browser"]')
    await waitForText(page, '사료(미소화)', '[data-testid="record-browser"]')
    expect(await recordCount(page)).toBe(1)
    expect(await markerCount(page)).toBe(0)

    await editRecord(page, { types: ['hairball'], memo: '수정된 메모' })
    await waitForText(page, '수정된 메모', '[data-testid="record-browser"]')
    await waitForText(page, '헤어볼', '[data-testid="record-browser"] [data-testid="timeline-item"]')
    await waitForTextGone(page, '사료(미소화)', '[data-testid="record-browser"] [data-testid="timeline-item"]')
    await waitForTextGone(page, '첫 기록', '[data-testid="record-browser"]')
    expect(await recordCount(page)).toBe(1)

    await deleteRecord(page)
    await waitForText(page, '기록이 없습니다', '[data-testid="record-browser"]')
    expect(await recordCount(page)).toBe(0)

    await page.reload({ waitUntil: 'domcontentloaded' })
    await waitForTestId(page, 'tab-record')
    await openTab(page, 'record')
    await waitForText(page, '기록이 없습니다', '[data-testid="record-browser"]')
    expect(await recordCount(page)).toBe(0)

    // The old dialog is gone and no stale form state remains after reload
    expect(await count(page, '[data-testid="record-form"]')).toBe(0)
    await clickTestId(page, 'tab-calendar')
    expect(await count(page, '[data-testid="calendar-view"]')).toBe(1)
  })
}, 60_000)

test('deleting a record is confirmed and can be cancelled', async () => {
  await withPage(browser, 'records-cancel-delete', async (page) => {
    await onboard(page, ['모모'])
    await openTab(page, 'record')
    await addRecord(page, { types: ['foam'], memo: '남겨둘 기록' })

    await clickAriaLabel(page, '기록 메뉴')
    queueDialog(page, 'dismiss')
    await clickTestId(page, 'record-delete')
    await waitForDialog(page, '기록을 삭제할까요?')
    await waitForText(page, '남겨둘 기록', '[data-testid="record-browser"]')
    expect(await recordCount(page)).toBe(1)
  })
}, 60_000)
