import type { Page } from 'puppeteer-core'

export function testId(id: string): string {
  return `[data-testid="${id}"]`
}

export async function waitForTestId(page: Page, id: string, timeout = 15_000): Promise<void> {
  await page.waitForSelector(testId(id), { timeout, visible: true })
}

export async function waitForTestIdGone(page: Page, id: string, timeout = 15_000): Promise<void> {
  await page.waitForSelector(testId(id), { hidden: true, timeout })
}

export async function clickTestId(page: Page, id: string, index = 0): Promise<void> {
  const handles = await page.$$(testId(id))
  const handle = handles[index]
  if (!handle) throw new Error(`No element at ${testId(id)}[${index}]`)
  await handle.click()
}

export async function clickSelector(page: Page, selector: string, index = 0): Promise<void> {
  const handles = await page.$$(selector)
  const handle = handles[index]
  if (!handle) throw new Error(`No element at ${selector}[${index}]`)
  await handle.click()
}

export async function fillTestId(page: Page, id: string, value: string): Promise<void> {
  await fillSelector(page, testId(id), value)
}

export async function fillSelector(page: Page, selector: string, value: string): Promise<void> {
  await page.$eval(
    selector,
    (element, next) => {
      const input = element as HTMLInputElement | HTMLTextAreaElement
      const prototype =
        input instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
      const setter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set
      setter?.call(input, next)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    },
    value,
  )
}

export async function selectByText(page: Page, selector: string, text: string): Promise<void> {
  await page.$eval(
    selector,
    (element, label) => {
      const select = element as HTMLSelectElement
      const option = Array.from(select.options).find((o) => (o.textContent ?? '').trim() === label)
      if (!option) throw new Error(`Option "${label}" not found`)
      select.value = option.value
      select.dispatchEvent(new Event('change', { bubbles: true }))
    },
    text,
  )
}

export async function clickText(
  page: Page,
  text: string,
  selector = 'button',
  root = 'body',
): Promise<void> {
  const clicked = await page.evaluate(
    (label, elementSelector, rootSelector) => {
      const scope = document.querySelector(rootSelector)
      if (!scope) return false
      const match = Array.from(scope.querySelectorAll<HTMLElement>(elementSelector))
        .filter((element) => {
          if (element.closest('[inert]')) return false
          if (element.getClientRects().length === 0) return false
          const style = getComputedStyle(element)
          if (style.visibility === 'hidden' || style.display === 'none') return false
          return (element.textContent ?? '').trim() === label
        })
        .at(-1)
      if (!match) return false
      match.click()
      return true
    },
    text,
    selector,
    root,
  )
  if (!clicked) throw new Error(`No visible ${selector} with text "${text}" in ${root}`)
}

export async function clickAriaLabel(page: Page, label: string): Promise<void> {
  const clicked = await page.evaluate((name) => {
    const match = Array.from(document.querySelectorAll<HTMLElement>('[aria-label]'))
      .filter((element) => {
        if (element.closest('[inert]')) return false
        if (element.getClientRects().length === 0) return false
        return element.getAttribute('aria-label') === name
      })
      .at(-1)
    if (!match) return false
    match.click()
    return true
  }, label)
  if (!clicked) throw new Error(`No visible element with aria-label "${label}"`)
}

export async function waitForText(page: Page, text: string, selector = 'body', timeout = 15_000): Promise<void> {
  await page.waitForFunction(
    (needle, target) => {
      const element = document.querySelector(target)
      return Boolean(element && (element.textContent ?? '').includes(needle))
    },
    { timeout },
    text,
    selector,
  )
}

export async function waitForTextGone(page: Page, text: string, selector = 'body', timeout = 15_000): Promise<void> {
  await page.waitForFunction(
    (needle, target) => {
      const element = document.querySelector(target)
      return Boolean(element && !(element.textContent ?? '').includes(needle))
    },
    { timeout },
    text,
    selector,
  )
}

export async function text(page: Page, selector: string): Promise<string> {
  return page.$eval(selector, (element) => (element.textContent ?? '').trim())
}

export async function value(page: Page, selector: string): Promise<string> {
  return page.$eval(selector, (element) => (element as HTMLInputElement).value)
}

export async function count(page: Page, selector: string): Promise<number> {
  return page.$$eval(selector, (elements) => elements.length)
}

export async function isDisabled(page: Page, selector: string): Promise<boolean> {
  return page.$eval(selector, (element) => (element as HTMLButtonElement).disabled)
}

export async function waitForEnabled(page: Page, selector: string, timeout = 15_000): Promise<void> {
  await page.waitForFunction(
    (target) => {
      const element = document.querySelector(target) as HTMLButtonElement | null
      return Boolean(element && !element.disabled)
    },
    { timeout },
    selector,
  )
}
