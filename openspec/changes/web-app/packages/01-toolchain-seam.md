# Package 01: toolchain and seam

Wave 1, alone. Read `00-common.md` first; design D1, D2, D3, D5 (all of it), D6.2 ("The stub and
the self-test"), D7.

## Goal

The `web/` project exists with its pinned toolchain; `Platform`, both clocks and the hook work
and are unit-tested; the boundary check enforces the seam; the stub page of the self-test
builds; CI and the local check run lint, type check, unit tests and build.

## Files you own (all new unless marked)

- `web/package.json`, `web/pnpm-lock.yaml`, `web/tsconfig.json`, `web/vite.config.ts`,
  `web/vite.stub.config.ts`, `web/biome.json`, `web/index.html`, `web/public/robots.txt`,
  `web/README.md`
- `web/src/main.ts` (creates the platform, installs the hook, shows an empty page; package 04
  replaces it), `web/src/core/types.ts` (D4.1, complete)
- `web/src/platform/**`: `types.ts`, `index.ts`, `clock-system.ts`, `clock-sim.ts`, `busy.ts`,
  `frames.ts`, `net.ts`, `workers.ts`, `kv.ts`, `db.ts`, `env.ts`, `testing.ts`, and their tests
- `web/src/testhook/contract.ts`, `web/src/testhook/install.ts`, and their tests
- `web/scripts/check-boundaries.mjs`, `web/scripts/notices.mjs`, and their tests
- `web/tests/stub/**`
- existing, shared: `.github/workflows/ci.yml` (job `web-checks`), `scripts/verify-local.sh`
  (the web steps that exist now: install, lint, typecheck, test:unit, build; `QUICK_STEPS`),
  `.gitignore`, `docs/trust-critical-files.md`, `docs/README.md`, `docs/roadmap.md` (row 3:
  change `web-app`, in progress), `CLAUDE.md` (the rows of `web/`, the status paragraph, the
  checks)

## What to build

1. **Toolchain** exactly as D1 and D2: the versions of D1's table, pinned without ranges; the
   scripts of D2's table (scripts whose programs later packages write, such as `test:cases`,
   are entered now with their commands). `tsconfig.json`: `strict`, `noEmit`,
   `erasableSyntaxOnly`, `verbatimModuleSyntax`, `allowImportingTsExtensions`,
   `moduleResolution: bundler`, `jsx: react-jsx`, `jsxImportSource: preact`, libs for DOM and
   WebWorker; imports name `.ts` files. `vite.config.ts`: `base: './'`, ES module workers,
   source maps, target the browsers of SITE-1. `index.html`: `<html lang="en">`, the robots
   meta tag of SITE-1, no reference to another origin. `robots.txt`: `User-agent: *` and
   `Disallow: /`.
2. **`Platform`** (D5.1) with the system clock and the simulated clock (D5.2), the busy
   tracker, frames, `net.get` over `fetch` (no header of its own, body read in parts with
   `onProgress`, abortable), workers, `kv` over `localStorage` (safe where it throws), `db`
   over IndexedDB (every promise busy; `clear` in one transaction), `env`, the order counter,
   the net log. `createPlatform()` reads `window.__sunshineHarness` once.
   `platform/testing.ts` exports `createFakePlatform(opts)` for the unit tests of every later
   package, in Node: the simulated clock with a synchronous `advance(ms)`, a scripted `net`
   (answers, delays, failures per address), `kv` and `db` in memory with switchable faults,
   workers that run a given handler in the same thread, a settable `env`.
3. **The hook** (D5.3): `installHook(platform)` returns null without a seed. With one it sets
   `window.__sunshine` with `settle`, `advance`, `fireDue`, `netLog`, `netSettled` complete,
   and the other members answering from sources that the app provides later:

   ```ts
   export interface HookSources { camera: TestHook['camera']; frames: TestHook['frames']; computations: TestHook['computations'];
     positions: TestHook['positions']; setHorizons: TestHook['setHorizons']; setSun: TestHook['setSun']; works: Works }
   export function installHook(platform: Platform): { provide(sources: Partial<HookSources>): void } | null;
   ```

   Until a source is provided: the camera of the Alps overview's centre at zoom 0, empty lists,
   setters that keep their value, works that reject.
4. **The boundary check** (D3): the import rules per layer, the forbidden globals outside
   `platform/`, and in `web/tests/` and `web/src/` no `test.skip`, `test.fixme`, `test.fail`,
   `.only`, `{ skip: … }`, `{ todo: … }`. It reads sources as text and has unit tests with
   fixtures for each rule.
5. **`notices.mjs`**: writes `web/src/generated/notices.json` (not committed) from the
   production dependencies in the lockfile with their licence texts; fails when one has none.
6. **The stub page** (D6.2): one element per web test id of 10.2, from
   `node tools/spec/vocabulary.mjs --json`, built with `vite.stub.config.ts` into
   `web/tests/stub/dist`; real `platform` and `testhook`; no behaviour; a
   `window.__stub` object that the self-test's stage scripts can use to set texts,
   attributes and hook sources, and that exposes the page's `Platform`, so that a stage script
   can start requests, timers and busy work.
7. **CI and local check** (D7): the job `web-checks` with its artifact `web-dist`; the local
   steps. **Documents**: `web/README.md` with DX-1's commands (D7); the trust-critical rows
   for `web/tests/**` and `web/scripts/**` so that `node tools/checks/trust.mjs --check` passes
   (read `tools/checks/README.md` and `docs/trust-critical-files.md` for the form).

## Rules

QA-6 with `openspec/STEPS.md` 4.6 items 1, 2, 14 and 15, and all of section 5; SITE-1 (static
files, own origin, robots); DX-1; GEN-9. No scenario passes yet.

## Checks (beside the common ones)

- Unit tests show, for the simulated clock: timers fire in (due, order) order; a timer due at or
  before S fires by itself; nothing fires in the future without `advance`; `advance` stops at
  each due instant, at `serverDue`, on a started request and after 100 000 instants; `animate`
  ends by S; `settle` reports what is still busy by label.
- `pnpm --dir web build` and the stub build pass; the built `index.html` and scripts name no
  other origin; the hook is absent when the page is opened without a seed (a unit test of
  `installHook`).
- `./scripts/verify-local.sh` passes as a whole, on a fresh clone.

## Out of scope

The harness in Node (package 02), cases (03), any interface of D4 beyond `core/types.ts` (04),
any behaviour of the app.
