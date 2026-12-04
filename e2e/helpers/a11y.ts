import type { Page } from 'puppeteer-core'
import axe from 'axe-core'

export interface AxeViolation {
  id: string
  impact: string | null
  help: string
  nodes: string[]
}

interface BrowserAxe {
  run: (
    context: Element,
    options?: { runOnly?: { type: 'rule'; values: string[] } },
  ) => Promise<{
    violations: Array<{
      id: string
      impact: string | null
      help: string
      nodes: Array<{ target: Array<string | string[]> }>
    }>
  }>
}

const injected = new WeakSet<Page>()

export async function analyze(page: Page, selector = 'body'): Promise<AxeViolation[]> {
  if (!injected.has(page)) {
    await page.addScriptTag({ content: axe.source })
    injected.add(page)
  }
  return page.evaluate(async (target) => {
    const api = (window as unknown as { axe: BrowserAxe }).axe
    const root = document.querySelector(target)
    if (!root) throw new Error(`No element for ${target}`)
    const results = await api.run(root)
    return results.violations.map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      help: violation.help,
      nodes: violation.nodes.map((node) => node.target.map((t) => (Array.isArray(t) ? t.join(' ') : t)).join(' ')),
    }))
  }, selector)
}

/** Color contrast is a design-token concern covered by the visual review, not this smoke test */
export function withoutContrast(violations: AxeViolation[]): AxeViolation[] {
  return violations.filter((violation) => violation.id !== 'color-contrast')
}
