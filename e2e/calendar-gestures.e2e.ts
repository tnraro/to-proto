import { afterAll, beforeAll, test } from 'bun:test'
import type { Browser } from 'puppeteer-core'
import { addDays, dayLabel, monthLabel, parseDateKey, toDateKey } from '../src/lib/dates'
import { closeBrowser, launchBrowser, withPage } from './helpers/browser'
import { clickTestId, testId, waitForTestId, waitForText } from './helpers/dom'
import { onboard, openTab, todayKey } from './helpers/app'

let browser: Browser

beforeAll(async () => {
  browser = await launchBrowser()
}, 60_000)

afterAll(async () => {
  await closeBrowser(browser)
})

function monthLabelFor(date: Date): string {
  return monthLabel(new Date(date.getFullYear(), date.getMonth(), 1))
}

test('wheel steps months, day swipe moves a day and pull-down closes the day view', async () => {
  await withPage(browser, 'calendar-gestures', async (page) => {
    await onboard(page, ['모모'])
    await openTab(page, 'calendar')
    await waitForTestId(page, 'month-label')
    // Day cells render only after the ResizeObserver reports the viewport height,
    // which is also when the wheel listener is bound
    await waitForTestId(page, `day-cell-${todayKey()}`)

    const viewport = await page.$(testId('month-viewport'))
    if (!viewport) throw new Error('month viewport missing')
    const viewportBox = await viewport.boundingBox()
    if (!viewportBox) throw new Error('month viewport has no box')
    await page.mouse.move(viewportBox.x + viewportBox.width / 2, viewportBox.y + viewportBox.height / 2)

    const now = new Date()
    const nextLabel = monthLabelFor(new Date(now.getFullYear(), now.getMonth() + 1, 1))
    const currentLabel = monthLabelFor(now)
    // CDP wheel deltas are device pixels: 200 at DPR 2 = 100 CSS px = one month
    await page.mouse.wheel({ deltaY: 200 })
    await waitForText(page, nextLabel, testId('month-label'))
    await page.mouse.wheel({ deltaY: -200 })
    await waitForText(page, currentLabel, testId('month-label'))

    await clickTestId(page, `day-cell-${todayKey()}`)
    await page.waitForFunction(
      () => document.querySelector('[data-testid="day-view"]')?.getAttribute('data-open') === 'true',
    )
    await waitForText(page, dayLabel(todayKey()), testId('day-view-date'))

    const dayView = await page.$(testId('day-view'))
    if (!dayView) throw new Error('day view missing')
    const dayBox = await dayView.boundingBox()
    if (!dayBox) throw new Error('day view has no box')

    // Swipe left → next day
    const swipeY = dayBox.y + 140
    await page.mouse.move(dayBox.x + dayBox.width * 0.7, swipeY)
    await page.mouse.down()
    await page.mouse.move(dayBox.x + dayBox.width * 0.7 - 120, swipeY, { steps: 8 })
    await page.mouse.up()
    const tomorrow = toDateKey(addDays(new Date(), 1))
    await waitForText(page, dayLabel(tomorrow), testId('day-view-date'))

    // Pull down from the top → back to the month grid anchored at the selected day
    const pullX = dayBox.x + dayBox.width / 2
    const pullStartY = dayBox.y + 120
    await page.mouse.move(pullX, pullStartY)
    await page.mouse.down()
    await page.mouse.move(pullX, pullStartY + 320, { steps: 12 })
    await page.mouse.up()
    await page.waitForFunction(
      () => document.querySelector('[data-testid="day-view"]')?.getAttribute('data-open') === 'false',
    )
    await waitForText(page, monthLabel(parseDateKey(tomorrow)), testId('month-label'))
    await waitForTestId(page, `day-cell-${tomorrow}`)
  })
}, 90_000)
