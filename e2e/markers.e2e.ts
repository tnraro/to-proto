import { afterAll, beforeAll, expect, test } from 'bun:test'
import type { Browser } from 'puppeteer-core'
import { closeBrowser, launchBrowser, withPage } from './helpers/browser'
import { clickTestId, count, waitForTestId, waitForTestIdGone, waitForText } from './helpers/dom'
import { addMarker, deleteMarker, editMarker, markerCount, onboard, openTab, todayKey } from './helpers/app'

let browser: Browser

beforeAll(async () => {
  browser = await launchBrowser()
}, 60_000)

afterAll(async () => {
  await closeBrowser(browser)
})

test('default marker type works across record list, calendar and day view', async () => {
  await withPage(browser, 'markers', async (page) => {
    await onboard(page, ['모모'])
    await openTab(page, 'record')

    await addMarker(page, { typeName: '식사', catNames: ['모모'], memo: '병원 다녀옴' })
    await waitForText(page, '식사', '[data-testid="record-browser"]')
    await waitForText(page, '모모', '[data-testid="record-browser"] [data-testid="timeline-item"]')
    await waitForText(page, '병원 다녀옴', '[data-testid="record-browser"]')
    expect(await markerCount(page)).toBe(1)

    await openTab(page, 'calendar')
    const cell = `[data-testid="day-cell-${todayKey()}"]`
    await waitForText(page, '식사', cell)

    await clickTestId(page, `day-cell-${todayKey()}`)
    await page.waitForFunction(() => document.querySelector('[data-testid="day-view"]')?.getAttribute('data-open') === 'true')
    await waitForTestId(page, 'day-view-date')
    await waitForText(page, '병원 다녀옴', '[data-testid="day-view"]')
    await waitForText(page, '식사', '[data-testid="day-view"]')

    await clickTestId(page, 'day-view-close')
    await page.waitForFunction(() => document.querySelector('[data-testid="day-view"]')?.getAttribute('data-open') === 'false')
    await waitForText(page, '식사', cell)

    await openTab(page, 'record')
    await editMarker(page, { memo: '수정된 마커' })
    await waitForText(page, '수정된 마커', '[data-testid="record-browser"]')
    await waitForText(page, '식사', '[data-testid="record-browser"]')
    expect(await markerCount(page)).toBe(1)

    await deleteMarker(page)
    await waitForTestIdGone(page, 'marker-form')
    await waitForText(page, '기록이 없습니다', '[data-testid="record-browser"]')
    expect(await markerCount(page)).toBe(0)
    expect(await count(page, '[data-testid="timeline-item"]')).toBe(0)

    await openTab(page, 'calendar')
    expect(await count(page, `${cell} [data-testid="day-marker"]`)).toBe(0)
  })
}, 60_000)
