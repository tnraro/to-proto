import type { ElementHandle, Page } from 'puppeteer-core'

export function testId(id: string): string {
  return `[data-testid="${id}"]`
}

export async function waitForTestId(page: Page, id: string, timeout = 15_000): Promise<void> {
  await page.waitForSelector(testId(id), { timeout, visible: true }).catch((error: unknown) => {
    throw new Error(`Test id "${id}" did not become visible`, { cause: error })
  })
}

export async function waitForTestIdGone(page: Page, id: string, timeout = 15_000): Promise<void> {
  await page.waitForSelector(testId(id), { hidden: true, timeout }).catch((error: unknown) => {
    throw new Error(`Test id "${id}" did not disappear`, { cause: error })
  })
}

export async function clickTestId(page: Page, id: string): Promise<void> {
  await clickSelector(page, testId(id))
}

export async function clickSelector(page: Page, selector: string): Promise<void> {
  await page.locator(selector).click().catch((error: unknown) => {
    throw new Error(`Could not click ${selector}`, { cause: error })
  })
}

export async function fillTestId(page: Page, id: string, value: string): Promise<void> {
  await fillSelector(page, testId(id), value)
}

export async function fillSelector(page: Page, selector: string, value: string): Promise<void> {
  // React tracks assignments through the element's own value setter. Calling the
  // prototype setter keeps the tracker stale, so the input event looks like a user edit.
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
  const handle = await page
    .waitForFunction(
      (label, elementSelector, rootSelector) => {
        const scope = document.querySelector(rootSelector)
        if (!scope) return null
        return (
          Array.from(scope.querySelectorAll<HTMLElement>(elementSelector))
            .filter((element) => {
              if (element.closest('[inert]')) return false
              if (element.getClientRects().length === 0) return false
              const style = getComputedStyle(element)
              if (style.visibility === 'hidden' || style.display === 'none') return false
              if ('disabled' in element && (element as HTMLButtonElement).disabled) return false
              return (element.textContent ?? '').trim() === label
            })
            .at(-1) ?? null
        )
      },
      { timeout: 15_000, polling: 'raf' },
      text,
      selector,
      root,
    )
    .catch((error: unknown) => {
      throw new Error(`No enabled ${selector} with text "${text}" in ${root}`, { cause: error })
    })

  const element = handle.asElement() as ElementHandle<Element> | null
  if (!element) {
    await handle.dispose()
    throw new Error(`No enabled ${selector} with text "${text}" in ${root}`)
  }
  try {
    await element.click()
  } finally {
    await handle.dispose().catch(() => {})
  }
}

export async function clickAriaLabel(page: Page, label: string): Promise<void> {
  await page
    .locator(`[aria-label="${label.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"]`)
    .click()
    .catch((error: unknown) => {
      throw new Error(`Could not click [aria-label="${label}"]`, { cause: error })
    })
}

export async function waitForText(page: Page, text: string, selector = 'body', timeout = 15_000): Promise<void> {
  await page
    .waitForFunction(
      (needle, target) => {
        const element = document.querySelector(target)
        return Boolean(element && (element.textContent ?? '').includes(needle))
      },
      { timeout },
      text,
      selector,
    )
    .catch((error: unknown) => {
      throw new Error(`Text "${text}" did not appear in ${selector}`, { cause: error })
    })
}

export async function waitForTextGone(page: Page, text: string, selector = 'body', timeout = 15_000): Promise<void> {
  await page
    .waitForFunction(
      (needle, target) => {
        const element = document.querySelector(target)
        return !element || !(element.textContent ?? '').includes(needle)
      },
      { timeout },
      text,
      selector,
    )
    .catch((error: unknown) => {
      throw new Error(`Text "${text}" did not disappear from ${selector}`, { cause: error })
    })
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
  await page
    .waitForFunction(
      (target) => {
        const element = document.querySelector(target) as HTMLButtonElement | null
        return Boolean(element && !element.disabled)
      },
      { timeout },
      selector,
    )
    .catch((error: unknown) => {
      throw new Error(`${selector} did not become enabled`, { cause: error })
    })
}
