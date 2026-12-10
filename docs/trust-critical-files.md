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
| `.github/**` | The CI configuration: `.github/workflows/ci.yml` decides which checks run on every pull request. |
| `scripts/verify-local.sh` | The local check script: runs every check of CI, in CI's order (PROJ-11). |
| `tools/**` | Every check script with its self-tests: the generator of the runnable copies (`generate-features.mjs`), the scenario check (`scenario-check.mjs`, TEST-1), the rule check (`rule-check.mjs`, TEST-2, TEST-3), the lock (`lock-check.mjs`, TEST-5), the report check (`report-check.mjs`, TEST-7) with the report format (`report-format.md`), the manual-check list and its check (`write-manual-checks.mjs`, `manual-checks-check.mjs`, TEST-8), the pull-request listing (`pr-summary.mjs`), the readers they share (`tools/lib/`) and the self-tests (`tools/test/`). |
| `openspec/STEPS.md` | The one step vocabulary of the scenarios (TEST-1). |
| `web/test/bdd/**` | Planned: the website's step definitions and the code that writes its scenario report (TEST-7). |
| `web/test/cases/**` | The website's case runner (TEST-4) with its comparison of values and tolerances. |
| `web/test/cases/engine/report.ts` | The code that writes the website's case report (TEST-7); inside `web/test/cases/**`. |
| `.claude/settings.json` | The permissions of agents. |
| `.claude/hooks/**` | The session start hook of web sessions. |
| `package.json`, `package-lock.json` | Pin Node, npm and the OpenSpec CLI for CI, the local script and the hook. |
| `.nvmrc` | Pins the Node version that CI installs. |
| `web/package.json`, `web/package-lock.json` | Pin the website's tools and dependencies, including its test runners. |
| `web/tsconfig*.json` | The website's TypeScript configuration, which the type check and the build use. |
| `web/*.config.*` | The website's build and test runner configurations, such as `vitest.cases.config.ts` and the planned Vite and Playwright configurations. |
| `docs/trust-critical-files.md` | This list, which the pull-request listing reads. |
