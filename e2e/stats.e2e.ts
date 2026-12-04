import { afterAll, beforeAll, test } from 'bun:test'
import type { Browser } from 'puppeteer-core'
import { closeBrowser, launchBrowser, withPage } from './helpers/browser'
import { clickTestId, testId, waitForText, waitForTextGone } from './helpers/dom'
import { addRecord, daysAgoKey, localDateTime, onboard, openTab } from './helpers/app'

let browser: Browser

beforeAll(async () => {
  browser = await launchBrowser()
}, 60_000)

afterAll(async () => {
  await closeBrowser(browser)
})

test('stats totals, legends and period switches follow the record dates', async () => {
  await withPage(browser, 'stats', async (page) => {
    await onboard(page, ['모모'])
    await openTab(page, 'record')
    await addRecord(page, { types: ['food'], memo: '오늘 사료' })
    await addRecord(page, { types: ['food', 'hairball'], memo: '오늘 두 종류' })
    await addRecord(page, {
      types: ['bile'],
      memo: '40일 전',
      datetime: localDateTime(daysAgoKey(40)),
    })

    await openTab(page, 'stats')
    await waitForText(page, '최근 30일 총 2회', testId('stats-total'))
    await waitForText(page, '사료(미소화) 2회', testId('stats-view'))
    await waitForText(page, '헤어볼 1회', testId('stats-view'))
    await waitForTextGone(page, '담즙(노랑)', testId('stats-view'))

    await clickTestId(page, 'stats-period-90')
    await waitForText(page, '최근 90일 총 3회', testId('stats-total'))
    await waitForText(page, '담즙(노랑) 1회', testId('stats-view'))

    await clickTestId(page, 'stats-period-all')
    await waitForText(page, '전체 총 3회', testId('stats-total'))
    await waitForText(page, '담즙(노랑) 1회', testId('stats-view'))

    await clickTestId(page, 'stats-period-7')
    await waitForText(page, '최근 7일 총 2회', testId('stats-total'))
    await waitForTextGone(page, '담즙(노랑)', testId('stats-view'))
  })
}, 90_000)
