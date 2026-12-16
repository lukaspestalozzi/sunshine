# The Android app of Sunshine

## Why

Roadmap row 4 (named `android-implementation` in the draft, now `android-app`): the Android app
is the second of the three
implementations (GEN-7, GEN-13 point 3). The requirements and scenarios of every rule are in
`openspec/specs/`, the cases in `spec/cases/`, and the shared checks in `tools/`; 1230 scenarios
carry the tag for Android. This change builds the app from the spec alone, without reading the
website's code (GEN-7), with its test harness first (GEN-13 point 2), so that every Android
scenario and case runs as an automated test, on the JVM locally and on an emulator in CI
(GEN-19), and the report of QA-3 is complete.

## What Changes

- A new top-level folder `android/`: a Gradle project of four modules, in Kotlin with Jetpack
  Compose, with its own pinned toolchain (the Gradle wrapper, `gradle/libs.versions.toml`, the
  lock files), version 0.1.0 (ANDROID-1, CFG-3), application id `com.sunshine.app`, Android 10
  (API level 29) and newer.
- The calculations of section 2 of the spec as a pure Kotlin module (`android/core/`) that the
  app, the case runner and the timing tests all use, and nowhere as a copy (QA-4).
- The test harness of the app (`android/harness/`): the case runner (QA-4), the scenario runner
  over the generated feature files with the step definitions of `openspec/STEPS.md` for the JVM
  and for the emulator (QA-1, QA-6, STEPS 4.8), the timing scenarios (BUDGET-2), the report
  parts of `docs/test-report.md` (QA-3), and the harness proof of GEN-13 point 2.
- The app itself, in work packages that run in parallel: map, information panel and time tape,
  `Sun & shade` overlay, my location, place search, settings, pages, states and notices, debug
  box, look and accessibility, and what only the apps have: kept tiles, offline regions with
  their background downloads and notification, and the return after the system ended the app.
- CI jobs for Android in `.github/workflows/ci.yml`, the same commands as steps of
  `scripts/verify-local.sh` (GEN-9, DX-4), and the APK of every pull request as an artifact:
  the release build type, signed with the debug key (ANDROID-1, DX-6).
- Documents: `android/README.md` (DX-1, DX-2), the Android part of
  `docs/implementation-overview.md` (GEN-3), the Android rows of
  `docs/trust-critical-files.md` (QA-8), `CLAUDE.md` and `docs/README.md` (GEN-10), and the
  generation report `docs/generation/android-report.md` (GEN-16).

No requirement and no scenario changes: they are approved inputs (GEN-13 point 1, QA-1). The
change therefore has no spec delta. Its `.openspec.yaml` carries `skip_specs: true`, as the
website's change did (`docs/generation/openspec-2.4.1-validation.md`). A step that only
Android's scenarios would need is added to `openspec/STEPS.md` only as its section 7.5 says;
this design needs none.

## Capabilities

### New Capabilities

None. Every capability exists in `openspec/specs/` already.

### Modified Capabilities

None. The change implements, for the platform `android`, the requirements of the 22
capabilities that hold Android scenarios, as they stand: `common-states`, `data-sources`,
`earth-and-coordinates`, `look-and-accessibility`, `map-screen`, `my-location`,
`network-etiquette`, `offline-regions`, `performance`, `place-search`, `platform-android`,
`principles`, `privacy`, `screens-and-navigation`, `selected-location`, `settings`, `storage`,
`sun-and-shade-overlay`, `sun-and-sunshine`, `terrain`, `time`, `time-and-sun-information`.

## Impact

- **Rules implemented:** every rule that applies to Android: PRIN, EARTH, TERR, SKY, LIGHT,
  CLOCK, VIEW, INFO, OVL, POS, FIND, REG, CFG, STATE, LOOK, BUDGET-1 to BUDGET-6, SRC, NETW,
  KEEP, PRIVACY and ANDROID; and for the generation DX-1 to DX-6, QA-1 to QA-8 and GEN-9,
  GEN-10, GEN-13 to GEN-16, GEN-19.
- **Tests:** 1230 Android scenarios: 1015 of behaviour (25 of them timing scenarios, 30 of them
  for the emulator only), 185 case scenarios of 96 cases, and 30 manual checks that no automated
  test runs; and the cases of `spec/cases/`.
- **New code:** `android/` only. No shared tool changes its behaviour; `tools/spec/` and
  `tools/checks/` are used as they are.
- **Changed shared files:** `.github/workflows/ci.yml`, `scripts/verify-local.sh`,
  `docs/trust-critical-files.md`, `docs/implementation-overview.md`, `docs/README.md`,
  `docs/roadmap.md`, `docs/generation/progress.md`, `CLAUDE.md`, `.gitignore`.
- **Dependencies:** listed with versions and licences in `design.md` (D1); all are Apache-2.0
  and go into the notice list of CFG-3.
- **The environment:** the Android SDK platform 37.2 is installed beside 36
  (`design.md`, D1); Maven Central limits the downloads of Robolectric's large files by
  address, so the build reads Maven Central through Google's mirror first (D1, risk R2).

## Non-goals

- No iOS code and no change to `web/`; nothing of `web/` is read (GEN-7).
- No change to `spec/`, to an existing line of `openspec/STEPS.md`, or to any requirement or
  scenario in `openspec/specs/`.
- No signing key, no store listing, no final icon and no version 1.0.0: the product owner
  decides them before a public release (ANDROID-1).
- No Google Play services, no analytics, no crash reporting (ANDROID-1, PRIVACY-1).
- No test of the 30 manual checks (QA-7); `docs/manual-checks.md` lists them for the product
  owner, and `android/README.md` says how to run them.
