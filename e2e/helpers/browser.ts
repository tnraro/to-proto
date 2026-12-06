import { accessSync, constants, existsSync, mkdirSync } from 'node:fs'
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import puppeteer, { type Browser, type BrowserContext, type Page } from 'puppeteer-core'

export const BASE_URL = process.env.E2E_BASE_URL ?? 'http://127.0.0.1:4173'
const HEADED = process.env.E2E_HEADED === '1'
const RESULT_DIR = join(process.cwd(), 'test-results')

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/google-chrome',
]

export type DialogAction = 'accept' | 'dismiss'

export interface DialogEntry {
  type: string
  message: string
  action: DialogAction
  /** False when the test did not queue an action for this dialog */
  expected: boolean
}

interface DialogState {
  queue: DialogAction[]
  log: DialogEntry[]
}

interface PageDiagnostics {
  pageErrors: string[]
  consoleErrors: { type: string; text: string }[]
  requestFailures: { url: string; errorText: string }[]
}

const dialogs = new WeakMap<Page, DialogState>()
const diagnostics = new WeakMap<Page, PageDiagnostics>()

export interface PageOptions {
  /** Keep the production service worker enabled */
  serviceWorker?: boolean
  /** Prepare same-origin storage before the app's first load */
  seed?: (page: Page) => Promise<void>
}

export async function launchBrowser(): Promise<Browser> {
  const browserURL = process.env.E2E_BROWSER_URL
  if (browserURL) {
    return puppeteer.connect({ browserURL, defaultViewport: null, protocolTimeout: 30_000 })
  }
  const executablePath = CHROME_CANDIDATES.find(usable)
  if (!executablePath) {
    throw new Error(
      'No Chromium found. Install it with "sudo pacman -S chromium", set CHROME_PATH, ' +
        'or point E2E_BROWSER_URL at a running Chrome DevTools endpoint.',
    )
  }
  return puppeteer.launch({
    executablePath,
    headless: !HEADED,
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
    defaultViewport: null,
    protocolTimeout: 30_000,
  })
}

/** Never close a browser shared through E2E_BROWSER_URL — only drop our connection */
export async function closeBrowser(browser: Browser | undefined): Promise<void> {
  if (!browser) return
  if (process.env.E2E_BROWSER_URL) browser.disconnect()
  else await browser.close()
}

function usable(path: string | undefined): path is string {
  if (!path || !existsSync(path)) return false
  try {
    accessSync(path, constants.X_OK)
    return true
  } catch {
    return false
  }
}

export async function withPage<T>(
  browser: Browser,
  name: string,
  fn: (page: Page) => Promise<T>,
  options: PageOptions = {},
): Promise<T> {
  return withContext(browser, name, async (context) => fn(await openApp(context, options)))
}

export async function withContext<T>(
  browser: Browser,
  name: string,
  fn: (context: BrowserContext) => Promise<T>,
): Promise<T> {
  const context = await browser.createBrowserContext()
  const pages: Page[] = []
  const newPage = context.newPage.bind(context)
  context.newPage = async () => {
    const page = await newPage()
    pages.push(page)
    return page
  }
  try {
    const result = await fn(context)
    assertPageHealth(pages)
    return result
  } catch (error) {
    await captureFailure(pages, name)
    throw error
  } finally {
    await context.close().catch(() => {})
  }
}

