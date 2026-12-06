import type { Page } from 'puppeteer-core'
import { addDays, toDateKey } from '../../src/lib/dates'
import type { VomitType } from '../../src/types'
import { queueDialog, waitForDialog, type DialogAction } from './browser'
import {
  clickAriaLabel,
  clickTestId,
  clickText,
  count,
  fillTestId,
  selectByText,
  testId,
  waitForEnabled,
  waitForTestId,
  waitForTestIdGone,
  waitForText,
} from './dom'

export type Tab = 'record' | 'media' | 'calendar' | 'stats' | 'alert' | 'settings'

const TAB_VIEW: Record<Tab, string> = {
  record: 'record-browser',
  media: 'media-view',
  calendar: 'calendar-view',
  stats: 'stats-view',
  alert: 'alert-view',
  settings: 'settings-view',
}

export function todayKey(): string {
  return toDateKey(new Date())
}

export function daysAgoKey(days: number): string {
  return toDateKey(addDays(new Date(), -days))
}

/** datetime-local value for a day key at the current wall-clock time */
export function localDateTime(dayKey: string): string {
  const now = new Date()
  return `${dayKey}T${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
}

/** Waits for the debounced form draft to reach IndexedDB */
export async function waitForDraft(page: Page, memo: string, id: 'record' | 'marker' = 'record'): Promise<void> {
  await page.waitForFunction(
    async (expected, draftId) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('to-app')
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
      try {
        const draft = await new Promise<{ memo?: string } | undefined>((resolve, reject) => {
          const request = db.transaction('draft', 'readonly').objectStore('draft').get(draftId)
          request.onsuccess = () => resolve(request.result as { memo?: string } | undefined)
          request.onerror = () => reject(request.error)
        })
        return draft?.memo === expected
      } finally {
        db.close()
      }
    },
    { timeout: 10_000, polling: 'raf' },
    memo,
    id,
  )
}

export async function openTab(page: Page, tab: Tab): Promise<void> {
  await clickTestId(page, `tab-${tab}`)
  await waitForTestId(page, TAB_VIEW[tab])
}

export async function onboard(page: Page, names: string[]): Promise<void> {
  await waitForTestId(page, 'onboarding')
  for (const name of names) {
    await fillTestId(page, 'onboarding-name', name)
    await clickTestId(page, 'onboarding-add')
    await waitForText(page, name, testId('onboarding'))
  }
  await clickTestId(page, 'onboarding-finish')
  await waitForTestId(page, 'tab-record')
}

export interface RecordOptions {
  types?: VomitType[]
  memo?: string
  datetime?: string
  catName?: string
}

export async function openAddRecord(page: Page): Promise<void> {
  await waitForTestId(page, 'fab-add')
  await clickTestId(page, 'fab-add')
  await clickTestId(page, 'fab-add-record')
  await waitForTestId(page, 'record-form')
}

export async function submitRecord(page: Page, options: RecordOptions = {}): Promise<void> {
  if (options.datetime) await fillTestId(page, 'record-datetime', options.datetime)
  if (options.catName) await selectByText(page, testId('record-cat'), options.catName)
  if (options.types) {
    const keys = await page.$$eval('[data-testid^="record-type-"]', (elements) =>
      elements.map((element) => (element.getAttribute('data-testid') ?? '').replace('record-type-', '')),
    )
    for (const key of keys) {
      const pressed = await page.$eval(
        testId(`record-type-${key}`),
        (element) => element.getAttribute('aria-pressed') === 'true',
      )
      const wanted = options.types.includes(key as VomitType)
      if (pressed !== wanted) await clickTestId(page, `record-type-${key}`)
    }
  }
  if (options.memo !== undefined) await fillTestId(page, 'record-memo', options.memo)
  await clickTestId(page, 'record-submit')
  await waitForTestIdGone(page, 'record-form')
}

export async function addRecord(page: Page, options: RecordOptions = {}): Promise<void> {
  await openAddRecord(page)
  await submitRecord(page, options)
}

export async function editRecord(page: Page, options: RecordOptions = {}): Promise<void> {
  await clickAriaLabel(page, '기록 메뉴')
  await clickTestId(page, 'record-edit')
  await waitForTestId(page, 'record-form')
  await submitRecord(page, options)
}

export async function deleteRecord(page: Page, action: DialogAction = 'accept'): Promise<void> {
  await clickAriaLabel(page, '기록 메뉴')
  queueDialog(page, action)
  await clickTestId(page, 'record-delete')
  const dialog = await waitForDialog(page, '기록을 삭제할까요?')
  if (dialog.action !== action) throw new Error(`Expected dialog action ${action}, got ${dialog.action}`)
}

export interface MarkerOptions {
  typeName?: string
  catNames?: string[]
  memo?: string
  datetime?: string
}

export async function addMarker(page: Page, options: MarkerOptions = {}): Promise<void> {
  await waitForTestId(page, 'fab-add')
  await clickTestId(page, 'fab-add')
  await clickTestId(page, 'fab-add-marker')
  await waitForTestId(page, 'marker-form')
  if (options.datetime) await fillTestId(page, 'marker-datetime', options.datetime)
  if (options.typeName) await selectByText(page, testId('marker-type'), options.typeName)
  for (const name of options.catNames ?? []) {
    const form = testId('marker-form')
    const pressed = await page.evaluate(
      (label, root) => {
        const scope = document.querySelector(root)
        const button = Array.from(scope?.querySelectorAll('button') ?? []).find(
          (element) => (element.textContent ?? '').trim() === label,
        )
        return button?.getAttribute('aria-pressed') === 'true'
      },
      name,
      form,
    )
    if (!pressed) await clickText(page, name, 'button', form)
  }
  if (options.memo !== undefined) await fillTestId(page, 'marker-memo', options.memo)
  await clickTestId(page, 'marker-submit')
  await waitForTestIdGone(page, 'marker-form')
}

export async function editMarker(page: Page, options: MarkerOptions = {}): Promise<void> {
  await clickAriaLabel(page, '마커 메뉴')
  await clickTestId(page, 'marker-edit')
  await waitForTestId(page, 'marker-form')
  if (options.memo !== undefined) await fillTestId(page, 'marker-memo', options.memo)
  await clickTestId(page, 'marker-submit')
  await waitForTestIdGone(page, 'marker-form')
}

export async function deleteMarker(page: Page, action: DialogAction = 'accept'): Promise<void> {
  await clickAriaLabel(page, '마커 메뉴')
  queueDialog(page, action)
  await clickTestId(page, 'marker-delete')
  const dialog = await waitForDialog(page, '마커를 삭제할까요?')
  if (dialog.action !== action) throw new Error(`Expected dialog action ${action}, got ${dialog.action}`)
}

export interface RuleOptions {
  windowDays?: number
  maxCount?: number
  typeLabel?: string
  catName?: string
}

export async function addRule(page: Page, options: RuleOptions = {}): Promise<void> {
  await openTab(page, 'alert')
  await waitForTestId(page, 'rule-form')
  if (options.catName) await selectByText(page, testId('rule-cat'), options.catName)
  if (options.typeLabel) await selectByText(page, testId('rule-type'), options.typeLabel)
  if (options.windowDays !== undefined) {
    await selectByText(page, testId('rule-window'), `${options.windowDays}일`)
  }
  if (options.maxCount !== undefined) await fillTestId(page, 'rule-max', String(options.maxCount))
  await clickTestId(page, 'rule-submit')
  await waitForText(
    page,
    `${options.windowDays ?? 1}일 내 ${options.maxCount ?? 3}회 이상 시 경고`,
    testId('alert-view'),
  )
}

export async function addCat(page: Page, name: string): Promise<void> {
  await openTab(page, 'settings')
  await clickTestId(page, 'cat-add')
  await waitForTestId(page, 'cat-form')
  await fillTestId(page, 'cat-name', name)
  await clickTestId(page, 'cat-submit')
  await waitForTestIdGone(page, 'cat-form')
  await waitForText(page, name, testId('settings-view'))
}

export async function renameCat(page: Page, from: string, to: string): Promise<void> {
  await openTab(page, 'settings')
  await clickAriaLabel(page, `${from} 메뉴`)
  await clickText(page, '이름 변경')
  await waitForTestId(page, 'cat-rename-input')
  await fillTestId(page, 'cat-rename-input', to)
  await clickTestId(page, 'cat-rename-save')
  await waitForText(page, to, testId('settings-view'))
}

export async function selectHeaderCat(page: Page, name: string): Promise<void> {
  await waitForEnabled(page, '[aria-label="고양이 선택"]')
  await selectByText(page, '[aria-label="고양이 선택"]', name)
}

/** Ensures the apply button is ready before clicking (the cropper initializes async) */
export async function applyCrop(page: Page): Promise<void> {
  await waitForTestId(page, 'crop-apply')
  await waitForEnabled(page, testId('crop-apply'))
  await clickTestId(page, 'crop-apply')
  await waitForTestIdGone(page, 'crop-apply')
}

export async function recordCount(page: Page): Promise<number> {
  return count(page, `${testId('record-browser')} ${testId('timeline-item')}[data-kind="record"]`)
}

export async function markerCount(page: Page): Promise<number> {
  return count(page, `${testId('record-browser')} ${testId('timeline-item')}[data-kind="marker"]`)
}
