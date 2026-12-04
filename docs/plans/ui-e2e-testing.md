# UI E2E test plan

Status: implemented — 2026-12-04

## Goal

Cover the user journeys that unit tests cannot reach — real Chromium, real
IndexedDB, real canvas/photo handling, real pointer gestures — against a
production build. Keep the pure-logic unit suite as-is; E2E covers integration
and regressions in wiring, not every branch.

## Constraints

- Playwright is excluded. The project must run on Arch Linux, and Playwright's
  officially supported Linux targets do not include Arch.
- Do not download a browser during `bun install`. Developers already have a
  system Chromium; CI can provide one explicitly.
- `bun test src/lib` must stay fast and browser-free. Browser tests must not be
  picked up by a bare `bun test`.
- Tests must be deterministic enough to gate deployment; flaky specs are worse
  than missing specs.

## Tool decision

Use **`puppeteer-core` + system Chromium + Bun's test runner**.

`puppeteer-core` is a CDP client only; it never downloads or launches a bundled
browser. It talks to `chromium` from Arch's official `extra` repository and to
Chrome on the Ubuntu CI runner. This keeps the local and CI APIs identical and
avoids a WebDriver/chromedriver version-matching layer.

| Option | Verdict | Reason |
| --- | --- | --- |
| Playwright | rejected | Project constraint: no Arch support. |
| Cypress | rejected | Bundled Electron/runtime; heavy; Arch is not an official target. |
| WebdriverIO / Selenium | rejected | Needs a chromedriver matched to the system Chromium; one more version-skew failure mode. |
| Vitest + jsdom | rejected for E2E | No real layout, canvas, IndexedDB, service worker, or pointer gestures. Still useful for future component tests, but not a substitute. |
| **Puppeteer-core + system Chromium** | **chosen** | Pure CDP client, no browser download, first-class Chromium on Arch, same code locally and in CI. |

Prerequisites:

```sh
sudo pacman -S chromium          # official package, currently 158.x
bun add -d puppeteer-core @types/bun
```

Browser resolution order: `CHROME_PATH`, `/usr/bin/chromium`,
`/usr/bin/chromium-browser`, `/usr/bin/google-chrome-stable`,
`/usr/bin/google-chrome`. Fail with an actionable message if none exist. Do not
add the full `puppeteer` package, which triggers a Chrome download.

## Harness

### Runner

`scripts/e2e.ts` orchestrates the run:

1. Resolve Chromium and log its version.
2. Build unless `E2E_SKIP_BUILD=1`.
3. Start `vite preview --host 127.0.0.1 --port 4173 --strictPort` (port
   overridable via `E2E_PORT`).
4. Poll the base URL until HTTP 200, with a hard timeout and server output in
   the error message.
5. Run Bun test with explicit `e2e/**/*.e2e.ts` paths and a 30s per-test
   timeout.
6. Kill the preview server on success, failure, or signal; exit with the test
   code.

Test files use the `.e2e.ts` suffix, not `.test.ts`, so a bare `bun test` never
tries to launch a browser without a server.

`E2E_BASE_URL` can point the suite at an already-running server; this is the
fast local iteration path. `E2E_HEADED=1` shows the browser for debugging.

### Isolation

- One browser per spec file, launched in `beforeAll` with a 30s hook timeout.
- One fresh `browser.createBrowserContext()` per test, closed in `afterEach`.
  Closing the context clears IndexedDB, localStorage, Cache Storage, and
  service-worker registrations, so every test starts as a first-run install.
- Default viewport: 390x844, DPR 2, `isMobile` and `hasTouch` enabled. Add one
  desktop smoke later; do not duplicate every spec.
- Locale `ko-KR`, timezone `Asia/Seoul`, `TZ=Asia/Seoul` for the test process.
  Compute "today" from the same clock; never hardcode dates.
- Block requests ending in `/sw.js` by default. The PWA spec opts in to service
  workers and uses a persistent temporary profile instead of an incognito
  context.
