# Trust-critical files

The product owner reviews the spec, the scenarios, the cases and the trust-critical files, and
does not deeply review other code (PROJ-3). These are the paths of the trust-critical files
(PROJ-12). A path that does not exist yet is planned; each later generation adds the paths of its
platform (its step definitions, case runner and report writer) here, in the same pull request.

CI lists, for each pull request, the files under these paths that the pull request adds, changes
or deletes, and the scenarios it touches, in the job summary of the job `checks`
(`tools/pr-summary.mjs`, spec 9.3). That listing reads the block below; `*` matches within one
folder, `**` across folders. A change to this file is listed too.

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
| `.github/**` | The CI configuration: `.github/workflows/ci.yml` decides which checks run on every pull request, and with the jobs `cases`, `scenarios`, `timing` and `report` whether every case and scenario of the website ran as written (TEST-7); the job `web` makes the static files of 9.4. |
| `scripts/verify-local.sh` | The local check script: runs every check of CI, in CI's order (PROJ-11), the website's tests and the complete report check included; its `--no-browser` option leaves out the browser scenarios. |
| `tools/**` | Every check script with its self-tests: the generator of the runnable copies (`generate-features.mjs`), the scenario check (`scenario-check.mjs`, TEST-1), the rule check (`rule-check.mjs`, TEST-2, TEST-3), the lock (`lock-check.mjs`, TEST-5), the report check (`report-check.mjs`, TEST-7) with the report format (`report-format.md`), the manual-check list and its check (`write-manual-checks.mjs`, `manual-checks-check.mjs`, TEST-8), the pull-request listing (`pr-summary.mjs`), the readers they share (`tools/lib/`) and the self-tests (`tools/test/`). |
| `openspec/STEPS.md` | The one step vocabulary of the scenarios (TEST-1). |
| `web/test/bdd/**` | The website's step definitions, their fixtures and the code that writes and merges its scenario report (`support/reporter.ts`, `support/merge-reports.mjs`, TEST-7): they decide what a scenario checks and whether it counts as passed. |
| `web/test/cases/**` | The website's case runner (TEST-4) with its comparison of values and tolerances. |
| `web/test/cases/engine/report.ts` | The code that writes the website's case report (TEST-7); inside `web/test/cases/**`. |
| `web/test/cases/engine/**` | The case engine: reads a case, runs it on the adapters and compares values within the case's tolerances (TEST-4); inside `web/test/cases/**`. |
| `web/test/world/**` | The simulated world of the e2e build (clock, device, geolocation, servers, tiles, storage): what the scenarios observe the app against, so a fault there changes what a scenario proves. |
| `web/test/support/b6-terrain.ts` | B.6's synthetic terrain as the source of ground heights of the synthetic cases (spec/cases/README.md 2.5); a wrong terrain makes cases pass or fail wrongly. |
| `web/test/acceptance/**` | The checks of spec 9.6 beyond the scenarios: REF-60 in the app's own headline (`test:ref60`, CI job `timing`) and the B.9 smoke test (`test:b9`, CI job `cases`); they decide what the generation report states about them. |
| `.claude/settings.json` | The permissions of agents. |
| `.claude/hooks/**` | The session start hook of web sessions. |
| `package.json`, `package-lock.json` | Pin Node, npm and the OpenSpec CLI for CI, the local script and the hook. |
| `.nvmrc` | Pins the Node version that CI installs. |
| `web/package.json`, `web/package-lock.json` | Pin the website's tools and dependencies, including its test runners. |
| `web/tsconfig*.json` | The website's TypeScript configuration, which the type check and the build use. |
| `web/*.config.*` | The website's build and test runner configurations, such as `vitest.cases.config.ts` and the planned Vite and Playwright configurations. |
| `docs/trust-critical-files.md` | This list, which the pull-request listing reads. |
