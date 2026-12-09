# User manual

How to build, install and run each implementation of Sunshine, run its tests, read the test
report and run the manual checks (PROJ-12). Only the website exists so far; the Android and iOS
sections come with their generations.

## Website

The website is in `web/`. It is a set of static files: no server of its own, every computation
runs in the browser (WEB-2).

### What you need

- Node 22 and npm.
- Chromium for the tests: `npx playwright install chromium` in `web/`, which installs the build
  that the pinned Playwright ships (now Chromium 153). The layout tests depend on that build: other
  builds round text widths differently. Cloud sessions of Claude Code come with a newer Chromium in
  `/opt/pw-browsers` under the same revision name. There, install the pinned build into another
  folder and use it:
  `PLAYWRIGHT_BROWSERS_PATH=$HOME/pw-pinned PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD= npx playwright install chromium`,
  then run the tests with the same `PLAYWRIGHT_BROWSERS_PATH`.
- For `scripts/verify-local.sh`: the OpenSpec CLI in the version that `.github/workflows/ci.yml`
  pins (now 2.3.0): `npm install -g @fission-ai/openspec@2.3.0`.

### Build

```sh
cd web
npm ci
npm run build        # type check, then the production build in web/dist/
```

`web/dist/` holds everything the site needs, fonts and icons included (WEB-6). CI uploads the
same folder as the artifact `sunshine-web` of each run.

### Run it locally

```sh
cd web
npm run dev          # development server with reload, http://localhost:5173
npm run preview      # serves the production build of web/dist/, http://localhost:4173
```

Geolocation and the screen wake lock work on `localhost`; on any other address the browser
offers them only over HTTPS.

### Install (publish)

Copy the contents of `web/dist/` to any static web host that serves HTTPS (WEB-2). The build
uses relative paths, so the site also works in a subfolder. Nothing else is needed: the site
already carries `robots.txt` and the `noindex, nofollow` directive, so search engines do not
list it. The version shown in Settings, About is the `version` of `web/package.json`.

### Tests

```sh
cd web
npm run lint         # eslint, zero issues expected
npm run test:unit    # unit and property tests (Vitest)
npm run test:e2e     # the approved cases and every @web scenario (Playwright)
```

`npm run test:e2e` builds the site in test mode (with the case harness page) into
`web/dist-test/` and serves it on port 4173, then runs two Playwright projects:

- `cases`: every case of `spec/cases/` and `spec/extra-cases/` (TEST-4), with the test tiles of
  `spec/testdata/`.
- `scenarios`: every scenario of `openspec/features/` tagged `@web`, bound to the step
  definitions in `web/tests/steps/`. The servers are simulated locally; no test reaches the
  internet (TEST-6).

Useful variations:

```sh
npx playwright test --project=cases --trace off
npx playwright test --project=scenarios --trace off -g "Sun & shade"   # by scenario name
SUNSHINE_WORKERS=2 npx playwright test --trace off                      # fewer parallel workers
```

Some overlay scenarios compute whole days and take minutes each; the full run takes over an
hour on a 4-core machine.

### Everything CI checks, locally

```sh
SUNSHINE_BASE=origin/main ./scripts/verify-local.sh
```

It runs CI's steps in CI's order: OpenSpec validation, the self-tests of the checks, the rule
check, the feature check, the manual checks list, the lock against `SUNSHINE_BASE`, then lint,
unit tests, build, cases and scenarios and the report check. `SUNSHINE_RUNS=5` repeats the cases
and scenarios five times (the five runs of 9.6). `--quick` runs only the rule check.

### Reading the test report

Each run writes `web/test-results/report.json`: one entry per case and per scenario, with
`kind` (`case` or `scenario`), `id` (the case name, or `<feature>: <scenario>`) and `status`
(`passed`, `failed`, `skipped`, ...). CI uploads it as the artifact `sunshine-web-test-report`.

`node scripts/check-report.mjs web web/test-results/report.json` compares it with the specs: it
fails when an automated `@web` scenario or a case is missing from the report, extra, duplicated,
skipped, pending or marked as expected to fail. It lists failed entries without failing on them, as failing tests are reported in the
pull request (PROJ-2): they stay red in the test run itself. The Playwright list output in the terminal or the CI log gives each
failure's step and message.

### Manual checks

`docs/manual-checks.md` lists every manual check (TEST-8), generated from the scenarios named
`Manual check: …`. Each says its platforms, the device and what to do. Run the website's checks
on the reference devices of PERF-1 with the published site; checks of the device budgets of
section 5 are among them.