- Inject `prefers-reduced-motion: reduce` and a stylesheet that disables CSS
  transitions. Wait for app state, not fixed sleeps; the calendar and modal
  transitions are 200ms.
- Register a dialog handler that records messages and accepts (or dismisses)
  explicitly. Draft restore and delete confirmations must be intentional, never
  accidental auto-accepts.
- On failure, write a full-page screenshot to `test-results/<spec>-<test>.png`.
  CI uploads that directory.

### Helpers

```
e2e/
  helpers/browser.ts    launch, context/page setup, dialog and failure hooks
  helpers/app.ts        onboarding, records, markers, rules, tabs, dates
  helpers/dom.ts        selectors and text assertions
  helpers/a11y.ts       axe-core injection and analysis
  fixtures/photo.png    64x64 PNG for upload/crop tests
  *.e2e.ts
```

Controlled React inputs are set with the native value setter plus a bubbling
`input` event. For Korean text, prefer `locator.fill()` or CDP
`Input.insertText` over `page.type()`, which can lose CJK characters depending
on the keyboard layout. Selects use `page.select()`. The hidden file input is
driven directly with `uploadFile()`.

## Selector strategy

Prefer existing roles and accessible names (`aria-label`, dialog headings,
button text). Add a small, inert set of `data-testid` anchors only where the
same Korean copy appears in multiple places or where structure is ambiguous:

- Nav tabs: `data-testid="tab-{record|calendar|stats|alert|settings}"`
- FAB: `data-testid="fab-add"`
- Onboarding: `onboarding`, `onboarding-name`, `onboarding-add`,
  `onboarding-finish`
- Record form: `record-form`, `record-type-{key}`, `record-memo`,
  `record-submit`, `record-cancel`
- Marker form: `marker-form`, `marker-type`, `marker-submit`
- Calendar: `month-label`, `day-cell-{YYYY-MM-DD}`, `day-view`,
  `day-view-close`
- Timeline: `timeline-item` with `data-kind="record|marker"`
- Photo input: `photo-input` on both `PhotoPicker` and `PhotoSection` inputs

Assertions should use visible text (cat name, memo, type label, alert count).
Never select by Tailwind class or DOM depth.

## Test suite

### Phase 1 — MVP, gate-worthy (0.5–1.5 days)

| Spec | Flow | Key assertions |
| --- | --- | --- |
| `onboarding.e2e.ts` | Fresh context → add two cats → finish | Onboarding is the only screen; calendar appears; both cats in settings; reload still shows both |
| `records.e2e.ts` | FAB → record form → type + memo → submit | Record appears in the record tab and day view; edit updates memo/type; delete with confirm removes it; reload keeps the deletion |
| `markers.e2e.ts` | FAB → marker form (default `식사`) → cat + memo → submit | Default seeded type exists; marker appears in day view and record tab; calendar cell shows the type name; delete removes it |
| `alerts.e2e.ts` | Alert tab → rule (1 day, max 1) → add a record | Alert modal shows cat/type/current count; acknowledging closes it; alert history and nav badge show the entry |
| `settings.e2e.ts` | Add second cat, rename, switch header filter | Calendar and stats honor the header cat filter; record tab still shows all; reset all returns to onboarding |

### Phase 2 — deeper coverage (1–2 days)

| Spec | Flow | Key assertions |
| --- | --- | --- |
| `drafts.e2e.ts` | Type into record form, close, reopen | Discard confirmation; draft-restore prompt; restored values are intact; discard clears the draft |
| `photos.e2e.ts` | Upload fixture → crop apply → save | Thumbnail renders from IndexedDB; survives reload; removing the photo deletes the blob; photo count updates |
| `stats.e2e.ts` | Create records with different types | Total count, type legend values, period switch (7/30/90/all) |
| `calendar-gestures.e2e.ts` | Wheel one month; open day view; swipe day; pull down | Month label changes by one; selected day moves by one; pull-to-close returns to month view |
| `experiment.e2e.ts` | Change calendar indicator in settings | Count/pie/summary indicator changes; localStorage flag survives reload |

