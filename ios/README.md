# Sunshine for iPhone and iPad

The iOS app, version 0.1.0, built by the change `ios-app` (`openspec/changes/ios-app/`; its
`design.md` gives the reasons, D-numbers below are its sections). `Package.swift` is the portable
package: nearly all of the app and of its test harness. It builds and is tested on Linux and on
macOS. `Apple/`, `App/` and `Hands/` need Xcode; without a Mac, CI builds them.

| You want to | Go to |
| --- | --- |
| see the app | "Open the app that CI built" |
| change code and test it on Linux | "Install, build and test on Linux" |
| build and run it on a Mac | "Build, run and test on a Mac" |
| run one scenario on CI | "CI" |
| try it on an iPhone | "The manual checks (QA-7)" |

## Install, build and test on Linux

Needed once: Node as `.node-version` pins it, pnpm, and SQLite's header
(`apt-get install libsqlite3-dev pkg-config`). Then, from the repository's root:

```
pnpm install --frozen-lockfile
node ios/scripts/run.mjs setup     # the toolchain, SQLite's header, the vendored sources
node ios/scripts/run.mjs style     # boundary check, swift format, notices, vendored sources
node ios/scripts/run.mjs build     # the portable package with its tests
node ios/scripts/run.mjs unit      # all unit tests
node ios/scripts/run.mjs cases     # the approved cases
node ios/scripts/run.mjs scenarios --rule VIEW-1   # scenarios on the model of the device
node ios/scripts/run.mjs verify    # every iOS check of scripts/verify-local.sh
```

The app itself does not run on Linux. The model of the device (`ModelDevice`) runs the app's own
code without its views, so it finds many mistakes without a Mac. It is no evidence for the test
report: only the simulator's run is.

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
| `style` (`--fix`) | The boundary check, `swift format lint --strict`, the licence notices and the vendored sources. `--fix` formats and writes the notices first. On a Mac `swift format` is left out: the toolchain on Linux decides on the format. |
| `build` (`--release`) | The portable package and its tests; `--release`: the test program, as `cases` and the others use it. |
| `unit` (`--module SunshineCore,CWebP`, `--filter <regular expression>`) | The unit tests, by module and by name. It fails when nothing matches. |
| `cases` (`--case <id>`) | The case runner and the report check of the cases. |
| `selftest` (`--complete`), `scenarios` (`--rule`, `--name`, `--capability`, `--failed <part>`, `--shard i/n`), `timing` | The harness's self-test, the scenarios and the timing scenarios on the model device. |
| `app`, `sim <what>`, `run` | On a Mac: the next section. |
| `verify` | Every iOS step of `scripts/verify-local.sh` that this machine can run. |

Compile jobs: 2 at once, because several builds share the generation's machine;
`SUNSHINE_JOBS=8 node ios/scripts/run.mjs build` uses more.

How long the commands take, measured on 23 December 2026 in a fresh clone, one after the other, on 4 cores
with 2 compile jobs and nothing else running:

| Command | Time |
| --- | --- |
| `setup` with the toolchain's download | 30 s; without it 1 s |
| `style` | 11 s |
| `node --test ios/scripts/` | 14 s, 191 tests |
| `build`, the first one | 2 min 35 s |
| `unit` after it | 2 min 33 s, 1121 tests |
| `cases`, with the first release build of the test program | 3 min 27 s, of it 19 s for the 96 cases |
| `selftest --complete` after it | 25 s |
| `scenarios --rule VIEW-1` | 8 s |
| `scenarios`, all that the model can run | 7 min, 817 scenarios (24 December 2026) |
| `timing` | 2 min 35 s, 25 scenarios |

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
| `sim journeys`, `sim devices` | The journeys on the iPhone 17; those of the other windows. With `--gallery` then the views of the gallery on the same devices. `sim journeys --runtime 27` runs them on iOS 27; it needs Xcode 27, named in `SUNSHINE_XCODE`, for `app` too. |
| `sim scenarios` (`--rule`, `--name`, `--capability`, `--failed-in <part>`) | The chosen scenarios, each on the device of its window. |
| `sim timing`, `sim cases`, `sim gallery` | The timing scenarios; the cases with the simulator's code; pictures of the views of `harness/gallery.json` in `build/gallery/` (`--name dialog`: of those with `dialog` in their name). |
| `sim start` | The delivered app that `app` built, without the harness: it starts twice, must live and show something, and leaves its screen in `build/start/`. A test calls no live server (QA-6), so it starts nothing while the Mac reaches the map servers: switch the network off first. CI's machine cuts itself off (`scripts/app-start.mjs`). |