export async function openApp(context: BrowserContext, options: PageOptions = {}): Promise<Page> {
  const page = await context.newPage()
  page.setDefaultTimeout(15_000)
  page.setDefaultNavigationTimeout(30_000)
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }])
  await page.emulateTimezone('Asia/Seoul')
  await page.setExtraHTTPHeaders({ 'Accept-Language': 'ko-KR,ko;q=0.9' })

  const state: DialogState = { queue: [], log: [] }
  dialogs.set(page, state)
  page.on('dialog', async (dialog) => {
    const queued = state.queue.shift()
    const action = queued ?? 'dismiss'
    state.log.push({ type: dialog.type(), message: dialog.message(), action, expected: queued !== undefined })
    try {
      await (action === 'accept' ? dialog.accept() : dialog.dismiss())
    } catch {
      // The dialog may already be gone if the page navigated while it was open
    }
  })

  const pageDiagnostics: PageDiagnostics = { pageErrors: [], consoleErrors: [], requestFailures: [] }
  diagnostics.set(page, pageDiagnostics)
  page.on('pageerror', (error) => {
    pageDiagnostics.pageErrors.push(error instanceof Error ? (error.stack ?? error.message) : String(error))
  })
  page.on('console', (message) => {
    if (message.type() === 'error') pageDiagnostics.consoleErrors.push({ type: message.type(), text: message.text() })
  })
  page.on('requestfailed', (request) => {
    const errorText = request.failure()?.errorText ?? 'unknown'
    // Navigation and reloads cancel in-flight requests; those are not failures
    if (errorText === 'net::ERR_ABORTED') return
    const url = request.url()
    if (!options.serviceWorker && (url.includes('sw.js') || url.includes('registerSW'))) return
    pageDiagnostics.requestFailures.push({ url, errorText })
  })

  const cdp = await page.createCDPSession()
  await cdp.send('Emulation.setLocaleOverride', { locale: 'ko-KR' })
  await cdp.send('Network.enable')
  if (!options.serviceWorker) {
    await cdp.send('Network.setBlockedURLs', { urls: ['*sw.js*', '*registerSW*'] })
  }

  if (options.seed) {
    await page.goto(seedUrl(), { waitUntil: 'domcontentloaded' })
    await options.seed(page)
  }

  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' })
  await page.bringToFront()
  await page.waitForSelector('[data-testid="onboarding"], [data-testid="tab-record"]', { timeout: 30_000 })
  await page.addStyleTag({ content: '*{transition-duration:0ms !important;animation-duration:0ms !important}' })
  return page
}

/** A static same-origin asset used to seed storage before the app boots */
function seedUrl(): string {
  return new URL('icon.svg', BASE_URL.endsWith('/') ? BASE_URL : `${BASE_URL}/`).href
}

export function dialogLog(page: Page): DialogEntry[] {
  return dialogs.get(page)?.log ?? []
}

export function queueDialog(page: Page, action: DialogAction): void {
  dialogs.get(page)?.queue.push(action)
}

export async function waitForDialog(page: Page, text: string, timeout = 10_000): Promise<DialogEntry> {
  const deadline = Date.now() + timeout
  while (Date.now() < deadline) {
    const entry = dialogLog(page).find((d) => d.message.includes(text))
    if (entry) return entry
    await Bun.sleep(50)
  }
  throw new Error(`Dialog containing "${text}" did not appear`)
}

/** Fails the test when an unqueued dialog appeared or a queued action went unused */
function assertPageHealth(pages: Page[]): void {
  const problems: string[] = []
  for (const [index, page] of pages.entries()) {
    const pageNumber = index + 1
    const dialogState = dialogs.get(page)
    if (dialogState) {
      for (const entry of dialogState.log) {
        if (!entry.expected) {
          problems.push(`unexpected ${entry.type} dialog on page ${pageNumber}: ${entry.message}`)
        }
      }
      if (dialogState.queue.length > 0) {
        problems.push(`${dialogState.queue.length} queued dialog action(s) unused on page ${pageNumber}`)
      }
    }
    for (const error of diagnostics.get(page)?.pageErrors ?? []) {
      problems.push(`uncaught page error on page ${pageNumber}: ${error}`)
    }
  }
  if (problems.length > 0) throw new Error(problems.join('\n'))
}

async function captureFailure(pages: Page[], name: string): Promise<void> {
  if (pages.length === 0) return
  mkdirSync(RESULT_DIR, { recursive: true })
  for (const [index, page] of pages.entries()) {
    const suffix = pages.length > 1 ? `-${index + 1}` : ''
    await capturePage(page, join(RESULT_DIR, `${safeName(name)}${suffix}`))
  }
}

async function capturePage(page: Page, base: string): Promise<void> {
  try {
    await page.screenshot({ path: `${base}.png`, fullPage: true })
  } catch {
    // The browser may already be closed; the original error is more useful
  }

  const pageDiagnostics = diagnostics.get(page)
  const payload = {
    url: page.url(),
    title: await page.title().catch(() => ''),
    consoleErrors: pageDiagnostics?.consoleErrors ?? [],
    pageErrors: pageDiagnostics?.pageErrors ?? [],
    requestFailures: pageDiagnostics?.requestFailures ?? [],
    dialogs: dialogLog(page),
  }
  try {
    await writeFile(`${base}.json`, JSON.stringify(payload, null, 2))
  } catch {
    // Artifact capture must not mask the original failure
  }
  try {
    await writeFile(`${base}.html`, await page.content())
  } catch {
    // Artifact capture must not mask the original failure
  }
}

function safeName(name: string): string {
  return name.replace(/[^a-z0-9-_]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'failure'
}
