import { afterAll, beforeAll, expect, test } from 'bun:test'
import type { Browser } from 'puppeteer-core'
import { closeBrowser, launchBrowser, withPage } from './helpers/browser'
import { clickTestId, count, testId, waitForTestId, waitForText } from './helpers/dom'
import { addRecord, onboard, openTab, todayKey } from './helpers/app'

let browser: Browser

beforeAll(async () => {
  browser = await launchBrowser()
}, 60_000)

afterAll(async () => {
  await closeBrowser(browser)
})

test('calendar indicator experiment switches styles and survives reload', async () => {
  await withPage(browser, 'experiment', async (page) => {
    await onboard(page, ['모모'])
    await openTab(page, 'record')
    await addRecord(page, { types: ['food'] })

    const cell = testId(`day-cell-${todayKey()}`)
    await openTab(page, 'calendar')
    await waitForTestId(page, 'day-indicator-summary')
    expect(await count(page, `${cell} ${testId('day-indicator-summary')}`)).toBe(1)

    await openTab(page, 'settings')
    await clickTestId(page, 'indicator-count')
    expect(await page.$eval(testId('indicator-count'), (el) => el.getAttribute('aria-pressed'))).toBe('true')

    await openTab(page, 'calendar')
    await waitForText(page, '1', `${cell} ${testId('day-indicator-count')}`)
    expect(await count(page, `${cell} ${testId('day-indicator-summary')}`)).toBe(0)

    await page.reload({ waitUntil: 'domcontentloaded' })
    await waitForTestId(page, 'tab-record')
    await openTab(page, 'calendar')
    await waitForText(page, '1', `${cell} ${testId('day-indicator-count')}`)
    await openTab(page, 'settings')
    expect(await page.$eval(testId('indicator-count'), (el) => el.getAttribute('aria-pressed'))).toBe('true')

    await clickTestId(page, 'indicator-pie')
    await openTab(page, 'calendar')
    await waitForTestId(page, 'day-indicator-pie')
    expect(await count(page, `${cell} ${testId('day-indicator-pie')}`)).toBe(1)

    await openTab(page, 'settings')
    await clickTestId(page, 'indicator-summary')
    await openTab(page, 'calendar')
    await waitForTestId(page, 'day-indicator-summary')
    expect(await count(page, `${cell} ${testId('day-indicator-summary')}`)).toBe(1)
  })
}, 90_000)
