# Trust-critical files

Nobody reads most of Sunshine's code: the tests decide whether it is right (QA-2). So the files
that make the tests mean something must themselves be right, and the product owner reviews them
(QA-8, GEN-4, GEN-17). This file lists their paths.

## How the list is kept

- `node tools/checks/trust.mjs --check` runs in CI and in `scripts/verify-local.sh`. It fails when
  a glob below matches no file, when a file whose kind shows in its path is not listed, and when a
  platform's folder exists while one of its rows still reads "added by the platform's generation".
- A kind shows in a path for: everything under `.github/`, `tools/spec/` and `tools/checks/`;
  `scripts/verify-local.sh`; `openspec/STEPS.md`; everything under `.claude/` except the skills,
  and `.mcp.json`; this file; and the files that pin tools and dependencies, by their names
  (`package.json`, lock files, Gradle's wrapper, build and settings files and version catalogues,
  Swift's and CocoaPods' manifests and their lock files, tool version files; the names are in
  `tools/checks/trust.mjs`).
- Step definitions, a case runner and a report writer do not show in a path. Each platform's
  generation replaces the words "added by the platform's generation" in its rows with the paths,
  in the pull request that adds the files; the check then holds it to them.
- For each pull request, CI writes the trust-critical files and the scenarios that it changes to
  the summary of the job `review-list`
  (`node tools/checks/trust.mjs --changed --base origin/main` prints the same locally).
- `node tools/checks/trust.mjs --list` prints every file that the list names.

Format, which the check reads: the tables under the heading "The list". Each row has three cells.
`Paths` holds globs in backticks, separated by commas, from the repository root: `**` stands for
any number of folders, `*` for any characters inside one name, `?` for one character. `Platform`
is `shared`, `web`, `android` or `ios`. The kinds `Step definitions`, `Case runner`,
`Report writer` and `Test configuration` have one row or more for every platform.

## The list

### Shared

| Paths | Kind | Platform |
| --- | --- | --- |
| `.github/**` | The CI configuration: the workflow, the action that installs the pinned tools, and the action that runs iOS's simulator jobs | shared |
| `scripts/**` | The local check script, `scripts/verify-local.sh` (GEN-9) | shared |
| `tools/checks/**` | Checks: the test report's reader and merge, the report check, the lock, the check and the listing of this list, with their tests | shared |
| `tools/spec/**` | Checks (lint, rule check, scenario check, manual checks) and what produces the runnable scenarios (generator, listing), with their tests | shared |
| `openspec/STEPS.md` | The step vocabulary and the scenario format (QA-1) | shared |
| `.claude/settings.json`, `.claude/hooks/**` | The agents' settings and session hook | shared |
| `package.json`, `pnpm-lock.yaml`, `.node-version` | The files that pin the root tools (pnpm, Node, the OpenSpec CLI) | shared |
| `docs/trust-critical-files.md` | This list | shared |

### Each platform

