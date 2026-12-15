# The website of Sunshine

## Why

Roadmap row 3, `web-implementation`: the website is the first of the three implementations
(GEN-7, GEN-13 point 3). The requirements and scenarios of every rule are in `openspec/specs/`
and the cases in `spec/cases/`; no product code exists. This change builds the website from the
spec alone (GEN-7), with its test harness first (GEN-13 point 2), so that every web scenario and
case runs as an automated test and the report of QA-3 is complete.

## What Changes

- A new top-level folder `web/`: a static website (SITE-1) in TypeScript, built with Vite, with
  its own pinned toolchain (`web/package.json`, `web/pnpm-lock.yaml`), version 0.2.0 (CFG-3).
- The calculations of section 2 of the spec as pure modules (`web/src/core/`) that run in the
  browser's workers, in Node for the case runner, and nowhere as a copy (QA-4).
- The test harness of the website: the case runner (QA-4), the scenario runner over the generated
  feature files with the step definitions of `openspec/STEPS.md` (QA-1, QA-6), the timing job
  (BUDGET-2), the report parts of `docs/test-report.md` (QA-3), and the harness proof of GEN-13
  point 2.
- The app itself, in work packages that run in parallel: map, information panel and time tape,
  `Sun & shade` overlay, my location, place search, settings, pages, states and notices, debug
  box, look and accessibility.
- CI jobs for the website in `.github/workflows/ci.yml`, the same commands as steps of
  `scripts/verify-local.sh` (GEN-9, DX-4), the build artifact of every pull request and the
  publication of `main` to GitHub Pages (DX-6).
- Documents: `web/README.md` (DX-1), `docs/implementation-overview.md` (GEN-3),
  `docs/trust-critical-files.md` rows for the website's tests (QA-8), the `web/` rows in
  `CLAUDE.md` and `docs/README.md` (GEN-10).

No requirement and no scenario changes: once app code exists, none of them changes (GEN-13
point 1, QA-1). The change therefore has no spec delta. Its `.openspec.yaml` carries
`skip_specs: true`, which is what OpenSpec 2.4.1 offers for a change that implements existing
specs: strict validation then accepts the change without a `specs/` folder, and archiving it
merges nothing into `openspec/specs/`
(`docs/generation/openspec-2.4.1-validation.md`).

## Capabilities

### New Capabilities

None. Every capability exists in `openspec/specs/` already.

### Modified Capabilities

None. The change implements, for the platform `web`, the requirements of all 21 capabilities as
they stand: `common-states`, `data-sources`, `earth-and-coordinates`, `look-and-accessibility`,
`map-screen`, `my-location`, `network-etiquette`, `performance`, `place-search`, `platform-web`,
`principles`, `privacy`, `screens-and-navigation`, `selected-location`, `settings`, `storage`,
`sun-and-shade-overlay`, `sun-and-sunshine`, `terrain`, `time`, `time-and-sun-information`.

## Impact

- **Rules implemented:** every rule that applies to the web: PRIN, EARTH, TERR, SKY, LIGHT, CLOCK,
  VIEW, INFO, OVL, POS, FIND, CFG, STATE, LOOK, BUDGET, SRC, NETW, KEEP-1 (web part), PRIVACY and
  SITE; and for the generation DX-1 to DX-6, QA-1 to QA-8 and GEN-9, GEN-10, GEN-13 to GEN-16.
- **Tests:** 1143 web scenarios (921 behaviour, 185 case scenarios of 96 cases, 37 manual checks
  that no automated test runs) and the cases of `spec/cases/`.
- **New code:** `web/` only. No shared tool changes its behaviour; `tools/spec/` and
  `tools/checks/` are used as they are.
- **Changed shared files:** `.github/workflows/ci.yml`, `scripts/verify-local.sh`,
  `docs/trust-critical-files.md`, `docs/README.md`, `docs/roadmap.md`, `CLAUDE.md`, `.gitignore`.
- **Dependencies:** listed with versions and licences in `design.md` (D1); all permit the notice
  list of CFG-3.
- **Hosting:** GitHub Pages, deployed by GitHub Actions from `main` (DX-6).

## Non-goals

- No Android or iOS code, and nothing that only the apps have: offline regions, `Offline maps`,
  `Browsed tiles limit`, `Clear browsed tiles`, kept tiles (SITE-2, NETW-5).
- No change to `spec/`, to an existing line of `openspec/STEPS.md`, or to any requirement or
  scenario in `openspec/specs/`.
- No service worker, no server of its own, no analytics (SITE-1, SITE-2, PRIVACY-1).
- No test of the 37 manual checks (QA-7); `docs/manual-checks.md` lists them for the product
  owner.
- No reading of an earlier implementation (GEN-7).
