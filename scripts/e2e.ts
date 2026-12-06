import { accessSync, constants, existsSync, mkdirSync } from 'node:fs'

const root = process.cwd()
const port = Number(process.env.E2E_PORT ?? 4173)
const baseUrl = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${port}`
const externalServer = Boolean(process.env.E2E_BASE_URL)
const browserUrl = process.env.E2E_BROWSER_URL
const serverTimeoutMs = 45_000
const testTimeoutMs = 90_000
const junitFile = 'test-results/junit.xml'
const extraTestArgs = process.argv.slice(2)

const BROWSER_CANDIDATES = [
  process.env.CHROME_PATH,
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/google-chrome',
]

function executable(path: string | undefined): string | null {
  if (!path || !existsSync(path)) return null
  try {
    accessSync(path, constants.X_OK)
    return path
  } catch {
    return null
  }
}

function resolveBrowser(): string {
  if (browserUrl) return browserUrl
  const found = BROWSER_CANDIDATES.map(executable).find(Boolean)
  if (!found) {
    throw new Error(
      'No Chromium found. Install it with "sudo pacman -S chromium", set CHROME_PATH, ' +
        'or point E2E_BROWSER_URL at a running Chrome DevTools endpoint.',
    )
  }
  return found
}

async function run(args: string[], env: Record<string, string | undefined> = process.env): Promise<number> {
  const proc = Bun.spawn(args, { cwd: root, env, stdio: ['inherit', 'inherit', 'inherit'] })
  return proc.exited
}

async function waitForServer(url: string): Promise<void> {
  const deadline = Date.now() + serverTimeoutMs
  let lastError: unknown
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url)
      if (res.ok) return
      lastError = new Error(`HTTP ${res.status}`)
    } catch (err) {
      lastError = err
    }
    await Bun.sleep(100)
  }
  throw new Error(`Preview server did not become ready at ${url}: ${String(lastError)}`)
}

function testFiles(): string[] {
  // Bun only treats an argument as a path (not a name filter) when it starts with ./ or /
  return [...new Bun.Glob('e2e/**/*.e2e.ts').scanSync({ cwd: root, onlyFiles: true })].sort().map((file) => `./${file}`)
}

const browser = resolveBrowser()
console.log(`[e2e] browser: ${browser}`)

let server: Bun.Subprocess | null = null
let exitCode = 1

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => {
    server?.kill()
    process.exit(signal === 'SIGINT' ? 130 : 143)
  })
}

try {
  if (!externalServer && process.env.E2E_SKIP_BUILD !== '1') {
    const buildCode = await run(['bun', 'run', 'build'])
    if (buildCode !== 0) throw new Error(`Build failed with exit code ${buildCode}`)
  }

  if (!externalServer) {
    server = Bun.spawn(
      ['bunx', 'vite', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
      { cwd: root, env: { ...process.env, BROWSER: 'none' }, stdio: ['ignore', 'inherit', 'inherit'] },
    )
    await waitForServer(baseUrl)
  }

  const files = testFiles()
  if (files.length === 0) throw new Error('No e2e specs found')

  const testArgs = ['bun', 'test', '--timeout', String(testTimeoutMs)]
  if (process.env.E2E_JUNIT === '1') {
    mkdirSync('test-results', { recursive: true })
    testArgs.push('--reporter=junit', `--reporter-outfile=${junitFile}`)
  }
  testArgs.push(...extraTestArgs, ...files)

  exitCode = await run(testArgs, {
    ...process.env,
    TZ: 'Asia/Seoul',
    E2E_BASE_URL: baseUrl,
    ...(browserUrl ? { E2E_BROWSER_URL: browserUrl } : {}),
  })
} finally {
  if (server) {
    server.kill()
    await server.exited
  }
}

process.exitCode = exitCode
