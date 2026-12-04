import { afterAll, beforeAll, expect, test } from 'bun:test'
import type { Browser } from 'puppeteer-core'
import { closeBrowser, launchBrowser, withPage } from './helpers/browser'
import { clickTestId, count, fillTestId, isDisabled, waitForTestId, waitForText } from './helpers/dom'
import { openTab } from './helpers/app'

let browser: Browser

beforeAll(async () => {
  browser = await launchBrowser()
}, 60_000)

afterAll(async () => {
  await closeBrowser(browser)
})

test('fresh install registers multiple cats and keeps them after reload', async () => {
  await withPage(browser, 'onboarding', async (page) => {
    await waitForTestId(page, 'onboarding')
    expect(await count(page, '[data-testid="tab-record"]')).toBe(0)
    expect(await isDisabled(page, '[data-testid="onboarding-finish"]')).toBe(true)

    for (const name of ['모모', '코코']) {
      await fillTestId(page, 'onboarding-name', name)
      await clickTestId(page, 'onboarding-add')
      await waitForText(page, name, '[data-testid="onboarding"]')
    }

    await waitForText(page, '2마리 등록하고 시작하기', '[data-testid="onboarding"]')
    await clickTestId(page, 'onboarding-finish')
    await waitForTestId(page, 'tab-record')

    await openTab(page, 'settings')
    await waitForText(page, '모모', '[data-testid="settings-view"]')
    await waitForText(page, '코코', '[data-testid="settings-view"]')

    await page.reload({ waitUntil: 'domcontentloaded' })
    await waitForTestId(page, 'tab-record')
    expect(await count(page, '[data-testid="onboarding"]')).toBe(0)

    await openTab(page, 'settings')
    await waitForText(page, '모모', '[data-testid="settings-view"]')
    await waitForText(page, '코코', '[data-testid="settings-view"]')
  })
}, 60_000)
