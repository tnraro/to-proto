import { afterAll, beforeAll, expect, test } from 'bun:test'
import type { Browser } from 'puppeteer-core'
import { closeBrowser, launchBrowser, queueDialog, waitForDialog, withPage } from './helpers/browser'
import {
  clickTestId,
  count,
  fillTestId,
  testId,
  value,
  waitForTestId,
  waitForTestIdGone,
} from './helpers/dom'
import { onboard, openAddRecord, openTab, waitForDraft } from './helpers/app'

let browser: Browser

beforeAll(async () => {
  browser = await launchBrowser()
}, 60_000)

afterAll(async () => {
  await closeBrowser(browser)
})

test('an autosaved draft is restored after reload and discarded on close', async () => {
  await withPage(browser, 'drafts', async (page) => {
    await onboard(page, ['모모'])
    await openTab(page, 'record')
    await openAddRecord(page)
    await fillTestId(page, 'record-memo', '임시 메모')
    await waitForDraft(page, '임시 메모')

    // A reload closes the form without going through the discard path
    await page.reload({ waitUntil: 'domcontentloaded' })
    await waitForTestId(page, 'tab-record')
    await openTab(page, 'record')
    queueDialog(page, 'accept')
    await openAddRecord(page)
    const restoreDialog = await waitForDialog(page, '이전에 작성 중이던 내용이 있습니다. 불러올까요?')
    expect(restoreDialog.action).toBe('accept')
    expect(await value(page, testId('record-memo'))).toBe('임시 메모')

    // The restored snapshot is the new baseline, so closing without edits has no confirm
    await clickTestId(page, 'record-cancel')
    await waitForTestIdGone(page, 'record-form')
    await openAddRecord(page)
    expect(await value(page, testId('record-memo'))).toBe('')
  })
}, 90_000)

test('dismissing the close confirmation keeps the draft in the open form', async () => {
  await withPage(browser, 'drafts-dismiss', async (page) => {
    await onboard(page, ['모모'])
    await openTab(page, 'record')
    await openAddRecord(page)
    await fillTestId(page, 'record-memo', '계속 작성')

    queueDialog(page, 'dismiss')
    await clickTestId(page, 'record-cancel')
    const dismissed = await waitForDialog(page, '정말 나가시겠습니까?')
    expect(dismissed.action).toBe('dismiss')
    expect(await count(page, testId('record-form'))).toBe(1)
    expect(await value(page, testId('record-memo'))).toBe('계속 작성')

    queueDialog(page, 'accept')
    await clickTestId(page, 'record-cancel')
    await waitForTestIdGone(page, 'record-form')

    await openAddRecord(page)
    expect(await value(page, testId('record-memo'))).toBe('')
  })
}, 60_000)