| Paths | Kind | Platform |
| --- | --- | --- |
| `web/tests/**`, `web/src/platform/**`, `web/src/testhook/**` | Step definitions, and the harness code they use (the simulated world of `openspec/STEPS.md` section 4 and 5): everything under `web/tests/`, the seam with its simulated clock and its fake platform, and the hook that the harness reads | web |
| `web/tests/**` | Case runner, with its comparison of values (QA-4): under `web/tests/cases/` | web |
| `web/tests/**` | Report writer: the code that writes the test report (`docs/test-report.md`), under `web/tests/` | web |
| `web/scripts/**`, `web/package.json`, `web/pnpm-lock.yaml`, `web/tsconfig.json`, `web/biome.json`, `web/vite.config.ts`, `web/vite.stub.config.ts` | Test configuration: what decides which tests run, in which shards, with which retries and time limits, and the platform's own check scripts (the boundary check among them), with the files that pin the website's tools and configure its lint, type check and builds | web |
| `android/harness/**`, `android/app/src/*/kotlin/**`, `android/agent/src/**`, `android/driver/src/**`, `android/applib/src/main/kotlin/sunshine/app/platform/**`, `android/applib/src/main/kotlin/sunshine/app/testhook/**` | Step definitions, and the harness code they use, for the JVM and for the emulator (`openspec/STEPS.md` 4.8): the module `:harness` (the runner, the simulated world and clock, the device's parts, the steps), the JVM's entry points in `:app`'s unit test source set, the agent in the app's process and the driver outside it with the emulator's entry points and devices (`:agent`, `:driver`, change emulator-driver), the seam (`Platform` and its parts) and the hook and semantics properties that the harness reads | android |
| `android/harness/**`, `android/app/src/*/kotlin/**` | Case runner, with its comparison of values (QA-4): under `android/harness/src/main/kotlin/sunshine/harness/cases/`, started by the suite `Cases` of `:app`'s unit tests | android |
| `android/harness/**` | Report writer: the code that writes the test report (`docs/test-report.md`), under `android/harness/src/main/kotlin/sunshine/harness/report/` | android |
| `android/scripts/**`, `android/testguard/**`, `android/build.gradle.kts`, `android/settings.gradle.kts`, `android/gradle.properties`, `android/*/build.gradle.kts`, `android/*.lockfile`, `android/*/gradle.lockfile`, `android/gradle/**`, `android/gradlew`, `android/gradlew.bat`, `android/.editorconfig`, `android/*/src/test/resources/**` | Test configuration: what decides which tests run, in which shards, with which forks, heap and time limits (the suites' wiring in `android/app/build.gradle.kts`, `android/scripts/run.mjs`), the platform's own check scripts (the boundary check, the APK's checks), the network guard of every test JVM (QA-6), with the files that pin the Gradle wrapper, the plugins and every dependency, ktlint's rules and Robolectric's settings | android |
| `ios/Sources/SunshineHarness/**`, `ios/Sources/SunshineAgent/**`, `ios/Sources/SunshinePlatform/**`, `ios/Sources/sunshine-test/**`, `ios/Apple/Sources/SunshineAgentApple/**`, `ios/Hands/**` | Step definitions, and the harness code they use: the driver (its runner, world, devices and steps), the simulated platform and clock in the app's process, the seam with its thread pools and its fake platform, the test program's entry, the agent's part in the harness app on the simulator, and the UI test that performs the touches there | ios |
| `ios/Sources/SunshinePresentation/Element.swift`, `ios/Sources/SunshinePresentation/Map/**`, `ios/Sources/SunshinePresentation/Panel/BadgeModel.swift`, `ios/Sources/SunshinePresentation/Panel/StripModel.swift`, `ios/Sources/SunshinePresentation/Panel/TapeModel.swift`, `ios/Sources/SunshinePresentation/Chrome/LocationButtonModel.swift` | Step definitions, what they read in the app itself: the code that writes the map's frames to the hook (`Map/MapSceneModel.swift`) and the readable states of `openspec/STEPS.md` 10.3. What it reports wrongly, a step takes for true | ios |
| `ios/Sources/SunshineHarness/**` | Case runner, with its comparison of values (QA-4): the command `cases` of the driver | ios |
| `ios/Sources/SunshineHarness/**` | Report writer: the code that writes the test report (`docs/test-report.md`), in the driver | ios |
| `ios/scripts/**`, `ios/Package.swift`, `ios/Apple/Package.swift`, `ios/project.yml`, `ios/.swift-version`, `ios/.xcode-version`, `ios/.swift-format`, `ios/tools.json`, `ios/Vendor/libwebp/VENDOR.json` | Test configuration: what decides which tests run (`ios/scripts/run.mjs`, `ci-plan.mjs`, `simulator.mjs`), which are started again (`ci-rerun.mjs`), how the delivered app is started without a network (`app-start.mjs`), the platform's own check scripts (the boundary check, the licence notices, the check of the vendored sources, the checks of the delivered app), with the files that pin the Swift toolchain, Xcode, XcodeGen, the packages' and the project's targets and settings, the formatter's rules and every vendored file of libwebp | ios |
| `ios/harness/**` | Test configuration: which steps need the simulator (`steps/*.json`), the scenarios of the harness's self-test with their expected outcomes (`selftest/`), the durations that balance the shards (`weights.json`), which of CI's jobs run (`ci.json`), the simulators (`simulators.json`), the scenarios for the newest iOS (`ios27.txt`) and the views of the gallery (`gallery.json`) | ios |
| `ios/spikes/**` | Test configuration: the throwaway measurements on macOS runners that decide the simulator harness (design D6.9 of the change `ios-app`), with the package file of one of them; removed with the change's release package | ios |

A platform's files that pin tools and dependencies need no row of their own kind here, but each
must be matched by a glob of the list: the check names any that is not.

## What is not on the list

- `spec/`: the product owner's own files. The lock (`tools/checks/lock.mjs`, QA-5) fails when a
  pull request changes them.
- `openspec/specs/`: the scenarios. The product owner reviews them as scenarios (GEN-4); CI lists
  the ones a pull request changes beside the trust-critical files.
- The runnable copies of the scenarios: the scenario check compares them with `openspec/specs/`
  (QA-1), so they need no reading.
- `docs/manual-checks.md`: generated, and compared with the specs by
  `node tools/spec/manual-checks.mjs --check` (QA-7).
- `CLAUDE.md`, `openspec/config.yaml`, `docs/generation/helper-rules.md` and the OpenSpec skills
  under `.agents/skills/`: instructions to agents, which are no settings and decide no test
  result. This is a reading of QA-8, reported in the generation report.
