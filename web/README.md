# Sunshine, the website

The website of Sunshine (`spec/SPEC.md` sections 1 to 5 and 6.3). It is a pnpm project of its
own; the repository root holds the shared tools. The decisions behind it are in
`openspec/changes/web-app/design.md`.

## Prerequisites

- Node 22.23.5, as `.node-version` at the repository root pins it: CI installs that version and
  `./scripts/verify-local.sh` refuses another (GEN-9). The tools run on Node 22.20 or newer
  (`engines` in `package.json`).
- pnpm 10.28.0 (`packageManager` in `package.json` says so).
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

## The published site (DX-6)

CI publishes the website of `main` to GitHub Pages: the job `web-pages` of
`.github/workflows/ci.yml` runs on a push to `main` once `web-checks` and the test report
(`report-web`) have passed, and deploys the artifact `web-dist`, the static files that
`web-checks` built from that commit. Every other push and pull request keeps `web-dist` as an
artifact to try (DX-6). The site is served under `https://<owner>.github.io/<repository>/`;
`base: './'` in `vite.config.ts` makes the files work under any path.

Once, in the repository's settings, the product owner sets **Settings > Pages > Build and
deployment > Source** to **GitHub Actions**. Until then the deployment step fails. The job uses
the environment `github-pages`, which GitHub creates with that setting; its deployment branch
rule must let `main` deploy (the default).

## The manual checks (QA-7)

[`docs/manual-checks.md`](../docs/manual-checks.md) lists every manual check, generated from the
specs; 37 of the 50 name the web. The product owner runs them on the devices of BUDGET-1; CI runs
none of them. This is how to run them for the website.

**The build.** Always the production build, never `pnpm --dir web dev` (a development server:
neither bundled nor minified). Either the published site of `main` (above), or the build of the
commit under review: `pnpm --dir web build && pnpm --dir web preview`, then
`http://localhost:4173/` (the artifact `web-dist` of that commit's CI run is the same files:
unpacked into `web/dist/`, `preview` serves it). The phone opens the published site, or the
laptop's preview through Chrome's port forwarding (`chrome://inspect` > **Port forwarding**,
`4173` to `localhost:4173`), so that the page has a secure origin, which the location and the
wake lock need.

**The devices and the view (BUDGET-1).** The laptop has 4 cores; each check of the laptop runs in
a current Chromium-based browser and in Safari. The phone is a mid-range Android phone with 8
cores, released in the last 3 years, in its Chrome (BUDGET-7). The map view is 400 × 850 pt,
portrait: on the laptop, the page at 400 × 850 CSS px (Chromium: DevTools' device toolbar,
**Responsive**, 400 × 850; Safari: **Develop > Enter Responsive Design Mode**); in a view within
±15 % of 340 000 pt² the budgets of work over the view scale with its area. The places are
Lauterbrunnen, `46.5935, 7.9091`, and Interlaken, `46.6863, 7.8632`: type them into `Search`;
the map then stands at zoom 13 or more (FIND-7), and `-` on the focused map steps one zoom down to
12 or 11. The `Day state` debug line `Area and zoom` shows the zoom. The dates are 2025-12-21 and
2025-06-21 in the zone Europe/Zurich: the site takes the browser's zone, so a laptop elsewhere
sets it in Chromium's DevTools (**More tools > Sensors > Location**, `Timezone ID`
`Europe/Zurich`) or in the system's settings for Safari. The resolution is `Normal` unless a
check names another: `Settings` > `Calculation` > `Shade resolution`.

**The debug timings (CFG-4).** `Settings` > `Debug` has the switches `Timings`, `Tiles`,
`Day state` and `Agreement check`, in every build, the published one included. While one is on,
the map screen shows the debug box with that group's lines, each the latest value since the page
was loaded: in `Timings`, `Horizon` (with the part spent on tiles), `Sun periods`, `Overlay` and
`Whole day` (decision 15 of `docs/implementation-overview.md`).