Each `sim` command makes a new simulator and deletes it at its end. In Xcode, open
`ios/Sunshine.xcodeproj` after `setup` and run the scheme `Sunshine`; the project is generated, so
change `ios/project.yml` and not the project.

How a scenario runs there (D6.1): `scripts/simulator.mjs` starts Hands, a UI test that stays
connected to the driver, and then the driver `sunshine-test`. The driver starts the harness app, whose
agent connects to it too; it gives the app its simulated world through the agent, and touches and
reads the screen through Hands.

## Open the app that CI built

It needs a Mac with Xcode and a simulator with iOS 26 or later, and nothing of this repository.

1. Download the artifact `ios-simulator-app` of a CI run: on the run's page under Artifacts, or
   `gh run download <run> -n ios-simulator-app`.
2. Unzip `Sunshine-simulator.zip`. It holds `Sunshine.app`.
3. Start a simulator: open Xcode's Simulator app, or `xcrun simctl boot "iPhone 17"`.
4. `xcrun simctl install booted Sunshine.app`, then `xcrun simctl launch booted com.sunshine.app`.

This is the delivered app with the real servers, not the harness's app. Without a Mac, look at the
artifacts `ios-gallery-journeys` (on the iPhone 17) and `ios-gallery-devices` (smallest and largest iPhone,
iPad): pictures of the app's views, which the jobs `ios-journeys` and `ios-devices` make.

## CI

On every push, on Linux: `ios-checks`, `ios-unit-core`, `ios-unit-app`, `ios-unit-harness`,
`ios-cases` and `ios-model-selftest`. On `main`, and for a pull request that touches iOS (the job `plan`,
`tools/checks/ci-plan.mjs`; DX-4), also `ios-model` (two parts) with
`ios-model-report`, which checks them, and on macOS
`ios-build`, which builds everything once, and the jobs that wait for it alone:

- `ios-journeys`, the journeys on the iPhone 17, and `ios-devices`, those of the other windows; both with
  the gallery's pictures.
- `ios-timing`: the timing scenarios, the cases with the simulator's code, and the delivered app's start
  (`sim start`; its screens are the artifact `ios-app-start`).
- `ios27`, which builds with Xcode 27 and runs the journeys of the iPhone 17 on the newest iOS. The
  other jobs run on iOS 26.5. When GitHub has no Mac for it, `report-ios` shows a warning and stays green;
  a journey that fails there makes `report-ios` red.
