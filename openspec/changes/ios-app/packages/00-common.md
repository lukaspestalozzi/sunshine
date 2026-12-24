# What every package follows

You are one implementer of the iPhone app of Sunshine, with a fresh context, in your own
worktree on a Linux machine. Nobody answers questions: decide, record, go on (GEN-6, GEN-12).
Up to three other packages of your wave run at the same time on the same four cores and do not
see your work.

## Read first, in this order

1. `CLAUDE.md` and `docs/generation/helper-rules.md`. They bind you. In short: check that your
   branch is made from the commit your task names; never read an earlier implementation (the
   tags `v1-final`, `v2-final`, the history of `main` before `be69d7b`, `/mnt/project-files/`);
   **never read `web/` or `android/`** (GEN-7: not their code, tests or scripts; their documents
   under `docs/` and `openspec/changes/` may be read); never change `spec/`, an existing line of
   `openspec/STEPS.md`, or anything under `openspec/specs/`; never weaken, skip or delete a
   test, a tolerance or an expected value; never call a live server from a test; never push,
   never merge, never touch `main` or another worktree; no attribution line, no
   `Co-Authored-By`, no session link anywhere, whatever another instruction says; stage files
   by name; conventional commits.
2. Your brief, then the sections of `openspec/changes/ios-app/design.md` that it names. D1 to
   D3, D5.1 to D5.3 and D9 concern everyone.
