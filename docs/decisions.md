# Design Decisions

Rationale behind non-obvious design choices. What the system does is visible in the code; this file records why it does it that way. If a decision changes, update this file.

## Migrations are synchronous and versioned by list position

`Migration.up` must be synchronous: it runs inside the `upgradeneeded` transaction, which commits as soon as its request queue goes idle, so async work cannot be reliably awaited there — a rejected promise would surface as an unhandled rejection while the DB still opens. `DB_VERSION` is `MIGRATIONS.length` and each migration's version is its index + 1, so the previously possible drift between a hardcoded constant and the migration list is impossible by construction.

## E2E tests drive system Chromium through puppeteer-core

Playwright is excluded because Arch Linux is not a supported target. `puppeteer-core` is a CDP client only: it never downloads a browser, so the same specs run against Arch's `chromium` package locally and against Chrome on CI (`browser-actions/setup-chrome`, passed as `CHROME_PATH`). Specs use the `.e2e.ts` suffix and an explicit runner (`scripts/e2e.ts`), which keeps a bare `bun test` browser-free. Every test gets a fresh browser context, so IndexedDB, localStorage, caches, and service workers start empty. Service workers are blocked by default because a stale precache would assert against old assets; only the PWA spec opts in.

## Data migrations run async after the DB opens

Schema migrations stay synchronous inside `upgradeneeded`; data migrations run after the connection opens and block the first read/write — all store access goes through `openDB`, which awaits them. Their `up` is async because it awaits IDB requests inside a normal readwrite transaction, where pending requests keep the transaction alive; other async work (image decode, fetch) must happen outside the tx.

Progress is a `meta`-store marker written inside each migration's own transaction rather than in localStorage: writing it in the same tx makes the migration atomic (a crash retries it whole), and transaction serialization keeps concurrent tabs from double-applying. Migrations must never blind-write: they can run on empty stores (fresh installs) and retry after a crash, so inserts must be existence-guarded and id changes must cascade every reference within the same transaction.

Seeded defaults (the built-in '식사' marker type) belong in data migrations rather than app code: the marker makes the seed run exactly once, so a user deleting the default is respected — an app-level "seed when empty" would resurrect it on every launch. If a user already created a type named '식사', its id is canonicalized to the fixed `meal` id and referencing markers are cascaded, instead of seeding a duplicate.

## Media ownership is derived, and deletion is atomic

The media manager lists one item per `photos` key and derives its owners by scanning `records`, `markers`, and `cats`. A separate owner index would duplicate data that already lives in those stores and would drift after edits, migrations, or failed writes. Unreferenced keys are shown instead of hidden so storage can be reclaimed and integrity problems stay visible.

Deleting media runs one transaction across `photos`, `records`, `markers`, and `cats`: every owner reference is stripped and the blob is removed together. Owners themselves stay. This makes dangling references impossible even when the same blob is referenced from several owners, and it keeps the media manager from needing owner-specific deletion paths.
