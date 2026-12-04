import { afterAll, beforeAll, expect, test } from 'bun:test'
import type { Browser } from 'puppeteer-core'
import { analyze, withoutContrast } from './helpers/a11y'
import { closeBrowser, launchBrowser, withPage } from './helpers/browser'
import { clickTestId, waitForTestId } from './helpers/dom'
import { addRecord, onboard, openAddRecord, openTab, todayKey } from './helpers/app'

let browser: Browser

beforeAll(async () => {
  browser = await launchBrowser()
}, 60_000)

afterAll(async () => {
  await closeBrowser(browser)
})

test('onboarding has no accessibility violations outside color contrast', async () => {
  await withPage(browser, 'a11y-onboarding', async (page) => {
    await waitForTestId(page, 'onboarding')
    expect(withoutContrast(await analyze(page))).toEqual([])
  })
}, 60_000)

test('record form has no accessibility violations outside color contrast', async () => {
  await withPage(browser, 'a11y-record-form', async (page) => {
    await onboard(page, ['모모'])
    await openTab(page, 'record')
    await openAddRecord(page)
    expect(withoutContrast(await analyze(page, '[role="dialog"]'))).toEqual([])
  })
}, 60_000)

test('day view has no accessibility violations outside color contrast', async () => {
  await withPage(browser, 'a11y-day-view', async (page) => {
    await onboard(page, ['모모'])
    await openTab(page, 'record')
    await addRecord(page, { types: ['food'] })
    await openTab(page, 'calendar')
    await clickTestId(page, `day-cell-${todayKey()}`)
    await page.waitForFunction(
      () => document.querySelector('[data-testid="day-view"]')?.getAttribute('data-open') === 'true',
    )
    expect(withoutContrast(await analyze(page, '[data-testid="day-view"]'))).toEqual([])
  })
}, 60_000)
