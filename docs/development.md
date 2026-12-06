# Development

Procedures for working on this project. What exists and how it behaves lives in the source code; this file covers only commands and rules that the code does not show.

## Requirements

- [bun](https://bun.sh)
- Chromium, for the browser E2E suite (`sudo pacman -S chromium` on Arch). Not needed for the dev server, unit tests, or builds.

## Commands

```sh
bun install          # install dependencies
bun run dev          # start the Vite dev server
bun run build        # tsc -b && vite build
bun oxlint --fix --format=agent   # lint (auto-fix + agent output)
bun test src/lib     # unit tests (pure logic: filters, migrations, thresholds)
bun run test:e2e     # build, start vite preview, run the Chromium E2E suite
bun run icons        # regenerate public/ icons (scripts/gen-icons.mjs, sharp-based)
```

`bun test` without a path never launches a browser; browser specs live in `e2e/**/*.e2e.ts`.

### E2E environment

Strategy and rules: `docs/e2e-testing.md`.

`scripts/e2e.ts` builds the app, starts `vite preview` on port 4173, runs the specs, and stops the server.

- `CHROME_PATH` — Chromium executable. Defaults to `/usr/bin/chromium`, `chromium-browser`, `google-chrome-stable`, `google-chrome`.
- `E2E_SKIP_BUILD=1` — reuse the existing `dist/` for faster iteration.
- `E2E_BASE_URL` — test against an already-running server instead of starting a preview.
- `E2E_BROWSER_URL` — attach to a running Chrome DevTools endpoint (for example a container) instead of launching Chromium.
- `E2E_PORT` — preview port, default 4173.
- `E2E_HEADED=1` — show the browser while debugging.
- `E2E_JUNIT=1` — also write `test-results/junit.xml`.

Arguments after `--` are forwarded to `bun test`, for example `bun run test:e2e -- --rerun-each=3 --randomize`.

Failures write a screenshot, DOM snapshot, and JSON diagnostics to `test-results/`. With `E2E_BROWSER_URL` the browser may run on another host or in a container; file-upload fixtures are resolved by the browser, so the repository must be readable at the same path there.

## Verification

Run the full check before finishing any change:

```sh
bunx tsc -b --noEmit && bun oxlint --fix --format=agent && bun test src/lib && bun run build
bun run test:e2e
```

## Rules

- Changing the IndexedDB schema requires adding a migration in `src/lib/migrations.ts`. Never edit already-shipped migration snapshots — add a new version instead.
- Browser specs use the `.e2e.ts` suffix and go through `e2e/helpers/`: one fresh browser context per test, service workers blocked unless the spec opts in. Wait for rendered state, not fixed delays; assert visible text. Add `data-testid` only where roles and accessible names are ambiguous, and never add test-only branches to app code.
- Follow AGENTS.md for comment and documentation policy.