### Phase 3 — optional, non-gating at first (1 day)

- `pwa.e2e.ts`: service worker registers, offline reload still serves the app,
  update prompt appears after a new build. Use a persistent temp profile.
- `multi-tab.e2e.ts`: add a record in tab B, open a form in tab A, verify the
  refreshed cat/record lists.
- `a11y.e2e.ts`: axe-core smoke on onboarding, record form, and day view.

Keep the deploy-gating suite to Phase 1 and the stable parts of Phase 2.

## CI

Replace the deploy-only workflow with one pipeline:

- Trigger on `pull_request` and `push` to `main`.
- Job `verify`: `bun install --frozen-lockfile`, `tsc -b --noEmit`, `oxlint`,
  `bun test src/lib`, `bun run build`.
- Job `e2e`: needs `verify`; install Chrome with
  `browser-actions/setup-chrome@v1`, pass its output as `CHROME_PATH`, run
  `bun run test:e2e` (the runner builds the app itself).
- Upload `test-results/` when the E2E job fails.
- Deploy job: `needs: [verify, e2e]`, runs only for pushes to `main`.

Target runtime for the gating suite: under three minutes on GitHub's runner.

## Implementation order

1. Add `puppeteer-core`, `@types/bun`, `scripts/e2e.ts`, `tsconfig.e2e.json`,
   and the browser/context helpers. Prove it with the onboarding spec. (0.5–1 day)
2. Add the minimal `data-testid` anchors and app helpers; write record CRUD. (1 day)
3. Add markers, alerts, and settings specs. (0.5–1 day)
4. Add drafts, photos, stats, and gesture specs; stabilize waits. (1–2 days)
5. Wire CI, failure artifacts, and docs; run the suite repeatedly to catch
   flakes. (0.5 day)

## Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| Gesture specs are flaky under CDP pointer emulation | Gesture state machines are already unit-tested; E2E asserts only the visible outcome and uses generous state waits. Drop a gesture spec from the gate if it cannot pass 20 consecutive runs. |
| Service-worker cache serves stale assets | Block `/sw.js` by default; fresh context per test; dedicated persistent profile only for the PWA spec. |
| Headless canvas/crop differences | Use a tiny fixture, allow software rendering, wait for the cropper's apply button; if still unstable, keep photo persistence coverage and drop the crop interaction from the gate. |
| System Chromium is newer than `puppeteer-core`'s protocol pin | Log both versions, keep `puppeteer-core` current, use Chrome stable in CI. CDP is generally forward-compatible; if not, align versions. |
| Bun + Puppeteer incompatibility | Bun has supported Puppeteer since 0.6.7; if a blocker appears, the same specs run under `node --test` with no test-code changes beyond the runner. |
| Date/time flake near midnight | Fixed timezone, compute dates in the test process, assert on relative labels where possible. |
| Test-only attributes leak into production | Attributes are inert and limited to stable anchors; no test-only branches or global hooks in app code. |

## Acceptance criteria

- `bun run test:e2e` passes locally on Arch with system Chromium and in CI.
- The gating suite is independent (safe to randomize) and runs in under three
  minutes.
- Failures produce a screenshot with the failing page state.
- No Playwright dependency or browser download is added.
- Existing `tsc -b --noEmit`, `oxlint`, `bun test src/lib`, and `bun run build`
  remain green.
- `docs/development.md` documents the Chromium prerequisite and commands;
  `docs/decisions.md` records the Puppeteer-core/system-Chromium rationale.

## Out of scope

- Firefox and WebKit coverage.
- Visual regression snapshots.
- Load, performance, and security testing.
- Replacing the existing pure-logic unit tests.
