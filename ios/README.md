# Sunshine for iPhone and iPad

The iOS app, built by the change `ios-app` (`openspec/changes/ios-app/`; its `design.md` gives the
reasons, D-numbers below are its sections). It is in work. `Package.swift` is the portable package,
which builds and is tested on Linux and on macOS; `Apple/`, `App/` and `Hands/` need Xcode and are
built in CI, because this run has no Mac.

## Install, build and test on Linux

Needed once: Node as `.node-version` pins it, pnpm, and SQLite's header
(`apt-get install libsqlite3-dev pkg-config`). Then, from the repository's root:

```
pnpm install --frozen-lockfile
node ios/scripts/run.mjs setup     # the toolchain, SQLite's header, the vendored sources
node ios/scripts/run.mjs style     # boundary check, swift format, notices, vendored sources
node ios/scripts/run.mjs build     # the portable package with its tests
node ios/scripts/run.mjs unit      # all unit tests
```

`setup` uses the `swift` on the PATH when it is the version of `.swift-version`. Otherwise, on
Ubuntu 24.04 on x86-64, it downloads that version from swift.org (1.1 GB, checked against
`tools.json`, 3.5 GB unpacked) into `~/.cache/sunshine/`, where every later command finds it. On
another system install it from swift.org yourself.

### Every command

`node ios/scripts/run.mjs <command>`; it prints what it runs and exits with 0 (fine), 1 (a check or
a test failed), 2 (it could not run) or 3 (it needs macOS). The compiler's and the unit tests' whole
output is in `ios/build/logs/`.

| Command | What |
| --- | --- |
| `setup` | Checks the toolchain and installs the pinned one; on macOS also Xcode, XcodeGen and the project. |
| `style` (`--fix`) | The boundary check, `swift format lint --strict`, the licence notices and the vendored sources. `--fix` formats and writes the notices first. |
| `build` (`--release`) | The portable package and its tests; `--release`: the test program, as `cases` and the others use it. |
| `unit` (`--module SunshineCore,CWebP`, `--filter <regular expression>`) | The unit tests, by module and by name. It fails when nothing matches. |
| `cases` (`--case <id>`) | The case runner and the report check of the cases. |
| `selftest` (`--complete`), `scenarios` (`--rule`, `--name`, `--capability`, `--failed <part>`, `--shard i/n`), `timing` | The harness's self-test, the scenarios and the timing scenarios on the model device. |
| `app`, `sim <what>`, `run` | On a Mac: the next section. |
| `verify` | Every iOS step of `scripts/verify-local.sh` that this machine can run. |

Compile jobs: 2 at once, because several builds share the generation's machine;
`SUNSHINE_JOBS=8 node ios/scripts/run.mjs build` uses more. Measured on 4 cores with 2 jobs in a
fresh clone (2026-12-22, 90 unit tests): `setup` with the toolchain's download 30 s, the first
`build` 23 s, `unit` after it 5 s, `style` under 1 s.

## Build, run and test on a Mac

Needed: Xcode as `.xcode-version` names it, with its iOS simulator, and Node and pnpm as above.

```
pnpm install --frozen-lockfile
node ios/scripts/run.mjs setup           # checks Xcode, installs XcodeGen, writes ios/Sunshine.xcodeproj
node ios/scripts/run.mjs run             # builds Sunshine and opens it in a simulator that stays
node ios/scripts/run.mjs app             # both apps, Hands and the driver, for the commands below
node ios/scripts/run.mjs sim selftest    # the harness proves itself against its stub
node ios/scripts/run.mjs sim scenarios --rule VIEW-1
```

| Command | What |
| --- | --- |
| `app` | Builds everything in Release, checks the delivered app (identity, keys, no symbol of the test build) and packs `build/products/`: `test-products.tar` for `sim`, and `Sunshine-simulator.zip`. |
| `sim scenarios` (selectors as above, `--runtime 26`) | The scenarios that no other job has. With a selector: the chosen ones, each on the device of its window. With `--runtime 26` alone: those of `harness/ios26.txt`. |
| `sim process`, `sim devices` | The scenarios that end the app's process; those of the other windows or that restart the device. |
| `sim timing`, `sim cases`, `sim gallery` | The timing scenarios; the cases with the simulator's code; pictures of the views of `harness/gallery.json` in `build/gallery/`. |

