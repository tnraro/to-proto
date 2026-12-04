import { afterAll, beforeAll, expect, test } from 'bun:test'
import type { Browser } from 'puppeteer-core'
import { closeBrowser, launchBrowser, openApp, withContext } from './helpers/browser'
import { waitForTestId, waitForText } from './helpers/dom'
import { onboard, openTab } from './helpers/app'

let browser: Browser

beforeAll(async () => {
  browser = await launchBrowser()
}, 60_000)

afterAll(async () => {
  await closeBrowser(browser)
})

test('service worker precaches the app and serves it offline', async () => {
  await withContext(browser, 'pwa-offline', async (context) => {
    const page = await openApp(context, { serviceWorker: true })

    const sw = await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready
      const deadline = Date.now() + 10_000
      while (registration.active && registration.active.state !== 'activated' && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 50))
      }
      return {
        active: registration.active?.state ?? null,
        script: registration.active?.scriptURL ?? null,
        cacheCount: (await caches.keys()).length,
      }
    })
    expect(sw.active).toBe('activated')
    expect(sw.script).toContain('sw.js')
    expect(sw.cacheCount).toBeGreaterThan(0)

    await waitForTestId(page, 'onboarding')
    const cdp = await page.createCDPSession()
    await cdp.send('Network.enable')
    await cdp.send('Network.emulateNetworkConditions', {
      offline: true,
      latency: 0,
      downloadThroughput: 0,
      uploadThroughput: 0,
    })
    await page.reload({ waitUntil: 'domcontentloaded' })
    await waitForTestId(page, 'onboarding')
    expect(await page.title()).toContain('고양이 토 기록')
  })
}, 90_000)

test('settings reports an up-to-date service worker', async () => {
  await withContext(browser, 'pwa-status', async (context) => {
    const page = await openApp(context, { serviceWorker: true })
    await onboard(page, ['모모'])
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready
    })
    await openTab(page, 'settings')
    await waitForText(page, '최신 버전입니다', '[data-testid="settings-view"]')
  })
}, 90_000)
