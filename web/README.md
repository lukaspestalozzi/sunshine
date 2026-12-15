# Sunshine, the website

The website of Sunshine (`spec/SPEC.md` sections 1 to 5 and 6.3). It is a pnpm project of its
own; the repository root holds the shared tools. The decisions behind it are in
`openspec/changes/web-app/design.md`.

## Prerequisites

- Node 22.20 or newer and pnpm 10.28.0 (`packageManager` in `package.json` says so).
- The root tools, once, from the repository root: `pnpm install --frozen-lockfile`.

## One command each (DX-1)

All commands run from the repository root.

| What                                      | Command                                                                |
| ----------------------------------------- | ---------------------------------------------------------------------- |
| Install the pinned toolchain              | `pnpm --dir web install --frozen-lockfile && pnpm --dir web run setup` |
| Build                                     | `pnpm --dir web build`                                                 |
| Run locally (a local server on port 5173) | `pnpm --dir web dev`                                                   |
| Run the tests                             | `pnpm --dir web test`                                                  |
| Run every CI check locally (GEN-9)        | `BASE_REF=origin/main ./scripts/verify-local.sh`                       |

`setup` installs the browsers of the pinned Playwright with their system packages. It is for CI
and a developer's machine; the generation's container has its browsers already and never runs
it. `BASE_REF` must be the base as the remote has it now.

## The other commands

| Command                             | What                                                            |
| ----------------------------------- | --------------------------------------------------------------- |
| `pnpm --dir web lint`               | Biome (`biome ci .`) and the boundary check.                    |
| `pnpm --dir web typecheck`          | `tsc --noEmit`.                                                 |
| `pnpm --dir web test:unit`          | The unit tests, with Node's own test runner on the `.ts` files. |
| `pnpm --dir web preview`            | Serves the built files of `dist/` on port 4173.                 |
| `pnpm --dir web build:stub`         | Builds the stub page of the self-test into `tests/stub/dist/`.  |
| `./scripts/verify-local.sh --quick` | The quick check: the shared checks, lint and type check.        |

`test:cases`, `test:scenarios`, `test:selftest` and `test:timing` are the parts of `test`; the
packages that add the case runner and the scenario harness describe them here.

## What is where

| Path                           | What                                                                                                          |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `index.html`, `src/main.ts`    | The page and its entry: the one place that creates the platform; it composes the app and mounts it.           |
| `src/core/types.ts`            | The types that every layer shares.                                                                            |
| `src/platform/`                | The seam: the one place that touches the browser. `types.ts` is its interface.                                |
| `src/platform/testing.ts`      | The fake platform for unit tests.                                                                             |
| `src/testhook/`                | The hook `window.__sunshine` that the scenario harness reads: `contract.ts` its types, `install.ts` its code. |
| `src/worker.ts`                | The entry of the calculation workers.                                                                         |
| `src/core/`                    | The calculations, pure: no browser and no clock. A function not yet written throws `not implemented`.         |
| `src/app/`                     | `context.ts` names the app's services; `compose.ts` builds them in order and gives the hook its sources.      |
| `src/data/`                    | Requests, tiles, saved places, settings; `settings-format.ts` and `places-format.ts` are what is stored.      |
| `src/engine/`                  | The workers' protocol, the crosshair's values, the overlay's days, the works of the timing tests.             |
| `src/state/`                   | The app's state: router, camera, selected time, location, search, wake lock.                                  |
| `src/ui/`                      | One component per element, each with its test id (`testids.test.ts`); `look/` has tokens and primitives.      |
| `src/generated/`               | Written by the build (`notices.json`); not committed.                                                         |
| `scripts/check-boundaries.mjs` | The boundary check.                                                                                           |
| `scripts/notices.mjs`          | Writes the licence notices of the production packages.                                                        |
| `tests/stub/`                  | The stub page of the self-test: every test id of the vocabulary on a page with the real platform and hook.    |
| `public/robots.txt`            | Keeps crawlers away (SITE-1).                                                                                 |

## The seam

No file outside `src/platform/` uses a timer, the clock, the network, a worker, storage,
`navigator`, `location`, `history` or `window`. Everything goes through the one `Platform`
object that `createPlatform()` returns: `clock`, `busy`, `frames`, `net`, `workers`, `kv`, `db`,
`env`, `seed`.

The clock is the system clock, unless the page was opened by the scenario harness: the harness
sets `window.__sunshineHarness` before any script runs, and the platform then counts simulated
time. On the simulated clock nothing in the future happens by itself; the harness moves time
with the hook's `advance`, which stops at every instant that has something due, at a request
that starts and at the instant an answer of the simulated server is due. `settle` says whether
the page is idle and names what is still busy.

The hook exists only with that seed. A page opened by a user has no `window.__sunshine`.

`harnessOf(platform)` gives the hook's code the simulated clock's controls; nothing else uses
it. `createPlatform({ spawnWorker })` takes the function that starts the calculation worker,
because the bundler must see `new Worker(new URL(...), { type: 'module' })` in `src/main.ts`.

## The fake platform

`createFakePlatform(options)` from `src/platform/testing.ts` is a whole platform in memory for
unit tests, with a simulated clock that the test moves:

- `advance(ms)` moves the clock and fires what is due, synchronously; `run(ms)` does the same
  and lets promises go on between the instants; `settle()` waits until nothing is busy.
- `net.on(match, answer)` scripts an answer by address (`status`, `bytes`, `text`, `json`,
  `headers`, `afterMs`, `fail`, `hold`); `net.requests` lists what was asked.
- `kv` and `db` keep their values in memory and can be made to fail (`failReads`, `failWrites`,
  `refused`, `failClear`); two fakes can share one `storage` to play a second visit.
- `worker` is a script `(reply) => (message) => void`; messages are copied as a real worker's.
- `env.set(...)` changes the window's size, the language, the theme and the rest; `env.geo` and
  `env.wake` play the position and the wake lock; `env.browserBack()` plays the back button.
- `hook` is the installed hook, the same code as in the browser.

## The boundary check

`node scripts/check-boundaries.mjs` (a part of `lint`) reads every file under `src/` and
`tests/` and fails when

- a file imports from a layer that its own layer may not use (the table is at the top of the
  script),
- a file outside `src/platform/` names a global of the browser or of Node that the seam owns,
- a test is skipped, focused or expected to fail (`.skip`, `.only`, `.fixme`, `.todo`,
  `test.fail`, the options `skip` and `todo`): QA-2.

It names the file, the line and the rule. Its own tests are in
`scripts/check-boundaries.test.mjs`.

## The licence notices

`node scripts/notices.mjs` (the first step of `build`) reads `pnpm-lock.yaml`, takes the
packages that reach the built site and writes `src/generated/notices.json`:

```json
[{ "name": "preact", "version": "11.3.0", "licence": "MIT", "text": "..." }]
```

sorted by name. It fails when a package is not installed or has no licence file, so a notice
cannot be missing from the site.

## Rules for code here

- Only own-origin addresses in the built files: fonts, icons and the decoder are bundled.
- Unit tests lie beside their file as `*.test.ts` (scripts: `*.test.mjs`) and use `node:test`
  with `node:assert/strict`. No test calls a live server.
- A test is never skipped, weakened or deleted (QA-2).