Each `sim` command makes a new simulator and deletes it at its end. To see the app without building
it: download the artifact `ios-simulator-app` of a CI run, unzip `Sunshine-simulator.zip`, boot a
simulator with iOS 26 or later, and `xcrun simctl install booted Sunshine.app`.

How a scenario runs there (D6.1): `scripts/simulator.mjs` starts Hands, a UI test that stays
connected to the driver, and then the driver `sunshine-test`. The driver starts the harness app, whose
agent connects to it too; it gives the app its simulated world through the agent, and touches and
reads the screen through Hands.

## CI

On every push, on Linux: `ios-checks`, `ios-unit-core`, `ios-unit-app`, `ios-unit-harness`,
`ios-cases` and `ios-model-selftest`. For a pull request and on `main` also `ios-model`, and on macOS
`ios-build`, which builds everything once, and the jobs that wait for it alone: `ios-selftest` (the
harness's self-test on the simulator, in four parts), `ios-scenarios`, `ios-process`, `ios-timing`,
`ios-devices` and `ios26`; `report-ios` makes the test report of the last five.

`harness/ci.json` says which of these run: a job is off until its scenarios can pass, and its log says
so. To switch one on, add its name there: `cases`, `model`, `selftest`, `selftest-complete`, `scenarios`,
`process`, `timing`, `devices`, `ios26`. `report-ios` runs with `scenarios` and is complete only with
`cases`, `process`, `timing`, `devices` and `ios26` too.

One round of every macOS job, without the other platforms (`-f select=suite -f value=all -f
platform=ios`): what a pull request runs there, started by hand.

A macOS job can wait 15 min and be dropped without a runner. `node ios/scripts/ci-rerun.mjs <run>`
starts such jobs again, and refuses when a job really failed.

One rule, scenario, capability or case (DX-2):
`gh workflow run ci.yml --ref <branch> -f platform=ios -f select=rule -f value=VIEW-1`; with
`-f build_run=<run>` it takes the app that this run's `ios-build` built.

## What is where

| Path | What |
| --- | --- |
| `Package.swift` | Every module and test target. It stays as it is: a package of work fills modules and adds none. |
| `Sources/SunshineCore/` | The calculations, pure. `Types.swift`: the values that every module shares. |
| `Sources/SunshinePlatform/` | The seam (D5.1): protocols and values, and the portable parts behind it: `ThreadTasks`, `SQLiteDatabase`, `Latch`, `Guarded`, `TimerQueue`. `Testing.swift`: the fake platform. |
| `Sources/SunshineData/`, `SunshineEngine/`, `SunshineState/`, `SunshinePresentation/`, `SunshineApp/` | The app by layers: data, compute jobs, state, what each screen shows, `AppGraph`. |
| `Sources/SunshineAgent/` | Test builds only: the simulated platform in the app's process. `Simulated/SimulatedClock.swift` is the clock S (D5.2). |
| `Sources/SunshineHarness/`, `sunshine-test/` | The driver of the scenarios and cases, and the one program that starts it. `Devices/Simulator/`: the app on a simulator, through `simctl`, Hands and the agent. |
| `Sources/CWebPDecoder/`, `CWebPEncoder/`, `CSQLite/` | C targets: libwebp's decoder, its lossless encoder (tests only), the system's SQLite. |
| `Tests/<module>Tests/` | Unit tests, with Swift Testing. |
| `Vendor/libwebp/` | The vendored sources and `VENDOR.json`. Never edited. |
| `project.yml` | The Xcode project (D1, D2), from which XcodeGen writes `Sunshine.xcodeproj`: the app, the harness app, Hands, the XCTests of `Apple/`. |
| `App/` | The two app targets' own files: `main.swift` with the delegates, the assets, the privacy manifest. `HARNESS` is the only condition. |
| `Apple/` | The package of what needs Apple's frameworks: `SunshineUI` (the views), `SunshineApple` (the scene and the real `Platform`), `SunshineAgentApple` (the agent's part in the harness app), and their XCTests. |
| `Hands/` | The UI test that performs the driver's touches and reads the screen. Its head lists the commands. |
| `harness/` | What the tests read: `steps/` (which steps need the simulator), `selftest/`, `weights.json`, `simulators.json` (the device of each window), `ios26.txt`, `gallery.json`, `ci.json` (the switch above). |
| `App/Resources/licences.json` | What `Open-source licences` shows. Written by `scripts/notices.mjs`. |
| `licences/manifest.json` | Every work that is bundled in the app, with its licence texts. |
| `scripts/` | `run.mjs` and what it starts: `check-boundaries.mjs`, `vendor-libwebp.mjs`, `notices.mjs`, `app.mjs`, `simulator.mjs`; for CI `ci-plan.mjs` (the switch), `ci-rerun.mjs`, `shards.mjs`, `weights.mjs`, `verify-model-report.mjs`, `verify-ios26-report.mjs`; `features.mjs`; and their tests (`node --test ios/scripts/`). |
| `.build/`, `build/`, `reports/`, `Sunshine.xcodeproj/` | Written by builds and runs; ignored by git. |

