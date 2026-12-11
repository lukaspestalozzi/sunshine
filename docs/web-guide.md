# Website guide

How to build, open and test the website, how CI runs the tests, and how to read the test report
(PROJ-12). [`implementation-overview.md`](implementation-overview.md) describes the parts of the
website and how data flows through them. [`manual-checks.md`](manual-checks.md) holds the manual
checks.

All commands of this guide ran on a fresh clone of the branch `web-generation-2` (commit 10f9f96)
on 2026-12-10, on Linux with Node 22.23.5. Some ran on another port than the one shown. Where a
command did not run, the text says so.

## What you need

- git, Node 22.23.5 (`.nvmrc`) and npm 11.21.3. If your npm has another version, run every npm
  command as `npx -y npm@11.21.3 …`. npm 10.9.9 crashes on later installs.
- For the browser tests: the browser builds that Playwright 1.65.1 pins (see
  [Browsers](#browsers)).
- To use the website: internet access to `tile.opentopomap.org`, `tiles.mapterhorn.com` and
  `photon.komoot.io`. The tests need no network once everything is installed.

## Install

```sh
npx -y npm@11.21.3 ci --no-audit --no-fund                # repository root: the OpenSpec CLI for the checks
cd web && npx -y npm@11.21.3 ci --no-audit --no-fund      # web/: the website's tools and libraries
```

## Build

In `web/`:

```sh
npm run build
```

Vite writes the production build to `web/dist/`. Then `web/scripts/check-build.ts` reads every
built file. The build fails when one of these checks fails:

- Every page has the robots directive, and `robots.txt` disallows all crawlers (WEB-2).
- Every page has the Content-Security-Policy.
- No page loads a script, style, font or icon from another origin (WEB-6).
- No page sets a referrer policy (NET-2).
- The production build holds no code of the test seam.
- The build holds `third-party-licenses.txt`, the licence notices of every bundled package and of
  libwebp.

`web/dist/` is the whole website, about 560 kB. It holds `index.html`, `robots.txt`,
`third-party-licenses.txt` and `assets/`
with the script, the engine worker, the WebP decoder (`.wasm`), the style sheet and the fonts. The
build takes less than a second.

The CI job `web` uploads the same folder as the artifact `sunshine-web-static` and keeps it for 30
days. Download it from the page of the run on GitHub (Summary, Artifacts), or with `gh` in a
clone of the repository:

```sh
gh run download <run id> -n sunshine-web-static -D sunshine-web-static
```

The artifact of run 48667722882 had the same files, with the same hashed names, as a local build
of the same commit.

`npm run build:e2e` writes the e2e build to `web/dist-e2e/`. It is the same app, but the simulated
world of the tests replaces the browser's clock, network, storage and location. Only the tests use
it, so never publish it. Its check fails when the test seam is missing.

The version line of the About section shows `Sunshine <version>+<commit>`, for example
`Sunshine 0.2.0+83d240b`. The version comes from `web/package.json`, and the commit is the commit of
the checkout that was built. So two builds of different commits show different lines. A build
outside a git checkout shows the version alone.

## The published website

On every push to `main`, CI publishes the same `web/dist/` on GitHub Pages, at
`https://lukaspestalozzi.github.io/sunshine/`. The job `pages` deploys it only when every check of
that run passed (`specs`, `checks`, `web` and `report`); otherwise the published website stays as
it was. It needs the repository setting Settings, Pages, Source "GitHub Actions" (change
`publish-web-pages`). GitHub Pages serves the website from a sub-folder, so the `robots.txt` there
has no effect (see below); every page still carries `noindex, nofollow`. GitHub Pages cannot send
the `frame-ancestors` header.

## Open the website

Serve `web/dist/`, or the folder of the downloaded artifact, with any static web server. Then open
its address in a browser. These three servers work:

| Command | Address |
| --- | --- |
| `python3 -m http.server 8080 --bind 127.0.0.1 --directory web/dist` | `http://127.0.0.1:8080/` |
| `npx serve@14.2.5 -l 8080 web/dist` | `http://localhost:8080/` |
| `npx vite preview` in `web/` (after `npm run build`) | `http://localhost:4173/` |

With each of them, the website opened in Chromium 159 without an error. It showed the map screen
with its map and computed the sun periods at its start view. To run the app from the source
instead, run `npx vite` in `web/` and open `http://localhost:5173/`. The dev server injects the
style sheets as inline styles, so only its page allows them; the builds keep the strict policy
(`docs/web-architecture.md` D78).

- Publish the website at the root of a host, for example on its own subdomain such as
  `https://sunshine.example.org/`. WEB-2 requires the site's root to serve `robots.txt`, and
  crawlers read `robots.txt` only at the root of a host. The website also runs from a sub-folder,
  such as `https://example.org/sunshine/` (a test served the artifact at `/sunshine-web-static/`).
  But then the `robots.txt` in that folder has no effect. Copy it to the root of the host, so that
  `https://example.org/robots.txt` is `User-agent: *` followed by `Disallow: /`. This keeps
  crawlers off the whole host. Publishing on a real host was not tested.
- A `file://` address does not work. The browser blocks the scripts of a page that it opens from a
  file (tested).
- Browsers give geolocation and the screen wake lock only to secure pages. These are `https://`
  addresses, `http://localhost` and `http://127.0.0.1`. From any other `http://` address, for
  example the address of a laptop opened on a phone, the location button and `Keep screen on`
  cannot work. This is a rule of the browsers. It was not tested here.
- To publish the website (WEB-2), copy the files of `web/dist/` to a static web host. The host must
  serve them over HTTPS and send `http://` requests to `https://`. The website needs no server
  code, no service worker and no special headers. The servers in the table send the content types
  `text/javascript` and `application/wasm`. The Content-Security-Policy is a `<meta>` element in
  `index.html`. It allows connections only to the site itself and to the three servers. If the
  host also sends a Content-Security-Policy header, the browser applies both, so the header must
  allow at least the same. A `<meta>` element cannot set `frame-ancestors`. If the host lets you
  set headers, send `Content-Security-Policy: frame-ancestors 'none'`, so that no other site can
  show the website in a frame. This header restricts nothing else. Publishing on a real host was not
  tested.
- To open the website on the Android phone for the manual checks, publish it. Another way: connect
  the phone by USB, open `chrome://inspect` in Chrome on the laptop and use Port forwarding. Chrome
  on the phone then opens the local server of the laptop as `http://localhost:<port>`, which counts
  as a secure page. This was not tested.

## Known limitations

- Safari on iPhone and iPad in Lockdown Mode turns off WebAssembly. The website decodes the
  elevation tiles with WebAssembly, so there every elevation result is unknown: `Altitude unknown`,
  `Sunshine unknown` and an unknown overlay. The website does not say why. To use it on such a
  device, exclude the website's host from Lockdown Mode in Safari's settings for the site. This was
  not tested here.

## Run the tests locally

### Browsers

The browser tests run in the builds that Playwright 1.65.1 pins: Chromium headless shell
159.0.8154.6 (revision 1255), Firefox 159.0 (revision 1572) and WebKit 27.2 (revision 2388). The
step definitions check the version of each browser that they launch, and they fail with any other
build. Install the browsers once, in `web/`:

```sh
export PLAYWRIGHT_BROWSERS_PATH=$HOME/.cache/ms-playwright
npx playwright install chromium firefox webkit     # on Linux as root: add --with-deps
```

Set the same `PLAYWRIGHT_BROWSERS_PATH` for every test run that starts a browser. In the container
of the generation, the variable points to `/opt/pw-browsers` by default, and that folder holds
other builds. There, set it to `/root/.cache/ms-playwright`.

These scripts start a browser: `test:bdd-support` (some of its self-tests run in Chromium),
`test:scenarios`, `test:timing` and `test:ref60`.

### The local check script

`scripts/verify-local.sh` runs every check of CI, in the order of CI (PROJ-11). Run it from the
repository root:

```sh
git fetch origin                          # the lock and the listing compare with origin/main
export PLAYWRIGHT_BROWSERS_PATH=$HOME/.cache/ms-playwright
./scripts/verify-local.sh                 # every check: 21 steps
./scripts/verify-local.sh --no-browser    # without the browser scenarios: 17 steps
./scripts/verify-local.sh --quick         # the OpenSpec validation only
./scripts/verify-local.sh --help          # what each step does
```

The steps run in this order:

1. The OpenSpec validation.
2. The checks of `tools/`: their self-tests, the lock, the rule check, the runnable copies with the
   scenario check, the check of the manual-check list, and the listing of trust-critical files.
3. The website's format check, lint, type check, unit tests, harness self-tests and self-tests of
   the step definitions.
4. The production build.
5. The cases, the B.9 smoke test and the report check of the cases.
6. The browser steps: the e2e build with the functional scenarios, the timing scenarios, the REF-60
   check of the headline, and the complete report check.

Every step runs, also after a step that failed. At the end, the script prints
`[PASS] All <n> steps passed` (exit 0) or `[FAIL] <k> of <n> steps failed` (exit 1).

- The script puts `node_modules/.bin` first on its `PATH`. It refuses to run when the OpenSpec CLI
  that it finds on this `PATH` is not the version that `package.json` pins (2.3.0). Run the root install
  first.
- `--no-browser` leaves out the 4 browser steps. It still needs the pinned Chromium for
  `test:bdd-support`. On fresh clones on the 4-core machine of the generation, its 17 steps passed
  in 4 to 5.5 minutes (two runs).
- The browser steps run the functional scenarios as one run with 2 workers, which is the
  parallelism of CI for each shard. `SUNSHINE_E2E_WORKERS` changes the number of workers. The
  browser steps did not run here as a whole. In CI, each of the 4 shards took 14 to 26 minutes (run
  48646472818). So expect more than one hour on one machine.
- The B.9 step writes `docs/generation/web-b9-smoke.md` again. If its results changed, git shows
  the file as modified.

### The npm scripts

Run them in `web/`. The browser tests need the e2e build first: `npm run build:e2e`.

| Script | What it runs | Writes |
| --- | --- | --- |
| `format:check` | The Prettier check of every file (`format` rewrites the files) | nothing |
| `lint` | ESLint, with the rules that keep each layer to its own imports | nothing |
| `typecheck` | `tsc --noEmit` | nothing |
| `test:unit` | The unit and property tests of `test/unit/`, in Node | nothing |
| `test:harness` | The self-tests of the case runner, `test/cases/**/*.test.ts` | nothing |
| `test:bdd-support` | The self-tests of the helpers of the step definitions, and the check that the definitions cover section 6 of `openspec/STEPS.md`. Some run in Chromium. | nothing |
| `build` | The production build and its check | `dist/` |
| `build:e2e` | The e2e build and its check | `dist-e2e/` |
| `test:cases` | Every case for the web in `spec/cases/` and `spec/extra-cases/`, one at a time (TEST-4) | `test-results/cases-report.json` |
| `test:b9` | The B.9 smoke test of the horizons. It fails only when it cannot compute, never on a value that misses. | `../docs/generation/web-b9-smoke.md` |
| `bdd:gen` | The runnable copies of the scenarios, and the Playwright test files made from them | `../build/features/`, `.features-gen/` |
| `test:scenarios` | `bdd:gen`, then every `@web` scenario that is not `@timing` (Playwright project `functional`) | `test-results/scenarios/functional-<shard>.json`, `test-results/scenarios-report.json` |
| `test:timing` | `bdd:gen`, then the `@timing` scenarios, one at a time (project `timing`, PERF-1) | `test-results/scenarios/timing-all.json`, `test-results/scenarios-report.json` |
| `test:ref60` | The check that the headline of the app shows REF-60 at Interlaken on 2025-12-21 (spec 9.6). It is no scenario, so it is not in the report. | `test-results/ref60-headline.png`, `test-results/ref60-headline.txt` |
| `test:mutation` | Stryker on `src/core/` with the unit tests (`MUTATE_DIR=<folder>` for one folder). It rewrites the sources in place, so run it only in a throw-away clone; `scripts/mutation-by-folder.sh` runs the calculation folders one after the other. Neither CI nor the local check script runs it. | `reports/mutation/` |
| `test:scenarios:list` | The list of the scenarios from Playwright, for `node tools/scenario-check.mjs --platform web --list build/playwright-list.json build/features` (run from the root). Neither CI nor the local check script runs it. | `../build/playwright-list.json` |

The checks of `tools/` need only Node, and they run from the repository root. Examples are
`node --test "tools/test/*.test.mjs"` and `node tools/rule-check.mjs`. The local check script runs
all of them.

### Run some of the scenarios

The arguments after `--` go to Playwright. Each scenario has the tags of its platforms and of the
id of its requirement, and `@case` or `@timing` where they apply:

```sh
npm run test:scenarios -- --grep "@ABOUT-2\b"              # the 4 web scenarios of ABOUT-2: 4 passed in 25 s
npm run test:timing -- --grep "@PERF-3\b"                  # the 2 timing scenarios of PERF-3
npm run test:scenarios -- --grep "The version and credit lines open nothing"
```

- The `\b` prevents `@ABOUT-2` from also matching `@ABOUT-20`.
- To examine one failing scenario, add `--trace on`. Playwright writes
  `test-results/playwright/<test>/trace.zip`, and `npx playwright show-trace <file>` opens it. The
  trace file was written here, but the viewer was not opened.
- A `--reporter` option replaces the report writer. To keep the report, add
  `--reporter=list,./test/bdd/support/reporter.ts`.
- A run of some scenarios writes a report of those scenarios only. So the report check then says
  that the report is incomplete (exit 1), as expected.
- Each run merges the report parts of its own run id into `test-results/scenarios-report.json`.
  Without `SUNSHINE_RUN_ID`, each run gets a new id, and the report holds that run only. To merge a
  scenario run and a timing run, give both the same `SUNSHINE_RUN_ID`. This was tested: one report
  held the 4 + 2 entries.

### Ports and environment variables

| Variable | Default | What it sets |
| --- | --- | --- |
| `SUNSHINE_E2E_PORT` | `47000` | The port of the static server of `test:scenarios`, `test:timing` and `test:ref60`, on 127.0.0.1. A port in use fails the run, so two runs at the same time need two ports. |
| `SUNSHINE_E2E_ROOT` | `dist-e2e` | The folder that this server serves. |
| `SUNSHINE_FEATURES_DIR` | `../build/features` | The runnable copies that Playwright reads. |
| `SUNSHINE_RUN_ID` | a new id per run | The run that the report parts belong to. The local check script sets one for each of its runs, and CI sets one for each CI run. |
| `SUNSHINE_E2E_WORKERS` | `2` | The workers of the functional scenarios in `verify-local.sh`. |
| `SUNSHINE_PREVIEW_PORT` | `4173` | The port of `npx vite preview`. |
| `SUNSHINE_DEV_PORT` | `5173` | The port of `npx vite`. |
| `PLAYWRIGHT_BROWSERS_PATH` | the default of Playwright | Where the pinned browsers are. |

## How CI runs the tests

CI (`.github/workflows/ci.yml`) runs on every pull request, whatever its base, and on pushes to
`main` and to `web-generation-*`. A pull request and `main` run every job. A push to another branch
runs only the fast jobs `specs`, `checks`, `web` and `cases`; the browser jobs `scenarios`, `timing`
and `report` run on the branch's pull request (change `speed-up-ci-scenarios`). A new push to a
branch cancels the running CI of that branch, except on `main`. In most jobs every step runs, also after a step that failed, so one run shows
every failure.

| Job | Runs | Artifacts |
| --- | --- | --- |
| `specs` | `openspec validate --all --strict` | none |
| `checks` | The self-tests of `tools/`, the lock against the base branch (TEST-5), the rule check (TEST-2), the runnable copies with the scenario check (TEST-1), the check of the manual-check list (TEST-8). Then, in the job summary, the trust-critical files and the scenarios that the change touches. | none |
| `web` | Format check, lint, type check, unit tests, harness self-tests, the self-tests of the step definitions (in Chromium), the production build with its check | `sunshine-web-static` (`web/dist/`, 30 days) |
| `cases` | `test:cases`, `test:b9`, the report check of the cases (`--kind case`) | `cases-report` |
| `scenarios` (4 shards) | The e2e build, the pinned browsers, `test:scenarios -- --shard=<i>/4`; `test/bdd/support/shard.ts` deals the scenarios out to the shards in turn | `scenarios-part-shard-<i>` |
| `timing` | The e2e build, the pinned browsers, `test:timing` (serial), then `test:ref60`, also when the timing scenarios failed | `scenarios-part-timing`, `ref60-headline` |
| `report` | After `cases`, `scenarios` and `timing`, also when they failed: it downloads the reports, merges the scenario parts of this run and runs the complete report check | `scenarios-report` |

- The artifact `ref60-headline` holds two files. `ref60-headline.txt` is one line with PASS or FAIL
  and what the headline showed, such as `PASS REF-60: the app's headline at 46.6863° N, 7.8632° E
  on 2025-12-21 (Europe/Zurich, pinned T-INT) is "Sunshine 10:09–14:51, 15:11–15:52"; …`.
  `ref60-headline.png` is a screenshot of the map screen.
- The job `cases` runs `test:b9`, which writes `docs/generation/web-b9-smoke.md` again in the
  checkout of the job. CI keeps no copy of that file. The log of the job says only that the file
  was written and for how many azimuths. The results in the repository come from the last local
  run that was committed. For current results, run `npm run test:b9` in `web/`.
- To download any artifact, use the page of the run, or
  `gh run download <run id> -n <artifact name> -D <folder>`.
- The last step of the job `report` gives the verdict: exit 0 (every case and scenario passed), 1
  (incomplete), 3 (complete, some failed) or 2 (could not run). The next section explains them.

## Read the test report

### The files

| File | Written by |
| --- | --- |
| `web/test-results/cases-report.json` | `npm run test:cases` |
| `web/test-results/scenarios/<projects>-<shard>.json` | Each run of `test:scenarios` or `test:timing`: one part with its run id, such as `functional-all.json`, `functional-shard-1-of-4.json` or `timing-all.json` |
| `web/test-results/scenarios-report.json` | The end of each Playwright run, from the parts of its run id. Or `node web/test/bdd/support/merge-reports.mjs --run-id <id>`, from the root. |

In CI, download `cases-report` and `scenarios-report`. Each file is JSON in the format of
[`tools/report-format.md`](../tools/report-format.md):

```json
{ "platform": "web", "suite": "scenarios", "entries": [ { "kind": "scenario", "id": "…", "status": "passed", "details": { … } } ] }
```

- `id` is the folder name of a case, such as `ref-60`. For a scenario it is
  `<capability>/<scenario name>`, where the capability is the folder of the scenario under
  `openspec/specs/`.
- `status` is `passed`, `failed`, `skipped`, `pending` or `expected-failure`. Only `passed` is a
  pass. A scenario that passed only on a retry is `failed`, and CI runs no retries. A scenario that
  never ran is `skipped`.

### The report check

From the repository root:

```sh
node tools/report-check.mjs web web/test-results/cases-report.json web/test-results/scenarios-report.json
```

The check compares the reports with every web scenario of `openspec/specs/` (without the manual
checks) and every web case of `spec/cases/` and `spec/extra-cases/` (TEST-7). Its exit status:

| Exit | Meaning |
| --- | --- |
| 0 | Complete: every case and every scenario has one entry, and all passed. |
| 1 | Incomplete: an entry is missing, extra, there twice, `skipped`, `pending` or `expected-failure`, or a file is not a report. Some test did not run as written. |
| 3 | Complete, but some entries failed: every test ran as written, and some are red. |
| 2 | The check could not run, because it cannot read a file or the command line is wrong. |

The first line of its output gives the number of expected entries and the number of entries
found. Then comes one line for each problem, such as `missing: scenario about/…`, `extra: …`,
`there twice: …`, `skipped: …` or `failed: case ref-60`. The last line gives the verdict. With
`--kind case` or `--kind scenario`, the check covers one kind only, as the job `cases` does for the
cases. The complete check is the one without `--kind`.

### The details of a failure

Each failed entry has its reasons in `details`:

- A case has `source` (the folder of the case) and `errors`: what failed apart from the values, such
  as a case that cannot be read, a failed computation, a tile outside the tiles of the case or an
  attempt to reach the network. It also has `fields`: each value that failed, with the expected
  value, the computed value, the tolerance used and why it failed. A computed time shows the time
  in the zone of the case and the instant in epoch milliseconds.
- A scenario has `project` (`functional` or `timing`), `file` (the generated test file under
  `web/.features-gen/`) and `reason` (`failed`, `timedOut`, `interrupted`, or "passed only at
  attempt n"). It also has `errors`, the first 2000 characters of each error message. The output
  of Playwright, in the log of the job or in your terminal, shows the same errors and where in the
  generated test they happened.
- The scenario itself is in `openspec/specs/<capability>/spec.md`. Its runnable copy is
  `build/features/<capability>.feature`.

To list what did not pass, and to read one entry:

```sh
jq -r '.entries[] | select(.status != "passed") | "\(.status) \(.kind) \(.id)"' web/test-results/scenarios-report.json
jq '.entries[] | select(.id == "ref-60") | .details' web/test-results/cases-report.json
```

Some scenarios disagree with the spec. The app follows the spec, so these scenarios stay red
(PROJ-2). [`generation/web-findings.md`](generation/web-findings.md) and the generation report list
them, with the rule and the computed and expected values.