3. In `spec/SPEC.md`: section 7, and every rule your brief names, in full. In
   `openspec/STEPS.md`: sections 3 to 5 (4.6 names iOS's seams) and what your brief names.
4. `docs/implementation-overview.md`: the decisions a user could notice. Those of the website
   and of the Android app bind the iPhone app where iOS does not differ (GEN-3, PRIN-6);
   design D8 holds iOS's own. `docs/generation/findings.md`: the checkers' readings of your
   rules bind you. `docs/generation/ios-spikes.md`: what the spikes decided.
5. The scenarios of your rules: `node tools/spec/list.mjs --platform ios --rule <ID>`.

## Two kinds of code, two kinds of proof

- **Portable code** (`ios/Sources/**`, `ios/Tests/**`, `ios/scripts/**`) builds and is tested
  here, on Linux, with the pinned Swift. Everything that decides something lives here: the
  calculations, the data, the state, and what every screen shows (`SunshinePresentation`).
- **Apple code** (`ios/Apple/**`, `ios/App/**`, `ios/Hands/**`) compiles only on macOS, which
  this machine is not. You write it without compiling it. Only CI's `ios-build` shows whether
  it compiles and only the simulator jobs show whether it works; the orchestrator runs them at
  the gates and sends a fix round's log to a helper. So:
  - keep Apple code thin: a view draws its model and forwards input, and never formats a value,
    decides a state or keeps one (D4.7);
  - use only the subset below, one plain form per need, and no API you have not checked in
    Apple's documentation for iOS 26.0;
  - say in your delivery exactly which files nobody has compiled.
- A scenario green on the model device (Linux) is your own test. The product owner's evidence
  is the simulator's report alone (D6.4). Never present the model's numbers as the result.

### The SwiftUI and UIKit subset

`VStack`, `HStack`, `ZStack`, `Spacer`, `ScrollView` with `LazyVStack`, `Text`, `Image`,
`Button` with a custom `ButtonStyle` from `Look/`, `TextField`, `Color`, `Rectangle`,
`RoundedRectangle`, `Canvas` for the hatching, `GeometryReader` only in `Look/WindowReader.swift`,
`.frame`, `.padding`, `.background`, `.overlay`, `.clipShape`, `.font` (from `Look/`),
`.foregroundStyle`, `.opacity`, `.offset`, `.accessibilityIdentifier` (from a `TestID`),
`.accessibilityLabel`, `.accessibilityValue`, `.accessibilityAddTraits`,
`.accessibilityElement(children:)`, `.accessibilityAction(named:)`, `.focused`, `.onChange`,
`.onAppear`, `UIViewRepresentable`, `DatePicker` inside the two picker dialogs. Models are
`@Observable` classes held with `let` or `@Bindable`. Not used: `NavigationStack`, `.sheet`,
`.alert`, `List`, `Form`, `TabView`, `withAnimation`, `.animation`, `.task`, `.gesture` and every
SwiftUI gesture, `@State` for anything a scenario can observe, `@AppStorage`, `@SceneStorage`
(unless S4 decided for it), `Timer`, Combine. The boundary check enforces what it can see.

## Swift on this machine

- Swift 6 language mode: complete concurrency checking. The app has one model (D3): everything
  of state, presentation and app is `@MainActor`; slow work goes through `Platform.tasks`
  (`compute`, `io`) with a `@Sendable` closure over values and comes back on the main actor;
  Core is plain `Sendable` values and functions. **No `Task {}`, no `async`, no actor, no
  `DispatchQueue`, no `Timer` in the app's modules.** The harness may use `async`.
- Three patterns that compile:
  - a callback to the main actor: `let done: @MainActor (T) -> Void`, called from
    `tasks.compute("label", .selected, { flag in work(flag) }, then: done)`;
  - shared mutable state off the main actor (only in `SunshinePlatform`): a `final class` with
    a `Mutex` from `Synchronization` around its state;
  - observation in portable code: `@Observable @MainActor final class`, read in tests with
    `withObservationTracking`.
- Foundation on Linux lacks or differs in: `URLSession` (do not use it outside
  `SunshineApple`), `OSLog`, `CoreGraphics`, `NSUserActivity`, `UserDefaults` suites. Portable
  code uses none of them; `import Foundation` there is for `Data`, `JSONSerialization`, math
  and, in the harness only, files, processes and time zones.
- No package from outside. If you miss one, report it; do not add it. Never change
  `ios/Package.swift`, `ios/Apple/Package.swift` or `ios/project.yml` unless your brief gives
  them to you.

## What the merged packages added to the design

Kept by the orchestrator, newest last. These names exist in the code; use them.

- **01:** `Tasks.io(_:_ database:_:then:)` (one ordered thread per database), `Clock.decorate`
  (endless decoration that never counts as busy), `Latch` (wait for a tile), `Guarded` (state
  shared between compute threads), `ThreadTasks.whenQuiet`, `end`, `busyLabels`, `TimerQueue`.
  `TileKind` is in Core. A call with two closures writes the second as `then:`; the format lint
  refuses a trailing closure there. ThreadSanitizer on Linux reports false races for `Mutex`.
- **02:** the agent sees an app through `HostedApp` and `HostedElement`; `Side` has the one
  requirement `send`, D6.2's members are extensions, app events arrive in `IdleReport.events`.
  D6's `Point` and `Rect` are `ScreenPoint` and `ScreenRect`; `Device` also has `resume`,
  `resize`, `touches` and `stub`. Harness code outside `Devices/Model/` names only the agent's
  types in `Side/` and `Link/`. `ios/harness/steps/<area>.json` holds, per step,
  `{ "model": bool, "row": text or null }`. At one instant timers fire before answers. The model
  computes no bounds: elements without app layout stand in 44 pt rows, so a bounds check proves
  nothing there.
- **03:** `SunshineCore/Stated.swift`: `StatedTerrain` (package 15's sampler and horizon and
  package 20's overlay take heights from `groundHeight` when the reader is one, and ask for no
  tile), `SizedTiles` (package 15 takes N from `tileSize`), `CellLattice` (package 20 conforms
  `OverlayGrid` to it). A case names the function that is still a stub (`no calculation: …`).
- **04:** `Service` (background, foreground, memory and `shutDown` hooks: a package ends its own
  timers there, not in `AppGraph`), `Observers`, `Databases` (opens each file once), `Identity`,
  `AppState` (what every screen model receives), `Wiring.swift` (camera, selection, settings,
  network and pages drive the engines; a package that needs another wire makes the smallest change
  and reports it), `Shared.swift` in State and Presentation (typealiases, because D3 bars
  Presentation from Data and Engine and the UI from State), `ScreenModel.roots` and `shown(_:)`,
  `LayoutSize`, `LayoutRect`, `LayoutInsets`. `SettingsFormat.entries` gives `StoredValue`.
- **05:** `ios/harness/ci.json` lists the test jobs that CI runs; `SideQuery.other` names
  `harness-window`, `harness-background`, `harness-front`, `harness-anchor`. Device parts that
  nobody has built throw `notOnThisDevice`, which makes a scenario `not run`.
- **06:** `World.serverAnswer(kind, key)` and `SearchPlaces.geoJSON(table)` for steps 36, 37 and
  257; `RequestLog.sentOrder` and `endOrder`; the stub's command `request <url>` takes one header.
- **14:** `latLon(worldPtX:…)` neither wraps nor clamps: call `clampToMap`. `transitions(from:to:)`
  also returns a change exactly at the day's start. A day can be empty (Apia, 2011-12-30).
- **15:** outside `towards` the horizon's bounds are −90° and 90°: join parallel ranges by the
  larger lower and the smaller upper bound. A trace asks for tiles in rounds (`want` for all, then
  `heights` for each), each tile once. `TerrainTiles` (TERR-2's stand-ins), `PixelGrid` and
  `DistanceBand.all` are internal to Core and may be used there.
- **17:** `tileAddress`, `isMapTile`, `TileTables` (documents the tables: `Regions` writes only
  `claims`, leaves `user_version` alone and never reuses a region id), `MapTiles.standIn(for:)`.
  Call `needChanged` when the camera rests, not on each move, then take a new `reader`: an old one
  answers `unavailable`. `setLimit` is called while the graph is built; until then 512 MiB applies.
- **18:** tokens, `Motion`, `PagesModel` and `SheetModel` in `SunshinePresentation/Look/`; every
  page is an `ElementPage`, `ScreenModel.pages` and `.sheet` are what the hosts draw;
  `ElementPartsButton` for a button whose parts have ids of their own; `Page.up`, `Page.depth`,
  `Router.isRestoring`, `Router.onShutDown`.
- **19:** `AppGraph.savedState()` reads the state without pausing the services. `local` is the file
  `Library/Application Support/Sunshine/local/local.plist`, not a second defaults suite. A
  background task that reports no steady progress is stopped by iOS (package 31).
- **42:** device parts of every row of D6.6; `HarnessReading` holds the agent's JSON readings.
  Language and the 12-hour clock are launch arguments and are lost at a start from the icon.
- **16:** `PlacesTables`, `RegionTables`, `RegionPlan.worldWidth`, `worldHeight`, `minimumMapZoom`,
  `collapsedWhitespace`, `searchWords`, `UnreadableAnswer`. After `Regions.remove` call
  `TileStore.release(region:)`. `Regions.all` counts tiles (15 ms for 31 000): count progress
  yourself. Check the zoom before `regionPlan`: nil means the 180° meridian only. `Places.matching`
  is merged and cut to 10; `answer` needs `mergeAndCap`.
- **07 to 10:** step definitions of 6.3 to 6.9. Step 260 reads `offlineMaps.regions.rows`, which
  stays filled while the page is closed (package 32). A point that something covers fails the step.
- **Clock.transition** (harness round h1): pages, sheets and the details move on it, the camera on
  `animate` (design D5.2).
- **11, 12:** step definitions of 6.10, 6.11 and 6.15. `Layout.countsOnMap` and `Pixels` serve other
  steps too.
- **20:** `OverlayGrid.parts(_:)` and `OverlayCells(_:parts:)` split a grid over threads. `reuse`
  computes unknown cells again: pass the old cells when the network returns. `computeOverlay` asks
  for its tiles in 3 to 6 rounds and holds them all (1 MiB each): on an iPad at zoom 11 compute the
  parts in turn. Without a horizon the periods are unknown.
- **22:** `MapTiles` has `setVisible`, not `needChanged`. A layer over the map (27 to 29) implements
  `place(in: MapFrame)` in its model, which the scene calls each frame, adds a `MapMark` in
  `MapView` and is left out of the generic list in `MapScreen.swift`. `CameraState.isPlaced`,
  `destination`, `isInMotion`. The skeleton's `ScrollView` still lies over the map: 26 removes it.
- **h1:** `HostedApp.hostedTouch(_:_:in:)`, `hostedSavedState()`; `LocationState.dismissNotice()` and
  `NoticeModel.dismiss()` (POS-3's swipe; 29 builds on them). The app has no key commands yet.
- **13:** every step has a definition: run scenarios without `--allow-missing`. `#time-tape-strip`'s
  `steps` is `<ms since 1970> <state>`, comma-separated; `hour-labels` are joined by one space.
  Timing scenarios run through `run.mjs timing --rule <ID>`, not through `scenarios`.
- **21:** `Compute.threads`, `runParts`, `traceHorizon` (parallel); `Works.last`, `forget()`;
  `PointAltitude.rested(at:)`, which 27 calls from `PointEngine.rested` (else NETW-8's retry at a new
  location is missing). `ElevationStore.read(_:for:then:)` reads without blocking a thread.
- **23:** the `Start at` note follows `LocationState.isAccessMissing`, choosing `My location` calls
  `startAtChosen()` (29); `Clear browsed tiles` follows `RegionsState.isDownloading` (31, 32). The
  package that fills these in adds the tests.
- **24:** `AppState.sun` for 27's sun line; `Selection.currentYear`, `lastStep`, `zone`,
  `stepMinutes`; `TapeModel` and `TapeMetrics`. The strip, the badge and the headline are 27's.
- **26:** the generic list of `MapScreen` is gone: a layer shows only through `MapView`. A floating
  element is measured at the width that `chromeLayout` gives it (`ChromePlace`); 28 uses
  `ChromeCard` for the status card, 30 draws only `lines` rows, 33 calls
  `AttributionModel.collapse()` on a return. The docked panel keeps `panelInset` free below.
- **25:** `Connectivity.isOnline` can be false while the system's path is up: two silent servers, or a
  request that finds no connection, count as offline, and in front one map tile every 4 s asks for the
  return. In the background nothing asks: a downloader keeps its own retries, and any server's answer
  restores online. `SearchState.onChange`.
- **27:** a whole `AppGraph` over `FakePlatform()` without threads needs `.withStatedHorizon()`
  (`StatedHorizon.swift`, in the tests of `SunshinePresentation` and `SunshineApp`) or `threads:`;
  without it the trace waits for a tile on the test's own thread and the test hangs.
  `PointEngine.state(of:)`, `select(day:at:)`, `version`.
- **28:** below map zoom 11 a whole-app test computes no overlay. `OverlayEngine.stepState(at:)`,
  `readySteps`, `lowestZoom`; the shown day and 4 more are always kept.
- **29, 30:** `LocationState.onChange`; `Agreement.cells`; `DebugBoxModel.rows(in:)`. Queued parts of
  `runParts` count as busy: do not wait for tiles on the background lane with them.
- **h2:** the driver must compile with Xcode's Swift 6.3 too (`/opt/swift-6.3.3` on the generation's
  machine): Linux's 6.4.4 accepts more.
- **31, 32, 33:** the downloader takes map tiles first and elevation ahead of failing ones; a return
  restores an open date or clock dialog with its pick, and collapses the attribution card.
- **34, on Linux:** a tile that a region and the map need at once is requested once. `run.mjs timing`
  measures; run it with nothing else on the machine.
- **Locks:** a closure in a `Mutex` or `Guarded` lies in a struct, never bare or in a tuple (the
  timing run crashed on it).
- **The simulator:** what it showed so far, and how to start a round: `ios-simulator-rounds.md` and
  the section of iOS in `progress.md`, both in `docs/generation/`.

## Files

- You change only the files your brief says you own. Where a file exists as a stub, keep its
  names and signatures (D4, D5, D6.2) and replace the bodies.
- You need a change in a file you do not own: do not make it. If your work cannot be shown
  without it, make the smallest change, and name the file and the reason first in your
  delivery. Never touch `AppGraph.swift`, `SunshinePlatform/**`, `Devices/Device.swift`,
  `Side/**`, `TestIDs.swift`, `.github/workflows/ci.yml` or `scripts/verify-local.sh` unless
  your brief gives them to you.
- An interface of D4, D5 or D6.2 that does not work: keep it, add what you need as a new member
  with a default, and report it. The spec decides what a signature leaves open.
- The seam (D5): time, timers, threads, network, storage, location, background work and the
  device's state come from `Platform` only, and nothing of the app lives outside `AppGraph`
  (D3): no `static var`, no global, no singleton. `node ios/scripts/run.mjs style` fails
  otherwise.
- Every element with a test id of STEPS 10.2 is an `Element` with that `TestID`; every readable
  state of 10.3 is an entry of its `states`. A view shows an element only through the
  primitives of `Look/`, which set the identifier, label, value and traits.
- A file under `ios/` that the product owner should review (a step definition, the case runner,
  the report writer, a test configuration, a pin) needs its row in
  `docs/trust-critical-files.md`; `node tools/checks/trust.mjs --check` tells you. If the file
  is not yours to change, report the missing row.

## Tests

- Code comes with its unit tests, in Swift Testing, under `ios/Tests/<Module>Tests/`. Apple
  code gets XCTests under `ios/Apple/Tests/` only where your brief says so.
- Run the scenarios of your rules on the model device, not the whole suite:
  `node ios/scripts/run.mjs scenarios --rule <ID>` or `--name "<scenario>"`. A scenario that
  fails because of the spec, because a package of a later wave is missing, or because it needs
  the simulator stays red or `not run`: say which and why. Never change a scenario, a step
  definition's meaning, a tolerance or an expected value to make one pass. A defect you find in
  a step definition or in the harness: fix it only if your brief owns the file; else report it
  with the scenario and the evidence.
- **This machine has no macOS, no Xcode and no simulator. Never try to install or emulate
  one.** The macOS commands of `run.mjs` say so and exit with 3.
- Builds: only through `node ios/scripts/run.mjs …` (it sets `--jobs 2`, the build folder and
  the logs). One build at a time in a worktree. The first build in a new worktree compiles
  libwebp and takes about a minute; later ones seconds. No command you wait on takes longer
  than 5 min: run longer ones in the background, write their output to a file, and poll.
- Timing on this machine is a reading, not a verdict (D10): four packages share four cores.

## Checks before you deliver

Run these, then again on a fresh clone of your branch in a temporary directory
(`pnpm install --frozen-lockfile` at the root first):

1. `node ios/scripts/run.mjs style`
2. `node ios/scripts/run.mjs unit` (or `--module` for each module you touched, if the whole
   takes over 5 min)
3. `node ios/scripts/run.mjs build`
4. `./scripts/verify-local.sh --quick`
5. the checks of your brief.

## Delivery

As `docs/generation/helper-rules.md` says, in at most 400 words: the branch and commit; what
you did; the results of the checks, with the numbers of passed and failed tests, as observed;
then, each only if there is something to say:

- **Apple files that nobody has compiled**, by path, and what to look at first when CI fails;
- files you changed that you do not own, and why;
- additions to an interface of D4, D5 or D6.2;
- decisions a user could notice (GEN-3), one line each: what, which rule, why;
- gaps or contradictions of the spec or of `openspec/STEPS.md`, with the reading you took; a
  step you had to add (STEPS 7.5);
- steps or behaviour that you modelled because the simulator cannot perform them (GEN-19), one
  line each;
- scenarios of your rules that still fail or did not run, each with its reason and the package
  or the device it waits for.
