import { afterAll, beforeAll, expect, test } from 'bun:test'
import type { Browser } from 'puppeteer-core'
import { closeBrowser, launchBrowser, openApp, withContext } from './helpers/browser'
import { count, testId, waitForTestId, waitForText } from './helpers/dom'
import { addRecord, deleteRecord, onboard, openTab } from './helpers/app'

let browser: Browser

beforeAll(async () => {
  browser = await launchBrowser()
}, 60_000)

afterAll(async () => {
  await closeBrowser(browser)
})

test('tabs share IndexedDB and pick up each other writes after reload', async () => {
  await withContext(browser, 'multi-tab', async (context) => {
    const first = await openApp(context)
    await onboard(first, ['모모'])

    const second = await openApp(context)
    await openTab(second, 'record')
    await addRecord(second, { types: ['food'], memo: '두 번째 탭 기록' })
    await waitForText(second, '두 번째 탭 기록', testId('record-browser'))

    await first.reload({ waitUntil: 'domcontentloaded' })
    await first.bringToFront()
    await waitForTestId(first, 'tab-record')
    await openTab(first, 'record')
    await waitForText(first, '두 번째 탭 기록', testId('record-browser'))

    await deleteRecord(first)
    await second.reload({ waitUntil: 'domcontentloaded' })
    await second.bringToFront()
    await waitForTestId(second, 'tab-record')
    await openTab(second, 'record')
    await waitForText(second, '기록이 없습니다', testId('record-browser'))
    expect(await count(second, testId('timeline-item'))).toBe(0)
  })
}, 90_000)
