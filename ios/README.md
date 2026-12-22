# Sunshine for iPhone and iPad

The iOS app, built by the change `ios-app` (`openspec/changes/ios-app/`; its `design.md` gives the
reasons, D-numbers below are its sections). It is in work: this folder holds the portable Swift
package, which builds and is tested on Linux and on macOS. So far it has the toolchain, the seam,
the simulated clock and the vendored libwebp; the other modules hold a placeholder. The Apple
package, the app targets and the simulator's run follow (package 05).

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
| `cases` (`--case <id>`) | The case runner and the report check of the cases. *Not built yet (package 03).* |
| `selftest` (`--complete`), `scenarios` (`--rule`, `--name`, `--capability`, `--failed <part>`, `--shard i/n`), `timing` | The harness's self-test, the scenarios and the timing scenarios on the model device. *Not built yet (package 02).* |
| `app`, `sim <what>`, `run` | On macOS with Xcode: the app, its scenarios in the simulator, and the app opened in one. *Not built yet (package 05).* |
| `verify` | Every iOS step of `scripts/verify-local.sh` that this machine can run. |

Compile jobs: 2 at once, because several builds share the generation's machine;
`SUNSHINE_JOBS=8 node ios/scripts/run.mjs build` uses more. Measured on 4 cores with 2 jobs in a
fresh clone (2026-12-22, 90 unit tests): `setup` with the toolchain's download 30 s, the first
`build` 23 s, `unit` after it 5 s, `style` under 1 s.

CI runs the same commands on every push, in the jobs `ios-checks` and `ios-unit-core`.

## What is where

| Path | What |
| --- | --- |
| `Package.swift` | Every module and test target. It stays as it is: a package of work fills modules and adds none. |
| `Sources/SunshineCore/` | The calculations, pure. `Types.swift`: the values that every module shares. |
| `Sources/SunshinePlatform/` | The seam (D5.1): protocols and values, and the portable parts behind it: `ThreadTasks`, `SQLiteDatabase`, `Latch`, `Guarded`, `TimerQueue`. `Testing.swift`: the fake platform. |
| `Sources/SunshineData/`, `SunshineEngine/`, `SunshineState/`, `SunshinePresentation/`, `SunshineApp/` | The app by layers: data, compute jobs, state, what each screen shows, `AppGraph`. |
| `Sources/SunshineAgent/` | Test builds only: the simulated platform in the app's process. `Simulated/SimulatedClock.swift` is the clock S (D5.2). |
| `Sources/SunshineHarness/`, `sunshine-test/` | The driver of the scenarios and cases, and the one program that starts it. |
| `Sources/CWebPDecoder/`, `CWebPEncoder/`, `CSQLite/` | C targets: libwebp's decoder, its lossless encoder (tests only), the system's SQLite. |
| `Tests/<module>Tests/` | Unit tests, with Swift Testing. |
| `Vendor/libwebp/` | The vendored sources and `VENDOR.json`. Never edited. |
| `App/Resources/licences.json` | What `Open-source licences` shows. Written by `scripts/notices.mjs`. |
| `licences/manifest.json` | Every work that is bundled in the app, with its licence texts. |
| `scripts/` | `run.mjs`, `check-boundaries.mjs`, `vendor-libwebp.mjs`, `notices.mjs` and their tests (`node --test ios/scripts/`). |
| `.build/`, `build/`, `reports/`, `Sunshine.xcodeproj/` | Written by builds and runs; ignored by git. |

## What is pinned

| File | Pins |
| --- | --- |
| `.swift-version` | Swift on Linux; its formatter is the one that decides. |
| `.xcode-version` | Xcode, and with it Swift on macOS. `SUNSHINE_XCODE` names another one for CI's iOS 26 job. |
| `tools.json` | Address and SHA-256 of the Swift toolchain for Linux and of XcodeGen. |
| `Package.swift` | The language mode (6), the lowest systems (iOS 26, macOS 15) and the tools version, 6.2: the lowest that knows iOS 26, so that the older Xcode of the iOS 26 job reads it. |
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
