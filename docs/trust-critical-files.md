# Trust-critical files

The product owner reviews the spec, the scenarios, the cases and the trust-critical files, and
does not deeply review other code (PROJ-3). Here are the paths of the trust-critical files
(PROJ-12). Every path below exists. Each later generation adds the paths of its platform here (its
step definitions, case runner and report writer), in the same pull request.

For each pull request, CI lists the files under these paths that the pull request adds, changes or
deletes, and the scenarios that it touches. The list is in the job summary of the job `checks`
(`tools/pr-summary.mjs`, spec 9.3). This listing reads the block below. In the block, `*` matches
within one folder and `**` across folders. The listing also shows a change to this file.

```trust-critical
.github/**
scripts/verify-local.sh
tools/**
openspec/STEPS.md
web/test/bdd/**
web/test/cases/**
web/test/world/**
web/test/support/b6-terrain.ts
web/test/acceptance/**
web/src/e2e/test-api.ts
web/scripts/check-build.ts
.claude/settings.json
.claude/hooks/**
package.json
package-lock.json
.nvmrc
web/package.json
web/package-lock.json
web/tsconfig*.json
web/*.config.*
docs/trust-critical-files.md
```

| Path | What it is |
| --- | --- |
| `.github/**` | The CI configuration. `.github/workflows/ci.yml` decides which checks run on every pull request (jobs `specs` and `checks`). With the jobs `cases`, `scenarios`, `timing` and `report`, it decides whether every case and scenario of the website ran as written (TEST-7). The job `web` runs the website's own checks and makes the static files of 9.4. The job `pages` publishes them on GitHub Pages on a push to `main`. A push to another branch runs only `specs`, `checks`, `web` and `cases`. |
| `scripts/verify-local.sh` | The local check script. It runs every check of CI in the order of CI (PROJ-11), with the website's tests and the complete report check. Its option `--no-browser` leaves out the browser scenarios. |
| `tools/**` | Every check script with its self-tests: the generator of the runnable copies (`generate-features.mjs`), the scenario check (`scenario-check.mjs`, TEST-1), the rule check (`rule-check.mjs`, TEST-2, TEST-3), the lock (`lock-check.mjs`, TEST-5), the report check (`report-check.mjs`, TEST-7) with the report format (`report-format.md`), the manual-check list and its check (`write-manual-checks.mjs`, `manual-checks-check.mjs`, TEST-8), the pull-request listing (`pr-summary.mjs`), the readers that they share (`tools/lib/`) and the self-tests (`tools/test/`). |
| `openspec/STEPS.md` | The one step vocabulary of the scenarios (TEST-1). |
| `web/test/bdd/**` | The website's step definitions (`steps/`), their fixtures and helpers (`support/`, with the pinned browser versions in `support/browsers.ts` the static server of the e2e build in `support/serve.mjs` and the dealing of the scenarios to CI's shards in `support/shard.ts`), and the code that writes and merges the scenario report (`support/reporter.ts`, `support/merge-reports.mjs`, TEST-7). They decide what a scenario checks and whether it counts as passed. |
| `web/test/cases/**` | The website's case runner (TEST-4), with its comparison of values and tolerances. |
| `web/test/cases/engine/report.ts` | The code that writes the website's case report (TEST-7). It is inside `web/test/cases/**`. |
| `web/test/cases/engine/**` | The case engine. It reads a case, runs it on the adapters and compares the values within the tolerances of the case (TEST-4). It is inside `web/test/cases/**`. |
| `web/test/world/**` | The simulated world of the e2e build (clock, device, geolocation, servers, tiles, storage). The scenarios observe the app against it, so a fault there changes what a scenario proves. |
| `web/test/support/b6-terrain.ts` | The synthetic terrain of B.6, the source of the ground heights of the synthetic cases (spec/cases/README.md 2.5). A wrong terrain makes cases pass or fail wrongly. |
| `web/test/acceptance/**` | The checks of spec 9.6 beyond the scenarios: REF-60 in the app's own headline (`test:ref60`, CI job `timing`) and the B.9 smoke test (`test:b9`, CI job `cases`). They decide what the generation report states about them. |
| `web/src/e2e/test-api.ts` | The contract of the test seam, with types and constants only. Apart from the DOM, it is the one way by which the step definitions read and drive the app in the e2e build (`docs/web-architecture.md` section 5). A change to it changes what the scenarios can observe. |
| `web/scripts/check-build.ts` | The check of every build (`npm run build`, `npm run build:e2e`): the robots directive and `robots.txt` (WEB-2), the Content-Security-Policy, own resources (WEB-6), no referrer policy (NET-2) and the notices of the bundled packages (`third-party-licenses.txt`). It also makes sure that the production build holds no code of the test seam and that the e2e build holds it. |
| `.claude/settings.json` | The permissions of agents. |
| `.claude/hooks/**` | The session start hook of web sessions. |
| `package.json`, `package-lock.json` | They pin Node, npm and the OpenSpec CLI for CI, the local script and the hook. |
| `.nvmrc` | It pins the Node version that CI installs. |
| `web/package.json`, `web/package-lock.json` | They pin the website's tools and dependencies, with its test runners. |
| `web/tsconfig*.json` | The website's TypeScript configuration, which the type check and the build use. |
| `web/*.config.*` | The website's configurations of the build, the lint and the test runners: `vite.config.ts` (the two builds), `playwright.config.ts` and `playwright.ref60.config.ts`, the `vitest.*.config.ts` files of the unit tests, the cases, the harness, the self-tests of the step definitions and B.9, and the mutation runs (`vitest.mutation.config.ts`, `stryker.config.mjs`), and `eslint.config.js`. |
| `docs/trust-critical-files.md` | This list, which the pull-request listing reads. |