## What is pinned

| File | Pins |
| --- | --- |
| `.swift-version` | Swift on Linux; its formatter is the one that decides. |
| `.xcode-version` | Xcode, and with it Swift on macOS. `SUNSHINE_XCODE` names another one for CI's iOS 26 job. |
| `tools.json` | Address and SHA-256 of the Swift toolchain for Linux and of XcodeGen. |
| `project.yml` | The identity, version 0.1.0 (100), the `Info.plist` and the lowest system of the apps. |
| `Package.swift`, `Apple/Package.swift` | The language mode (6), the lowest systems (iOS 26, macOS 15) and the tools version, 6.2: the lowest that knows iOS 26, so that the older Xcode of the iOS 26 job reads it. |
| `Vendor/libwebp/VENDOR.json` | libwebp's tag, commit and the SHA-256 of every file. |

No Swift package comes from outside.

## The boundaries

`node ios/scripts/check-boundaries.mjs` holds the table of D3: what each module may import, and the
names that it never uses. In short: the app's modules take time, threads, files, the network and the
device from `Platform`; nothing of the app is static or global, so that a new `AppGraph` is a new
app; `Task`, `async` and actors are for the harness alone. The script names the rule with each
finding.

## Writing code against the seam

- **Slow work**: `platform.tasks.compute("label", .selected, { flag in ... }, then: { ... })`. A call
  with two closures names `then:`; the formatter's lint refuses a trailing closure there.
- **A database**: `platform.tasks.io("label", database, { $0.query(...) }, then: { ... })`. The jobs
  of one database run in the order of the calls, so a read sees every earlier write. `io` without a
  database is for other files; two such jobs may overlap.
- **A compute thread that waits for a tile** uses `Latch`; it is not busy while it waits. **State
  that compute threads share** is in a `Guarded`.
- **Time**: `clock.after`, `clock.animate` (18 frames in 300 ms under test), `clock.onFrame` for one
  redraw. A decoration that never ends uses `clock.decorate`, which never keeps the app busy.
  A transition of a page, a dialog or details uses `clock.transition` (through `Motion`): it is drawn
  frame by frame, but takes no simulated time (STEPS 5.1).
- **Listeners** (`onChange` and the like) have one receiver: a second call replaces the first.

Unit tests make the platform with `FakePlatform()`: nothing runs until `settle()`, `advance(ms)`
moves the clock through everything that is due, `http.open[0].answer(...)` answers a request, and
`cleanUp()` removes the databases' folder. Code that blocks a compute thread needs real threads:
`FakePlatform(threads: ThreadTasks(cores: 3))` with `await fake.settled()`. A test of a `@MainActor`
type marks its suite `@MainActor`.

## The vendored libwebp and the notices

`node ios/scripts/vendor-libwebp.mjs --fetch` writes `Vendor/libwebp/`, `VENDOR.json` and the
one-line files in `Sources/CWebPDecoder/` and `CWebPEncoder/` from the commit that the script pins;
`--check` compares them and needs no network. Another version: change the pin and, if upstream moved
files, the lists in the script, fetch, and run `node ios/scripts/run.mjs unit --module CWebP`.

A work that is added to the app (a font, a symbol, vendored sources) gets its entry in
`licences/manifest.json`; `node ios/scripts/notices.mjs` then writes what the app shows. The head of
the script describes the manifest.
