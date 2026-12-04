import { accessSync, constants, existsSync, mkdirSync } from 'node:fs'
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
}

interface DialogState {
  queue: DialogAction[]
  log: DialogEntry[]
}

const dialogs = new WeakMap<Page, DialogState>()

export interface PageOptions {
  /** Keep the production service worker enabled */
  serviceWorker?: boolean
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
    return await fn(context)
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
    const action = state.queue.shift() ?? 'accept'
    state.log.push({ type: dialog.type(), message: dialog.message(), action })
    try {
      await (action === 'accept' ? dialog.accept() : dialog.dismiss())
    } catch {
      // The dialog may already be gone if the page navigated while it was open
    }
  })

  const cdp = await page.createCDPSession()
  await cdp.send('Emulation.setLocaleOverride', { locale: 'ko-KR' })
  await cdp.send('Network.enable')
  if (!options.serviceWorker) {
    await cdp.send('Network.setBlockedURLs', { urls: ['*sw.js*', '*registerSW*'] })
  }

  await page.goto(BASE_URL, { waitUntil: 'domcontentloaded' })
  await page.bringToFront()
  await page.waitForSelector('[data-testid="onboarding"], [data-testid="tab-record"]', { timeout: 30_000 })
  await page.addStyleTag({ content: '*{transition-duration:0ms !important;animation-duration:0ms !important}' })
  return page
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

async function captureFailure(pages: Page[], name: string): Promise<void> {
  if (pages.length === 0) return
  mkdirSync(RESULT_DIR, { recursive: true })
  for (const [index, page] of pages.entries()) {
    const suffix = pages.length > 1 ? `-${index + 1}` : ''
    const file = join(RESULT_DIR, `${safeName(name)}${suffix}.png`)
    try {
      await page.screenshot({ path: file, fullPage: true })
    } catch {
      // The browser may already be closed; the original error is more useful
    }
  }
}

function safeName(name: string): string {
  return name.replace(/[^a-z0-9-_]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'failure'
}
