# E2E Testing

Strategy and rules for browser tests. Commands and environment setup live in `development.md`.

## Scope

E2E tests cover critical user journeys that require a real browser: persistence across reloads, multi-tab consistency, service worker and offline behavior, file and media handling, pointer gestures, and the accessibility tree.

Pure logic, validation, thresholds, and migration algorithms belong in unit tests. Do not repeat them in E2E. The test pyramid still applies: many unit tests, fewer integration tests, and a small E2E layer. A 70/20/10 split is a starting guess, not a target.

Each test should cover one meaningful behavior and produce a failure title that identifies what broke. Avoid both extremes: a test per assertion is too expensive in E2E, and a single test for an entire application journey hides the failing step.

## Rules

### Test user-visible behavior

Assert what a user can see or do: rendered text, accessible roles and names, enabled state, URL, and persisted state after reload. Do not assert internal state, CSS classes, DOM position, or implementation details.

Prefer role and accessible name, then label and visible text. Use `data-testid` only where the semantic query is ambiguous or unstable, and treat it as a contract. Never use CSS classes, XPath, or positional selectors.

Automated accessibility scans catch only a subset of issues. Keep them, but do not treat a clean scan as proof of accessibility.

### Isolate every test

Every test gets a fresh browser context. Do not share IndexedDB, localStorage, cookies, caches, or service workers between tests.

Tests must pass alone, in any order, and when repeated. Do not depend on state left by a previous test. Set up what the test needs; clean up before the test rather than after it, because `afterEach` is not guaranteed to run after a crash.

Service workers stay blocked unless the test is specifically about PWA behavior.

### Remove non-determinism

Fix timezone, locale, viewport, and motion preferences in the harness. Control time when a test depends on dates or timers.

Do not use bare sleeps. Wait for a rendered condition, a storage effect, or a network response. Avoid `networkidle`; it is unreliable for applications with background work.

Stub or fake third-party services at the boundary. Test only behavior you control. Use unique data when tests share a backend; per-context IndexedDB makes collisions unlikely in this app, but fixtures still follow the rule.

### Wait and assert

Use auto-waiting interactions and retrying assertions where the tool provides them. Prefer semantic locators and interactions that verify visibility, enabled state, and a stable target before acting; do not click through arbitrary page scripts that bypass those checks.

Assert the specific outcome: text, count, enabled state, URL, or persisted state after reload. An assertion that only proves "no exception was thrown" is not an E2E assertion.

When an asynchronous side effect has no UI signal, wait for the observable effect (an IndexedDB record, a service worker state) rather than a timer.

### Prepare state deliberately

Use the UI for the flow under test. For everything else, seed state programmatically or through the smallest reliable path. Avoid repeating a long UI setup in every test when the setup itself is not the behavior under test.

Do not add test-only branches to application code.

### Make failures diagnosable

Capture a screenshot, a DOM snapshot, console errors, page errors, and failed requests on failure. Keep failure artifacts and upload them in CI.

Assertion messages should include the selector, the expected value, and relevant page state. Prefer a trace or timeline when available; a screenshot alone rarely explains an asynchronous failure.

### Treat flakiness as a defect

A test that passes intermittently is broken. Do not normalize retries.

Quarantine flaky tests, assign an owner and a deadline, and fix the root cause. Retries may be used to classify a test as flaky, but the flaky result must be visible. Run a periodic flake-detection job with repetition and randomized order; keep the pull-request gate strict.

### Keep CI fast and trustworthy

Run E2E on every pull request, headless, on a pinned browser. Fail fast and do not allow `.only` in CI.

Publish a machine-readable report and failure artifacts. Parallelize or shard only after measuring; browser startup cost can outweigh the gain for a small suite. Target a runtime developers will actually wait for.