- `ios-selftest`, in two parts: the harness's self-test on the simulator, for the steps that these runs
  use, only when what it tests changed (`plan`'s output `ios-device-selftest`) or by hand.

`report-ios` makes the test report: the journeys and the timing scenarios count from the simulator, every
other scenario from the model on Linux (`openspec/STEPS.md` 4.9). What no scenario checks on the iPhone is
in `docs/ios-not-checked.md`.

`harness/ci.json` says which of these run: a job is off until its scenarios can pass, and its log says
so. To switch one on, add its name there: `cases`, `model`, `selftest`, `journeys`, `devices`, `timing`,
`ios27`. `report-ios` fails while one of them is off,
and names it: a job that is off has run nothing.

One round of every macOS job, without the other platforms (`-f select=suite -f value=all -f
platform=ios`): what a pull request runs there, started by hand.

A macOS job can wait 15 min and be dropped without a runner. `node ios/scripts/ci-rerun.mjs <run>`
starts such jobs again, and refuses when a job really failed.

How long the macOS jobs take (24 December 2026, Intel runners): `ios-build` 17 to 19 min, the journeys with the
gallery 48 to 66 min, the other windows with their pictures 32 to 34 min, the timing with the cases and the
app's start 45 to 48 min, a part of the self-test 29 to 48 min, `ios27` 45 min on its Apple chip. A
simulator's first boot is 4 to 8 min of each. A run that got its Macs at once had the results of every job but
`ios27` 75 min after its start; for `ios27` GitHub had no Mac in 3 of 6 attempts.

One rule, scenario, capability or case, or views of the gallery (`-f select=gallery -f value=dialog`; DX-2):
`gh workflow run ci.yml --ref <branch> -f platform=ios -f select=rule -f value=VIEW-1`; with
`-f build_run=<run>` it takes the app that this run's `ios-build` built, and with `-f runner=xcode-27` it runs
on iOS 27.

## What the simulator cannot show

The step definitions run the app on the simulator as a user would. Some things the simulator cannot
do, so the harness simulates them, and some it reads in the app instead of on the screen (GEN-19).
"Simulated" means that the app's seam (`Platform`) answers in place of iOS. "Read in the app" means that
the harness's part in the app's process takes it from the app's own objects. The full list, with the
reasons, is the table of design D6.6 (`openspec/changes/ios-app/design.md`); this one is shorter.

| What | How the scenarios do it | What stays unproved |
| --- | --- | --- |
| Time and time zone (steps 1 to 4) | Simulated: the clock S. | The device's own clock and zone. Unit tests of `Apple/` cover the code. |
| Network (5 to 19) | Simulated servers and connectivity. | `URLSession` and `NWPathMonitor` against real servers. |
| Location switched off (25) | Simulated. | |
| Access to the location (26, 29, 31) | Real: iOS's own dialog and settings. | |
| No notification, no question for them (31, 182) | Real: the system's screen has no banner, and no question but the one for the location. | A banner: iOS shows none without a permission, and nobody gives it. The boundary check forbids the calls. |
| Approximate access (26, 29) | Simulated. | That iOS reports it as the app expects. |
| Positions and heading (27, 28, 203) | Simulated. | Core Location's own positions, how often they come and how old the first one is. |
| What the app asks of Core Location (32, 205) | Simulated: the seam notes the calls. | The calls of `Apple/`. |
| Low storage, a removal that fails (38, 39, 41) | Simulated. | |
| The app is launched (51, 52) | A new app inside the process that is there. | A start of the process, except in the journeys that end the process or restart the device. |
| The app is closed (54) | The app starts with a flag that drops its saved state. | A user's swipe in the app switcher. A spike showed that iOS drops the state then, 5 of 5. |
| Screen off and on (57) | The app goes to the background and returns. | |
| Loss of power while storing (61, 219) | The process ends at a chosen instant. | Data that the device had not yet written to its flash. |
| iOS stops the background download (255) | Simulated task. | The real task has never run: the simulator refuses it. |
| A pinch, a turn and a tilt with two fingers (66, 69), a drag shorter than 24 pt or one that leaves the window | Touch samples given to the app's map or tape. | That iOS gives the views such touches. What the map and the tape make of them is shown by the XCTest `TouchTests` of `Apple/`, which hands both views `UITouch`es of its own: two fingers, 12 pt, a cancelled touch. |
| Enter, Escape and Backspace (86) | Input given to the app. | |
| A day in the calendar (92, 95) | The calendar's value is set in the app. `Cancel` and `OK` are real taps. | |
| Actions for assistive technology (87, 188) | Called in the app. | VoiceOver, which the simulator does not have. |
| A screen reader is on (48) | Simulated. | What VoiceOver says and when. |
| Reduce Motion (48) | Switched on in iOS, and then simulated: the app reads the seam. | That the app hears of iOS's own switch. |
| Links and the settings page (111 to 113, 161) | The address is recorded, not opened. | |
| An iPad window of 590 × 820 pt (251) | Simulated size. | |
| Colours (135 to 137, 140, 144 to 146, 230, 235) | The app's window, drawn in the app; exact on the iPhone 17. The overlay (144, 145) is judged with the opacity that the scenario has set. | |
| The map's frames, north-up and flat (143, 238 to 240) | Read from the map view. | The pixels of frames that are gone. |
| Camera and readable states: the strip, the tape, the dot, the buttons, the symbols (139, 141, 142, 147 to 160, 236, 237, 247, 261) | Read in the app, from what the views draw from. | A view that draws something else than its model says. |
| Computations, positions, tiles read (206, 241, 242, 248) | Counted in the app. | What the app's code does not report. |
| Text (102, 103) | The label that assistive technology gets. | A text that is drawn cut off or cannot be seen. |
| Separate lines, the debug box's counts (104, 225) | Read in the app. | The order of the lines on the screen. |
| Keyboard focus (109) | Read in the app: UIKit's own focus. | |
| What the date and clock dialogs show (115 to 117) | Read from the system's picker on the screen. | |
| Touch targets (127, 129, 130, 229) | The accessibility frame of the control. | A hit area smaller than that frame. |
| Stored data (177 to 180, 260) | Read in the app, with the app's own code. | A fault that writes and reads alike. |
| Identity, keys, backup (183, 204, 259, 263) | Read from the harness app's bundle and folders. `app` holds the `Info.plist` of the delivered app to the same values. | |
| Precise and approximate in the permission dialog (256) | The app's settings do not ask for reduced accuracy. | What iOS offers. |

Everything else is real: other touches, the keyboard, turning the device, text size, dark mode, files and
databases, an end of the process, an update, a restart of the simulator. Which steps need the simulator
is in `harness/steps/*.json`.

The scenarios run the harness's app, which has the delivered app's code and another start. The delivered
app itself is started by `sim start` alone, twice and without a network: it must live and show something.

## The manual checks (QA-7)

`docs/manual-checks.md` lists every manual check; 39 of them name iOS. All are open: this generation
had no iPhone. A manual check needs a real device, because the simulator runs on the Mac's
processor and has no VoiceOver.

**Getting ready.**

- The app on the iPhone: CI's build is for the simulator only, and the project builds without
  signing (`CODE_SIGNING_ALLOWED` in `project.yml`). On a Mac open `ios/Sunshine.xcodeproj` (after
  `setup`). In the target `Sunshine` set the build setting Code Signing Allowed to Yes and choose
  your team under Signing & Capabilities. Connect the iPhone and press Run; the scheme builds
  Release. The bundle id `com.sunshine.app` may be taken by someone else; then use another one for
  the check. Do not commit these changes. No one has tried these steps yet.
- The reference phone of BUDGET-1: an iPhone whose single-core speed is like that of the Android
  reference phone. Each time budget is the median of 3 runs (BUDGET-2).
- The debug box: `Settings`, section `Debug`, the switches `Timings`, `Tiles`, `Day state` and
  `Agreement check` (CFG-4). `Timings` gives `Horizon`, `Sun periods`, `Overlay` and `Whole day`.
- Frames: Instruments on the Mac with the template Animation Hitches, or a screen recording read
  frame by frame. The app writes no timing records of its own (decision 36 of
  `docs/implementation-overview.md`), so a duration that the debug box does not give is only bounded
  by the time from the touch to the frame that shows its result.
- Tiles in storage and not in memory: show the place online until the debug box gives the duration,
  close the app in the app switcher, and start it again.

| Manual checks | What to do | What to look for |
| --- | --- | --- |
| LOOK-2 (3), PRIN-6, APPLE-3 controls and pickers | Install afresh. Go through the map, every page, every dialog and both pickers. Tap the location button. | The app's text is Atkinson Hyperlegible and its symbols are its own. The calendar, the wheels and the permission dialog are the system's. |
| LOOK-5 text size, APPLE-3 Dynamic Type, VIEW-11 text, INFO-8 wrapping | Settings of iOS, Accessibility, Larger Text: go through every size on a small iPhone, held upright and sideways. | No text is cut; the headline wraps between two periods. |
| LOOK-5 status messages | VoiceOver on. Go offline, search, download a region. | VoiceOver says each message, and its focus stays where it was. |
| LOOK-4 | Screen recording: open the details, tap and double-tap the map, open and leave `Settings`. | Each motion ends within 300 ms. Only the waiting location button moves by itself. |
| VIEW-8 | Drag the map slowly. | Coordinates and altitude follow the finger. |
| VIEW-2 | On the map swipe from the left edge, then go Home. | Nothing happens at the edge; the app is left as other apps are. |
| INFO-5 | Fling the time tape and a list of iOS's Settings. | Both slow down alike. |
| BUDGET-1, BUDGET-2, CFG-4 | Note the model of the iPhone. Turn on the debug switches. | The debug box shows on the map. |
| BUDGET-3 (4), OVL-7 | Instruments running. Lauterbrunnen, zoom 12, `Normal`, `Sun & shade`. While the day computes: pan for 10 s, drag and fling the tape, tap the location button, open and leave each page. | No two frames more than 100 ms apart. The location button answers in one frame, a page within 100 ms. |
| BUDGET-4 | `Timings` on. The places, dates and resolutions that each check names. | The debug box's medians within the budgets. The sun's position and the colour of one tape step cannot be read on a phone; the timing scenarios check them on the simulator. |
| BUDGET-6 | Compute the day at two places on two dates, then choose each of the four days again. | iOS never ends the app; each day shows at once. |

Beside these checks, look at five things that neither they nor a test show:

- a download that goes on while the app is in the background, with iOS's own display of it (REG-5, APPLE-3);
- a request that a suspension cut off;
- the first position with approximate access (I10 of `docs/implementation-overview.md`);
- pages and dialogs with VoiceOver (LOOK-5): open and leave `Settings`, `Search` offline and the date
  dialog, each once with the back arrow or `Cancel` and once with the two-finger Z. The focus moves into
  what opens and back to the control that opened it, nothing behind a dialog can be reached, and
  `Offline · showing saved places` is read although the page has just opened;
- links with VoiceOver (LOOK-5): in the attribution card the line is read, then each of its links as a
  link, and a double tap opens it.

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
| `harness/` | What the tests read: `steps/` (which steps need the simulator), `selftest/` (the harness's own scenarios), `weights.json` (durations, by which the shards are balanced), `simulators.json` (the device of each window), `gallery.json` (the views of the pictures), `ci.json` (the switch above). |
| `App/Resources/licences.json` | What `Open-source licences` shows. Written by `scripts/notices.mjs`. |
| `licences/manifest.json` | Every work that is bundled in the app, with its licence texts. |
| `scripts/` | `run.mjs` and what it starts: `check-boundaries.mjs`, `vendor-libwebp.mjs`, `notices.mjs`, `app.mjs`, `simulator.mjs`, `app-start.mjs`; for CI `ci-plan.mjs` (the switch), `ci-rerun.mjs`, `shards.mjs`, `weights.mjs`, `verify-model-report.mjs`, `verify-ios27-report.mjs`; `features.mjs`; and their tests (`node --test ios/scripts/`). |
| `.build/`, `build/`, `reports/`, `Sunshine.xcodeproj/` | Written by builds and runs; ignored by git. |

## What is pinned

| File | Pins |
| --- | --- |
| `.swift-version` | Swift on Linux: 6.4.4. Its formatter is the one that decides. |
| `.xcode-version` | Xcode: 26.6, and with it Swift 6.3.3 on macOS and iOS 26.5 in the simulator. `SUNSHINE_XCODE` names another one. |
| `.github/workflows/ci.yml` | The runner of the macOS jobs: `macos-26-intel`. Runners with an Apple chip mostly did not start (`docs/generation/ios-simulator-rounds.md`). |
| `tools.json` | Address and SHA-256 of the Swift toolchain for Linux and of XcodeGen 2.49.1. |
| `project.yml` | The identity, version 0.1.0 (100), the `Info.plist` and the lowest system of the apps. |
| `Package.swift`, `Apple/Package.swift` | The language mode (6), the lowest systems (iOS 26, macOS 15) and the tools version, 6.2: the lowest that knows iOS 26, so that the Swift of Xcode 26.6, older than the one on Linux, reads it. |
| `Vendor/libwebp/VENDOR.json` | libwebp 1.6.0: its tag, commit and the SHA-256 of every file. |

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