**The timing records.** The website writes no timing records of its own beyond the debug box
(decision 36 of `docs/implementation-overview.md`). The timing records that the checks read are
the browser's own performance recording:

- Chromium: DevTools > **Performance**, with **Screenshots** on: record, act, stop. The recording
  holds each input event, each task of the page and of its workers with its duration and its
  calls, and each frame with its screenshot. The built files carry source maps (`sourcemap: true`
  in `vite.config.ts`), so the calls are named as in `src/` (`sunPosition`, `sunEvents`,
  `sunPeriods`, ...).
- Safari: Web Inspector > **Timelines**, with `JavaScript & Events`, `Rendering Frames` and
  `Screenshots`.
- The phone: its Chrome, recorded from the laptop's DevTools through `chrome://inspect` (USB
  debugging on).

A time "from a change until it is shown" runs from the input event (a pointer, click or key
event) to the first frame whose screenshot shows the result; the duration of a computation (the
sun's position, events and day length) is its task's or its call's time in the recording; the
frames of BUDGET-3 are the frames track, and a gap of more than 100 ms between two frames fails
it. Each check takes the median of three runs, as it says.

**20 000 saved places**, for the check "saved places match a changed text within 50 ms": open the
site once, open the console of its tab (Chrome asks to type `allow pasting` before the first
paste), run the script below, then load the page again: the site reads its saved places once per
page load. It writes 20 000 places into the site's own database in the format of
`src/data/places-format.ts`: 100 names (`Alpbach`, `Berghorn`, ...) with 200 places each, so that
`alp`, `ber` or `hor` starts a word of some of them; then change, for example, `ber` to `berg`.
`Settings` > `Clear saved places` removes them again.

```js
await new Promise((resolve, reject) => {
  const open = indexedDB.open('sunshine', 1); // the site's database (src/data/places-format.ts)
  open.onupgradeneeded = () => {
    const places = open.result.createObjectStore('places', { keyPath: 'id' });
    places.createIndex('words', 'words', { multiEntry: true });
    places.createIndex('savedAt', 'savedAt');
    open.result.createObjectStore('answers', { keyPath: 'key' }).createIndex('receivedAt', 'receivedAt');
  };
  open.onerror = () => reject(open.error);
  open.onsuccess = () => {
    const tx = open.result.transaction('places', 'readwrite');
    const start = ['Alp', 'Berg', 'Chalm', 'Dorf', 'Egg', 'Fluh', 'Grat', 'Horn', 'Joch', 'Kulm'];
    const end = ['bach', 'boden', 'matt', 'see', 'stock', 'wald', 'weid', 'egg', 'alp', 'horn'];
    for (let i = 0; i < 20000; i++) {
      const word = start[i % 10] + end[Math.floor(i / 10) % 10]; // 100 names, 200 places each
      tx.objectStore('places').put({
        id: `N${9100000000 + i}`,
        title: `${word} ${i + 1}`,
        line: '',
        position: { lat: 46.5 + (i % 100) / 500, lon: 7.8 + Math.floor(i / 100) / 1000 },
        extent: null,
        savedAt: Date.now() - (20000 - i) * 1000,
        words: [word.toLowerCase(), String(i + 1)],
      });
    }
    tx.oncomplete = () => {
      open.result.close();
      resolve();
    };
    tx.onerror = () => reject(tx.error);
  };
});
```

## The other commands

| Command                             | What                                                            |
| ----------------------------------- | --------------------------------------------------------------- |
| `pnpm --dir web lint`               | Biome (`biome ci .`) and the boundary check.                    |
| `pnpm --dir web typecheck`          | `tsc --noEmit`.                                                 |
| `pnpm --dir web test:unit`          | The unit tests, with Node's own test runner on the `.ts` files. |
| `pnpm --dir web preview`            | Serves the built files of `dist/` on port 4173.                 |
| `pnpm --dir web build:stub`         | Builds the stub page of the self-test into `tests/stub/dist/`.  |
| `./scripts/verify-local.sh --quick` | The quick check: the shared checks, lint and type check.        |

`test:cases`, `test:scenarios`, `test:selftest` and `test:timing` are the parts of `test`:

| Command                                   | What                                                                                          |
| ----------------------------------------- | --------------------------------------------------------------------------------------------- |
| `pnpm --dir web test:cases`               | Every case of `spec/cases/` and `spec/extra-cases/` for the web; writes `reports/cases.json`. |
| `pnpm --dir web test:cases --case ref-60` | One case, by its folder name (DX-2).                                                          |
| `pnpm --dir web test:cases --failed`      | The cases that failed in the last `reports/cases.json` (DX-2).                                |
| `pnpm --dir web test:cases --weights`     | Also writes the measured durations to `tests/cases/weights.json`.                             |

The case runner, its kinds and what fails a case are in `tests/cases/README.md`.

| Command                                                 | What                                                                                              |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `pnpm --dir web test:scenarios`                         | Every scenario of the specs but the case and the timing scenarios; writes `reports/shard-1.json`. |
| `pnpm --dir web test:scenarios --shard 2/6`             | Shard 2 of 6 (DX-4); writes `reports/shard-2.json`.                                               |
| `pnpm --dir web test:scenarios --name "<scenario>"`     | The scenarios of exactly this name (DX-2).                                                        |
| `pnpm --dir web test:scenarios --rule VIEW-11`          | The scenarios of a rule.                                                                          |
| `pnpm --dir web test:scenarios --capability map-screen` | The scenarios of a capability.                                                                    |
| `pnpm --dir web test:scenarios --failed`                | The scenarios that the parts in `reports/` hold as not passed.                                    |
| `pnpm --dir web test:scenarios --case ...`              | The case runner, with the arguments after `--case`.                                               |
| `pnpm --dir web test:selftest`                          | The self-test of the harness against the stub page; `--feature base` runs one feature file.       |
| `pnpm --dir web test:selftest --complete`               | Also fails unless every web step of the vocabulary has a definition and ran in the self-test.     |
| `pnpm --dir web test:timing`                            | The timing scenarios, one after another; writes `reports/timing.json`.                            |
| `node web/scripts/shards.mjs --shards 6`                | Prints how many scenarios and how much weight each shard holds.                                   |
| `node web/scripts/verify-report.mjs`                    | The report check on `reports/web-test-report.json`, as the local check ends (see below).          |

**The same on CI (DX-2).** The job `web-targeted` of `.github/workflows/ci.yml` runs one of
these on GitHub, by hand, on any branch: **Actions > CI > Run workflow**, or

```sh
gh workflow run ci.yml --ref <branch> -f select=rule -f value=VIEW-11
```

| `select`           | `value`                                       | Runs                                          |
| ------------------ | --------------------------------------------- | --------------------------------------------- |
| `rule`             | a rule id, `VIEW-11`                          | `test:scenarios --rule <value>`               |
| `name`             | a scenario's exact name                       | `test:scenarios --name <value>`               |
| `capability`       | a capability, `map-screen`                    | `test:scenarios --capability <value>`         |
| `case`             | a case's id, its folder name, `ref-60`        | `test:cases --case <value>`                   |
| `failed-scenarios` | the id of an earlier run of the workflow `CI` | `test:scenarios --failed` on that run's parts |
| `failed-cases`     | the id of an earlier run of the workflow `CI` | `test:cases --failed` on that run's parts     |

A run's id is the number in its address (`.../actions/runs/<id>`). For the two `failed-` choices
the job first downloads the report parts (`web-report-part-*`) of that run into `reports/`; with
no scenario that failed there, `test:scenarios --failed` stops with exit 2 and says so. A
targeted run runs only this job, with the same pinned tools and browsers as the other jobs, and
uploads its report part (`web-report-part-targeted`, not complete and not checked) and the
screenshots and traces of its failed scenarios (`web-test-results-targeted`).

`--workers <n>` sets Playwright's workers; what follows `--` goes to Playwright Test, for example
`-- --headed`. A run builds the website (or the stub page) first when the build is missing or
older than its sources. A failed scenario leaves its screenshot and its trace under
`test-results/` (DX-5): `pnpm --dir web exec playwright show-trace <trace.zip>`.

## What is where

| Path                           | What                                                                                                          |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `index.html`, `src/main.ts`    | The page and its entry: the one place that creates the platform; it composes the app and mounts it.           |
| `src/core/types.ts`            | The types that every layer shares.                                                                            |
| `src/platform/`                | The seam: the one place that touches the browser. `types.ts` is its interface.                                |
| `src/platform/testing.ts`      | The fake platform for unit tests.                                                                             |
| `src/testhook/`                | The hook `window.__sunshine` that the scenario harness reads: `contract.ts` its types, `install.ts` its code. |
| `src/worker.ts`                | The entry of the calculation workers.                                                                         |
| `src/core/`                    | The calculations, pure: no browser and no clock.                                                              |
| `src/app/`                     | `context.ts` names the app's services; `compose.ts` builds them in order and gives the hook its sources.      |
| `src/data/`                    | Requests, tiles, saved places, settings; `settings-format.ts` and `places-format.ts` are what is stored.      |
| `src/engine/`                  | The workers' protocol, the crosshair's values, the overlay's days, the works of the timing tests.             |
| `src/state/`                   | The app's state: router, camera, selected time, location, search, wake lock.                                  |
| `src/ui/`                      | One component per element, each with its test id (`testids.test.ts`); `look/` has tokens and primitives.      |
| `src/generated/`               | Written by the build (`notices.json`); not committed.                                                         |
| `scripts/check-boundaries.mjs` | The boundary check.                                                                                           |
| `scripts/notices.mjs`          | Writes the licence notices of the production packages.                                                        |
| `tests/stub/`                  | The stub page of the self-test: every test id of the vocabulary on a page with the real platform and hook.    |
| `tests/harness/`               | The scenario harness: the runner, the world, the report writer (below).                                       |
| `tests/steps/`                 | The step definitions, one file per group of steps; the runner loads every file of the folder.                 |
| `tests/cases/`                 | The case runner (QA-4) and one file per case kind (`kinds/`); `tests/cases/README.md`.                        |
| `tests/proof/`                 | The harness proof: a wrong calculation, sun or decoder fails its case (GEN-13 point 2).                       |
| `tests/selftest/`              | The self-test's features, by hand; `stage/`: the scripts that stage the stub; `cases/`: its own cases.        |
| `tests/weights.json`           | The measured durations of the scenarios, by which the shards are dealt.                                       |
| `scripts/scenarios.mjs`        | Starts the scenarios and the self-test; `timing.mjs` the timing scenarios; `shards.mjs` deals the shards.     |
| `scripts/verify-report.mjs`    | The report check of the local check, with the one case of browsers that only CI installs.                     |
| `reports/`, `test-results/`    | Written by a run: the report parts, and what failed scenarios leave. Not committed.                           |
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

## The scenario harness

`scripts/scenarios.mjs` writes the runnable copies of the specs' scenarios to `tests/.features/`
(`tools/spec/generate.mjs`), lists the step files in `tests/.cache/steps.ts`, and starts
Playwright Test with `tests/harness/playwright.config.ts`. One spec file, `runner.spec.ts`,
declares a test per scenario. Each step's text is matched with the matcher of the lint
(`tools/spec/lib/steps-doc.mjs`), so the step that runs is the step of `openspec/STEPS.md`; its
definition is the one registered for its number with `defineStep` (`registry.ts`). A step without
a definition fails with `step <n> has no web definition`. There are no retries, and no skipped or
pending test.

Around each step the runner does what section 5 of `openspec/STEPS.md` says: the definition's
action, the wait until the app is idle, and for a step with σ, while the app runs, an advance of
S by 1 s. A definition never waits and never sleeps. A definition of a step whose row gives σ
only in some cases (79, 86, 87) calls `world.requestSettle()` in those cases.

**Real-time limits (5.5).** A step has 60 s of real time; in the capabilities
`sun-and-shade-overlay` and `performance` it has 300 s. A step that reaches its limit fails and
names what the app was still doing. A call that drives the browser has 15 s.

**The world** (`world.ts`) is new for every scenario: a new browser context, the built files
served at `https://sunshine.test` by routes, the three servers behind routes (`servers.ts`), the
clock S (`idle.ts`), and one part per kind of thing that steps set or read. A part lives in its
own file and belongs to the package that its file names; it takes part in the world's life
through the hooks of `WorldPart`, so that a step package changes its own files only. A request
to a host other than the three servers and the origin, an uncaught error in the page or in a
worker, a crash, and an action without a target fail the step during which they are found (4.7).

**Adding steps.** Put a file into `tests/steps/` that calls `defineStep(<number>, ...)` for each
of its steps and reads the step's parameters with the readers of `params.ts`. Write the steps'
self-test into `tests/selftest/<group>.feature`.

**The self-test** runs hand-written scenarios, in the generator's format, against the stub page
and outside the report. Its tags:

| Tag                | Meaning                                                                                                         |
| ------------------ | --------------------------------------------------------------------------------------------------------------- |
| `@fails-at-<n>`    | The n-th step must fail and the steps before it pass; the scenario then counts as passed.                       |
| `@stage-<name>`    | Runs `tests/selftest/stage/<name>.js` in the page after each launch, to put the stub into a state.              |
| `@step-limit-<n>s` | The real-time limit of a step is n seconds, for a scenario about the limit itself.                              |
| `@report-probe`    | The scenario runs apart and fails as written; the self-test checks that its report part names the failing step. |

A stage script reaches the stub through `window.__stub` and the world through
`await window.__stage(command)`: `{ op: 'rule', search, outcome | status | body | delayMs }`,
`{ op: 'release', search }` and `{ op: 'online', online }` (`selftest.ts`). After a run,
`tests/.cache/selftest/expected-failures.txt` holds the message of every failure that a
`@fails-at-<n>` expected: read it to see that each step failed for its scenario's reason.

**The report.** `reporter.ts` writes the part of a run in the format of `docs/test-report.md`:
`reports/shard-<n>.json`, `reports/timing.json`, and `reports/targeted.json` for a run of
`--name`, `--rule`, `--capability` or `--failed`, which is not complete and is not checked. Only
a scenario that ran once and passed is written as `passed`.

**Shards.** `tests/weights.json` holds durations in ms as
`{ "<capability>": { "<scenario name>": 4200 } }`; a scenario without one counts as the median.
The scenarios that need Firefox or WebKit are in shard 1. The weights are the medians of measured
full runs (`pnpm --dir web test:scenarios` on 4 cores); `node web/scripts/shards.mjs --shards 6`
prints the six shards' sums.

**Browsers that only CI installs.** Where Firefox or WebKit is not installed, the two scenarios
that name them fail with `browser not installed`; they are never skipped. Outside CI,
`scripts/verify-report.mjs` lets a complete report pass whose only failures are exactly these,
and prints a `[NOTE]` that names them. In CI nothing is tolerated. `pnpm --dir web test:scenarios`
itself exits 1 on them, so `pnpm --dir web test` stops there and leaves out `test:timing` on such a
machine (run it alone); in `./scripts/verify-local.sh` the scenario step passes with a `[NOTE]`
when these are its only failures, and the report check of its last web step decides.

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
