# Design of stages 2 and 3

This document details stages 2 and 3 of `design.md` (D3, D4, D5, D9) and names what it would
change in the overall design. It rests on a survey of `android/harness/` and of the spike of
stage 1 (2026-12-19). Nothing here was run: every claim about the platform that the spike did not
prove is listed under "Risks" with the step that checks it.

## 1. What the survey found

| What the harness touches in the app's process | Where | How often |
| --- | --- | --- |
| `SemanticsNode` members: `id`, `parent`, `children`, `root`, `config`, `size`, `positionOnScreen`, `positionInWindow`, `positionInRoot`, `boundsInWindow`, `touchBoundsInRoot`, `layoutInfo` (`isPlaced`, `viewConfiguration.minimumTouchTargetSize`, `coordinates`), `isTransparent` (reflection) | `ui/Tree`, `A11y`, `Boxes`, `Controls`, `Find`, `Fonts`, `MapRead`, `Text`; `steps/Base`, `Controls`, `Elements`, `Layout` | about 100 sites in 12 files |
| 21 keys of `SemanticsProperties` (`TestTag`, `Text`, `EditableText`, `Role`, `Selected`, `Focused`, `ToggleableState`, `ProgressBarRangeInfo`, both `ScrollAxisRange`s, `ContentDescription`, `StateDescription`, `LiveRegion`, `CollectionInfo`, and nine that are only present or absent) | the same files | about 110 sites |
| 12 keys of `SunshineSemantics` (strings, `Long`, `Double`, `List<String>`, `List<TapeStep>`) | `ui/MapRead`, `Symbols`, steps | about 60 sites |
| 9 semantics actions; the lambda is called for `ScrollBy`, `ScrollToIndex`, `RequestFocus`, `OnClick`, `SetProgress`, `SetText`, `GetTextLayoutResult`; the others are only tested for presence or read for their labels (`CustomActions`) | `Find`, `Controls`, `Fonts`, `Text`, `steps/Elements`, `Layout` | about 15 calls |
| `TextLayoutResult`: line count, tops, bottoms, lefts, rights, starts, ends, ellipsis, `getLineForOffset`, `size`, the laid-out text, font sizes of the style and of spans; and the whole `layoutInput` to lay the text out again in the bundled font files | `Text`, `Fonts`, `steps/Layout` | 3 files |
| Compose's test rule: `onAllNodes(isRoot())` for the roots, `performTouchInput` (`click`, `down`, `moveTo`, `updatePointerTo`, `move`, `up`, `advanceEventTime`), `mainClock` | `Tree` (1), `Find` (1), `Controls` (1), `Gestures` (1), `ScenarioRun.passT`/`frame`, `Idle.composeBusy` | 6 sites |
| The activity and its views: the roots behind a platform window, key events and the back into a decor view, a touch for the screen reader, the window's frame, the focused view, the keep-screen-on flag, the locale, the orientation, the insets | `Tree`, `Controls` (lines 272 to 545), `Boxes`, `steps/Layout`, `Map`, `Elements`, `Device`; `EmuScreen` | about 25 sites |
| The app's graph: the camera, the overlay opacity, the router's page, the regions' state, reduced motion, the overrides (written), `works.start` and `rebuildGraph` (timing) | `Gestures`, `MapRead`, `steps/Map`, `Storage`, `Terrain`, `ui/Timing`, `app/Frames` | 9 sites |
| The app's private files through `StoredFormats(context, …)`: tiles, saved answers, the places' database, the preferences | `steps/Storage` (11 sites), `steps/Base`, `FaultyStorage` | about 15 sites |
| A frame shot on the main thread right after a frame, judged there (step 239) | `app/Frames.judge`, `MapRead.judgeFrame`, `EmuScreen.frameShot` | 1 path |
| Activity lifecycle callbacks registered on the application (launches, new processes; the horizons' overrides before each activity) | `app/Frames`, `world/Horizons` | 2 |

Two findings shape the design:

- `UiSource` alone does not free the runner from the app's process. `ScenarioRun`, `Idle`,
  `StepContext` and `Device` also hold a `ComposeTestRule`, a `HarnessApplication`, an activity and
  "run this block on the app's main thread". Stage 2 has to cut all of them, or stage 3 cannot
  compile a runner for the driver.
- Today's `Node` is half live: its `config` is the one read when the node was fetched, its bounds
  and children are read when asked. No code documents which it relies on.

## 2. Changes to the overall design

Each is a recommendation with its reason; the stages below assume them.

| # | Change | Why |
| --- | --- | --- |
| O1 | **Stage 2 cuts the whole of the app's side, not only the reads of the user interface.** One interface `AppSide` with four parts: `ui` (D4's `UiSource`), `time` (T, frames, the app's part of idle), `probe` (the named reads of the graph and of the activity), `store` (the private files). `Device` loses `process.app`, `process.activity`, `main.run` and `radio.connectivity(app, …)`; `StepContext.compose` goes. | Without it the driver's runner needs a second `ScenarioRun`; with it the driver gets the same `ScenarioRun`, `Idle`, `Advance` and steps, which is what "one copy of every check" means. |
| O2 | **D5: one queue of S, in the driver.** The app's timers are entries of the driver's `SimulatedClock`; their action is a call to the agent. D5's two queues merged by "the agent's first due time" go. | STEPS.md 5.4 orders everything due at one instant by the order of scheduling. Two queues lose that order between an app's timer and a server's answer at the same instant, and every idle read would need the agent's queue. With one queue `Advance`, `Idle`, `Servers` and `Servers.Yield` stay as they are. |
| O3 | **S travels with every call that lets the app run**; there is no separate push that could be late. | The agent's copy of S can never be older than the event that it handles. |
| O4 | **Checks that must run between two frames run in the agent**, over its own `LocalUiSource`, and send their verdict (step 239). No frame shot crosses the process for them. | A shot per frame is about 10 MB; the judgement is 40 lines of shared code that already reads only `ui/`. |
| O5 | **A loopback mode on the JVM**: `RemoteAppSide` and the remote seam talk to the agent's code in the same process, every message through a real `Parcel`. The whole JVM suite runs in it. Stage 3 is split: 3a (loopback green on the JVM), 3b (the driver on the emulator). | The generation's machine has no emulator. Without loopback every error of the codec, of staleness, of batching and of error mapping costs a CI round of 30 minutes. |
| O6 | **The private files are served by a provider of the agent build in a process of its own** (`android:process=":store"`) while the app's main process is not running, and by the main process while it runs. D3's "the agent serves the app's private files" covers only a running app. | A `GIVEN` writes tiles before the first launch; a `THEN` reads them after step 58. Starting the main process for that would be a start of the app that the scenario did not ask for. |
| O7 | **The attach returns the start state** (S, connectivity, storage conditions, horizons, the self-test's stage), and **the provider answers "no scenario" at once** when no run is in progress. | Whoever starts the process, the app never runs a moment on defaults. A `ContentProvider.call` starts the driver's process when it is not running; without this answer the agent would wait 30 s on an empty driver. |
| O8 | **`Rpc` carries failures as data** with a kind (app, step, harness) and the remote stack, not `Parcel.writeException`; calls have a watchdog. | `writeException` keeps only a few exception types and no stack; STEPS.md 4.7 needs "the app ended" told apart from a failed step and from a broken harness. |
| O9 | **The roots come from `android.view.inspector.WindowInspector.getGlobalWindowViews()`** (public, API 29, the app's `minSdk`), not from `WindowManagerGlobal.mViews` with `hidden_api_policy 1`. | The agent build should run under the platform's default policy: a global setting that the driver must set before the platform starts the app by itself is one more way to differ from a real device. |
| O10 | **D9: the stub's activity is swapped by an `AppComponentFactory`** of the agent build, the equivalent of `newActivity`. | It keeps the manifest's `MainActivity`, its task and its launcher intent, so the lifecycle's self-tests act on the real component. |
| O11 | **Stage 3 keeps WorkManager's test mode in the agent** (on the harness's executor, counted by `Busy`); the real job scheduler comes with D6 in stage 4, still on an executor that `Busy` counts. | Stage 3 proves the transport on a capability without lifecycle; mixing in the job scheduler would hide which part failed. |

D1, D2, D6, D7, D8 and D10 stand as written.

## 3. Stage 2: `AppSide` and `LocalAppSide`

### S2-D1. The interfaces

They live in `android/harness/src/main/kotlin/sunshine/harness/side/`. The harness module keeps
its dependency on `compose-ui` (the keys and value types are used as types); it loses its use of
`compose-ui-test` outside `side/local/`.

```kotlin
/** Everything that the harness reads or does inside the app's process. */
interface AppSide {
    val ui: UiSource
    val time: AppTime
    val probe: AppProbe
    val store: AppStore
}

interface UiSource {
    /** Counts up whenever the app may have changed: an action, input, a frame, an advance, an event of S. */
    val generation: Long
    /** The app's windows that Compose draws, in the order of their creation (today's window index). */
    fun windows(): List<UiWindow>
    /** True when the activity is on the screen behind a window of the platform (Tree.behindPlatform). */
    fun behindPlatform(): Boolean
    /** The node's text layout, reduced; null when it has none. Fetched for all text nodes of a generation at once. */
    fun textLayout(node: UiNode): UiTextLayout?
    /** The node's text laid out again in [fonts] and drawn black on nothing: alpha per pixel (Fonts.render). */
    fun renderText(node: UiNode, fonts: List<FontRef>): Coverage
    /** Calls the node's semantics action on the main thread; false when the action refuses. */
    fun perform(node: UiNode, action: UiAction): Boolean
    /** Touch events into [window], in order; before each, T passes by its `afterMs`. Positions on the screen in px. */
    fun touch(window: Int, steps: List<TouchStep>)
    /** A key press and release into the top window (Controls.deliver). */
    fun key(key: UiKey)
    /** The back, as the platform routes it (Controls lines 300 to 450, moved unchanged). */
    fun back(): BackResult
    /** A touch as the screen reader's double tap sends it (Controls line 487). */
    fun readerTap(window: Int, at: Offset)
    /** Takes the focus from the focused view (steps/Layout line 723). */
    fun clearViewFocus()
    /** A copy of the app's window right after the frame just drawn, placed on the screen (EmuScreen.frameShot). */
    fun frameShot(): Bitmap
}

class UiWindow(val index: Int, val root: UiNode, val originPx: Offset, val sizePx: IntSize,
               val framePx: Rect, val insetsPx: Device.InsetsPx, val isActivity: Boolean)

interface UiNode {
    val window: Int
    val semanticsId: Int
    val parent: UiNode?
    val children: List<UiNode>
    fun <T> get(key: SemanticsPropertyKey<T>): T?      // for an action key: its label, the lambda is null
    fun has(key: SemanticsPropertyKey<*>): Boolean
    /** Every entry as name and text, for Tree.describe. */
    val entries: List<Pair<String, String>>
    val sizePx: IntSize
    val positionOnScreen: Offset
    val positionInWindow: Offset
    val positionInRoot: Offset
    val boundsInWindow: Rect
    val touchBoundsInRoot: Rect
    val placed: Boolean                 // layoutInfo and every parent isPlaced
    val transparent: Boolean            // Compose's isTransparent
    val minTouchTargetPx: Size          // layoutInfo.viewConfiguration.minimumTouchTargetSize
    val mergesDescendants: Boolean
    val clearsSemantics: Boolean
    /** Where the node's inner layout begins, relative to the node (Fonts.textOrigin). */
    val innerOffset: Offset
}

sealed interface UiAction {
    data object Click : UiAction
    data object LongClick : UiAction
    data object RequestFocus : UiAction
    data class ScrollBy(val dx: Float, val dy: Float) : UiAction
    data class ScrollToIndex(val index: Int) : UiAction
    data class SetProgress(val value: Float) : UiAction
    data class SetText(val text: String) : UiAction
    data class Custom(val label: String) : UiAction
}

/** One touch event; before it, T passes by [afterMs] (0 for events at one instant). */
data class TouchStep(val afterMs: Long, val event: TouchEvent)
sealed interface TouchEvent {
    data class Down(val pointer: Int, val at: Offset) : TouchEvent
    data class Move(val to: Map<Int, Offset>) : TouchEvent        // updatePointerTo for each, then one move
    data class Up(val pointer: Int) : TouchEvent
    data class Click(val at: Offset) : TouchEvent                 // Compose's click: down, its default pause, up
    data class Hold(val ms: Long) : TouchEvent                    // advanceEventTime
}

class UiTextLayout(val text: String, val sizePx: IntSize, val lines: List<Line>, val fontSizesPx: List<Float>) {
    class Line(val start: Int, val end: Int, val visibleEnd: Int,
               val top: Float, val bottom: Float, val left: Float, val right: Float, val ellipsized: Boolean)
    fun lineForOffset(offset: Int): Int
}

interface AppTime {
    val tMs: Long
    /** T passes by [ms]: Compose's clock and the platform's own (ScenarioRun.passT). */
    fun passT(ms: Long)
    /**
     * Runs what the app can do without S moving (the main thread's due messages, Compose's frames
     * on T) for at most [budgetMs] of real time, then reads the app's part of idle.
     */
    fun settle(budgetMs: Long): AppReading
    /** Reads without running anything (Idle.read, for the message of a step over its limit). */
    fun read(): AppReading
    /** Waits until the app's work in progress changes from [changes], at most [ms]. */
    fun awaitChange(changes: Long, ms: Long)
    /** One frame to the motions of the harness's ambient (the location button's pulse). */
    fun tickAmbient(frameTimeNanos: Long)
}

/** The app's part of Idle.Reading: everything but `timerDue`, which the driver reads from its own queue. */
data class AppReading(val busy: Int, val labels: List<String>, val waiting: List<String>, val changes: Long,
                      val compose: Boolean, val looperIdle: Boolean, val platform: String?,
                      val generation: Long, val reportsSent: Long)

interface AppProbe {
    val state: ProcessState                       // running, inFront, activity present, finishing, started
    fun camera(): Camera?                         // graph.camera.camera.value
    fun overlayOpacityPercent(): Int
    fun page(): Page?                             // without building the graph
    fun regions(): RegionsReading                 // what steps/Storage line 526 reads of graph.regionsState
    fun reducedMotion(): Boolean
    fun keepsScreenOn(): Boolean
    fun locale(): Locale
    fun landscape(): Boolean
    fun touchExploration(): Boolean
    fun placeholders(): Map<String, String>       // RequestChecks.placeholders
    fun applyHorizons(horizons: HorizonsData)     // into graph.overrides of a running app
    fun work(request: WorkRequest): WorkResult    // the timing steps' starter; LocalAppSide only until change 7
    /** Launches, creations and new processes since [from], as app/Frames records them. */
    fun starts(from: Int): List<Frames.Start>
}

interface AppStore {
    /** One operation of StoredFormats by name, with its arguments as data; the result as data. */
    fun <R> run(op: StoreOp<R>): R
    fun files(): List<StoredFile>                 // Device.Files.appFiles
}
```

`StoreOp` is a sealed family with one class per function of `StoredFormats` that the steps call
(`SaveAnswers`, `WriteTile`, `TileBytes`, `PlaceCount`, `AnswerTexts`, `CommitPreferences`, …). Each
holds only data and has `fun apply(context: Context): R`, which is today's call. `LocalAppSide`
applies it to the application; the remote side sends it (section 4, R9).

Alternatives considered:
- **Only `UiSource`, as D4 says.** `ScenarioRun` and `Idle` would still name the test rule and the
  application; the driver would need copies of both. Rejected (O1).
- **A generic "evaluate this in the app" call for the graph** (a name and a lambda registry). It
  hides which state of the app the harness depends on. A closed list of fourteen named reads is
  reviewable, and a boundary check can hold it closed.
- **Nodes without Compose's key types** (strings and `Any`). It would rewrite about 170 call sites
  and lose the types. The keys stay; only the values are copied.

### S2-D2. The node model: a node is a reading

A `UiNode` is valid for one **generation**: from the idle point at which it was read until the
next action, input, frame, event of S or advance. This is the contract for both implementations:

- `LocalUiSource` wraps Compose's `SemanticsNode` (`LocalNode`), reads as today and so changes no
  behaviour. Its `generation` counts the same events. With the system property
  `sunshine.ui.strict=true` a `LocalNode` read after its generation ended throws
  `StaleNode(node, readAt, now)`. The JVM suite runs once in strict mode in the last step of stage
  2, and every holder of a node across an action is changed to find its node again (`Find.tap`
  already does, with `refind`).
- `RemoteUiSource` (stage 3) always throws `StaleNode`.

Alternative: stale nodes that look themselves up again by window and id. It would copy today's
half-live behaviour, which nobody specified, and a node that is gone would read as its old self.
A loud failure in a mode that the JVM can run is cheaper than a silent difference between the
two runners.

`Node` in `ui/Tree.kt` stays the element type of the harness. Its field `sn: SemanticsNode`
becomes `ui: UiNode`; it gains `parent` and `semanticsId`, so that the walks in `steps/` read
`node.parent` instead of `node.sn.parent`. `A11y.merged` returns the unmerged nodes that merge
into one (`List<UiNode>`), computed from `mergesDescendants` and `clearsSemantics` as today.

### S2-D3. How values are copied (used from stage 3, written in stage 2)

`side/codec/SemanticsCodec.kt` holds one entry per key that the harness reads: the key, a writer
to a `Parcel` and a reader. Keys are matched by their names.

| Keys | Copied as | Rebuilt as |
| --- | --- | --- |
| `TestTag`, `StateDescription`, the app's `Style`, `Fill`, `State`, `Age`, `Symbol`, `Icon`, `SymbolSet` | string | the same |
| `ContentDescription`, `HourLabels` | list of strings | the same |
| `NeedleTime`; `Azimuth`, `Length`; `Selected`, `Focused` | long; double; boolean | the same |
| `Steps` | pairs of long and string | `List<TapeStep>` |
| `Text`, `EditableText` | the text only | `AnnotatedString` without spans (no reader uses spans from semantics; `Fonts` reads them from the layout, S2-D4) |
| `Role`, `LiveRegion`, `ToggleableState` | the name | the constant |
| `ProgressBarRangeInfo`, `CollectionInfo` | their numbers | the same class |
| both `ScrollAxisRange`s | value, maximum, reverse | a `ScrollAxisRange` whose lambdas return the copied numbers |
| `Heading`, `Disabled`, `IsDialog`, `SelectableGroup`, `HideFromAccessibility`, `InvisibleToUser`, `LinkTestMarker` | presence | `Unit` |
| every action | presence and label | `AccessibilityAction(label, null)`; `CustomActions` as labels |
| any other key | its name and `toString()` | only in `entries`; `get` of it throws `NoCodec(key)` |

A JVM test encodes and decodes every node of every stage of the self-test and compares all
entries; a second test fails when `ui/` or `steps/` names a key without a codec (it reads the
sources, as `check-boundaries.mjs` does).

### S2-D4. Text

`Text`, `steps/Layout` and `Fonts.smallestSizePt` read `UiTextLayout` (S2-D1); `getLineForOffset`
is computed from the lines' starts. The second layout in the bundled font files needs Compose's
whole `TextLayoutInput` (style, spans, constraints, density), which does not copy well. So it
stays where the layout is: `UiSource.renderText(node, fonts)` runs `Fonts.render` on the app's
side and returns the `Coverage` (width, height, one float per pixel). `FontRef` names a bundled
file as `Fonts.bundled()` lists it today. The comparison (`match`, `overlap`) stays in `Fonts`.

### S2-D5. Input

`LocalUiSource.touch` replays the steps on Compose's `performTouchInput` of the window's root,
with `run.passT(afterMs)` between them: the calls that `Find.tapAt`, `Controls.touch` and
`Gestures.inject` make today, in the same order. `Gestures` builds a whole stroke as a list and
sends it once; locally that is the same sequence of calls, remotely it is one Binder call instead
of two per move. `key`, `back`, `readerTap` and `clearViewFocus` are today's code of `Controls`
and `steps/Layout`, moved to `side/local/LocalInput.kt` without change. `Device.fingerDown()` is
called by the caller before `touch`, as today.

### S2-D6. Time, idle and the device

- `Idle.waitFor` keeps its loop. `main.drain()` and "a frame while Compose is busy" become
  `time.settle(0)` in the local implementation, which does exactly those two things once;
  `Idle.read` joins `time.read()` with `clock.hasDue()`. `ScenarioRun.passT` and `frame` call
  `time`. `Advance` is untouched.
- `Device.MainThread` leaves the interface: `drain`, `idle` and `pass` are parts of `AppTime`;
  `run(block)` exists only on the local device (`LocalDevice : Device` adds `app`, `activity`,
  `activityClass`, `main`). The JVM's and the emulator's devices implement `LocalDevice`;
  `LocalAppSide(device: LocalDevice, compose: ComposeTestRule)` is the only code that uses it.
- `Device.Screen.frameShot` goes to `UiSource.frameShot`; `insets` to `UiWindow`.
- `app/Frames` no longer registers callbacks itself: `LocalAppSide` does and answers
  `probe.starts(from)`; `Frames` reads them at each step's start and end. Its judgement of step 239
  goes through `AppSide`: `ui.onFrame` is not needed locally, since `LocalAppSide` calls
  `MapRead.judgeFrame` from the hook's listener as today. `MapRead`, `Pixels` and `Find` take a
  `UiHost` (the `AppSide`, the screen's size and density, `waitIdle`) instead of `ScenarioRun`, so
  that the agent can run them in stage 3 (O4). `ScenarioRun` implements `UiHost`.
- `world/Horizons.reach` moves behind `probe.applyHorizons` and `LocalAppSide`.

### S2-D7. The order of the commits

Every commit passes `node android/scripts/run.mjs style` and
`node android/scripts/run.mjs unit --modules harness,app`, and the JVM's report lists the same
scenarios with the same results as before the stage (`verify-jvm-report.mjs` plus a diff of the
two reports' results). CI's in-process emulator jobs run on the pushes marked "push".

| # | Commit | Check beyond the two above |
| --- | --- | --- |
| 1 | `side/` interfaces, `LocalUiSource`, `LocalNode`; `Tree` builds `Node` over `UiNode`; `Node.sn` stays as a deprecated accessor of `LocalNode` | no caller changed; compiles |
| 2 | Readers of bounds and entries: `Tree`, `Find` (reads), `Boxes`, `Symbols`, `Notes`, `Pixels`, `MapRead`, `Contrast` | `grep -c '\.sn\b'` falls in these files to 0 |
| 3 | `A11y` (merged nodes) and the walks in `steps/Base`, `Controls`, `Elements`, `Layout` | the same count, 0 in these files |
| 4 | `Text`, `Fonts`, `steps/Layout`: `UiTextLayout`, `renderText` | no import of `TextLayoutResult` outside `side/local/` |
| 5 | Actions: `Find.scrollIntoView`, `Controls`, `steps/Elements` line 752, `steps/Layout` line 731 through `perform` | no `.action` of a semantics action outside `side/local/`; **push** |
| 6 | Input: `Find.tapAt`, `Controls.touch`, `Gestures` (strokes as lists), keys, back, reader tap | no import of `androidx.compose.ui.test` in `ui/` or `steps/`; **push** |
| 7 | Time: `AppTime`, `Idle`, `ScenarioRun.passT`/`frame`; `Device.MainThread` split | `Idle` and `ScenarioRun` import no Compose |
| 8 | `AppProbe`, `AppStore` with `StoreOp`; `Frames`, `Horizons`, `Timing`, `steps/Storage`, `Terrain`, `Map` | no `.graph`, `process.app`, `process.activity` in `ui/`, `steps/`, `app/Frames`, `world/` |
| 9 | `LocalDevice`; `ScenarioRun(scenario, device, side, …)`; `StepContext.compose` removed; `UiHost` | `ScenarioRun` compiles against `Device` and `AppSide` only; **push** |
| 10 | `check-boundaries.mjs` gains the rule: outside `side/local/` and `stub/`, the harness imports no `androidx.compose.ui.test`, no `SemanticsNode`, no `ComposeTestRule`, no `sunshine.app.AppGraph`, no `HarnessApplication`; `Node.sn` removed; the codec and its two tests; one JVM run with `sunshine.ui.strict=true` and its fixes | the boundary check's own tests; strict run green; **push** |

Stage 2 adds no entry to `known-limits.json` and changes no expected value. A scenario that
changes its result in a commit stops the commit: the move is wrong, not the scenario.

### S2-D8. As built: where commits 1 to 3 differ from S2-D1 to S2-D7

- **The interfaces grow with their callers.** A member joins `UiSource` or `UiWindow` in the
  commit that moves its first caller onto it, so that no member has a placeholder
  implementation. After commit 3, `UiSource` has `windows()` and `behindPlatform()`, and
  `UiWindow` has `index` and `root`. `generation` comes with the strict mode in commit 10, and
  `AppSide` comes with commits 7 to 9. `UiNode` is complete, because commits 2 to 4 read all of
  it.
- **`UiNode.minTouchTargetPt`, not `minTouchTargetPx`.** It is Compose's `DpSize` as plain
  numbers. `Boxes.touch` multiplies it by the screen's density, as it did before. Converting it
  in `LocalNode` would need the node's own density, which is a second source for the same
  number.
- **`ScenarioRun.ui`.** Commit 1 gives `ScenarioRun` a `val ui: UiSource = LocalUiSource(device,
  compose)`, and `Tree` reads its windows through it. Commit 9 replaces it with `side.ui`.
- **`Node.contains`** compares the window's index and the `semanticsId`. Before, it compared
  the `semanticsId` and the identity of Compose's root. Within one reading, each window has one
  root, so the two tests agree.
- **`Controls.placed`** delegates to `LocalNode.placed`. `PlacedTest` still tests it through
  `Controls`. `Boxes.laidOutPx` and `Boxes.inScrolling` take a `UiNode`, and `BoxesScrollTest`
  wraps Compose's node in a `LocalNode`.
- **The count of `.sn` after commit 3.** The count is 0 in `Find`, `Boxes`, `Symbols`, `Notes`,
  `Pixels`, `MapRead`, `Contrast`, `A11y`, `steps/Base` and `steps/Controls`. Some uses remain:
  - `Tree.kt` keeps 2: the deprecated accessors `Node.sn` and `Tree.roots()` themselves (commit
    10).
  - `steps/Elements` and `steps/Layout` keep 1 each: the two action reads that commit 5 moves
    (`ScrollToIndex`, `RequestFocus`).
  - `Text` and `Fonts` keep theirs for commit 4.
  - `ui/Controls` keeps 20 for commits 5 and 6. The table names only its actions and input, but
    commit 5 must also move its reads: `placed(it.sn)`, `unclippedInWindow`, `scrollerAround`,
    `scrollerOf`, `refind`/`refindSn`, `dialogWindow(roots)` and the walk over the
    accessibility provider. `Gestures` still calls `Tree.roots()` twice (commit 6).

**Commits 4 to 6** differ from S2-D1 to S2-D7 as follows.

- **Text (commit 4).** `UiTextLayout` is as S2-D1 has it. `fontSizesPx` holds the font size of
  the style and of every span that sets one, and `Fonts.smallestSizePt` takes the smallest.
  `lineForOffset` is the last line that starts at or before the offset, which is Android's own
  rule. `textLayout` calls the semantics action on the main thread and reduces the result after
  it, as `Text` did. `Coverage` moves from `Fonts` to `side/`, because it crosses the seam.
  `renderText` finds the files by `FontRef.name` in `Fonts.bundled(device)`, which is now a
  companion function. It lists them again on each call and fetches the node's layout again.
  `Fonts.textOrigin` adds `UiNode.innerOffset`.
- **`UiAction` has three members (commit 5):** `RequestFocus`, `ScrollBy` and `ScrollToIndex`.
  The harness taps instead of clicking, so `Click`, `LongClick`, `SetProgress`, `SetText` and
  `Custom` have no caller. `perform` returns `Boolean?`, which is null when the node has no such
  action, so that the callers keep their own failures ("cannot scroll").
- **The screen reader's actions are a member of their own:**
  `accessibilityAction(node, A11yAction): A11yResult`. They go through the window's
  `AccessibilityNodeProvider` by label or by id, not through a semantics action. The result is
  `Done`, `NotOffered(offered)`, `Refused` or `NoProvider`, and `Controls` words the failures as
  before. The provider is that of the node's own window. Before, `Controls` took the view of the
  window at the node's index, read again; the two are the same view unless the windows change
  in between.
- **`UiWindow.isActivity`** joins as S2-D1 has it, and `dialogWindow` takes `List<UiWindow>`.
  `refindSn` is gone. `refind` (the same `semanticsId` and window) replaces its test of the
  same root, for the reason given for `Node.contains`. `Controls.placed(SemanticsNode)` stays
  for `PlacedTest` until commit 10.
- **Touch (commit 6).** `TouchEvent.Move` has a `delayMs`, Compose's `move(delayMillis)`.
  `Controls`' strokes advance the events' time a frame per move (`moveTo(p, FRAME_MS)`) without
  T moving, and `Gestures` moves with 0. A step at `afterMs` 0 is injected in the same
  `performTouchInput` as the step before it. So every group of events that one block injected
  before is still one block: a fling's last move and its release, the lift of two fingers, and
  `Controls`' whole stroke. `touch` reads the window's origin for each block. When the window
  is gone it fails with "the window … is gone", but the callers check first, in their own
  words. `LocalUiSource` takes `passT` as a function from `ScenarioRun` until `AppTime`
  (commit 7).
- **S2-D1's `readerTap` is `tapWindow(window, at, tapMs)`.** Its source, `Controls` line 487,
  is the tap outside a dialog, delivered to the decor view. It is not the screen reader's tap.
- **Not moved in commit 6:** `key`, `back` and `clearViewFocus`, and with them the typing, the
  keyboard and the window focus, which S2-D1 does not name. These are `Controls.type`,
  `replaceText`, `imeAction`, `connect`, `syncWindowFocus`, `keyboardShown`, `press` and
  `deliver`, `back` and its helpers, and the focus clearing in `steps/Layout`. They import
  nothing of `androidx.compose.ui.test`, so commit 6's check holds without them. But they read
  the activity's views, and they share helpers (`viewOf`, `topDecor`, `syncWindowFocus`,
  `imeShown`). So they move together, into `side/local/LocalInput.kt`, before commit 8, whose
  check (`process.activity` in `ui/`) catches them. Until then `Controls` keeps three calls of
  `Tree.roots()` (`rootCount`, `viewOf`, `topDecor`). Outside `side/local/`, `.sn` is left
  only in `Tree`'s deprecated accessor and in `Tree.roots()`.

**The input that commit 6 left, and commit 7**, differ from S2-D1 to S2-D7 as follows.

- **Typing, keys, back and the window focus** are `side/local/LocalInput.kt`, moved unchanged
  from `Controls` and `steps/Layout`, behind seven members of `UiSource`: `textInput(window)`,
  `syncWindowFocus()`, `keyboardShown()`, `key(code, meta)`, `back()`, `clearViewFocus()` and
  `locale(window)`. `textInput` returns a `TextInput` (`imeAction`, `commit`, `replaceAll`,
  `editorAction`): the field's input connection, held while the field keeps the focus, so that the
  typing between two characters still waits for idle and passes a frame of T on the harness's
  side. `syncWindowFocus` returns whether a window's focus changed, and `Controls` waits for idle
  then, as before. `back()` holds both the emulator's key and the JVM's model; `Controls` keeps
  the check that the app is in front and the wait for idle. `key` is S2-D1's `key(UiKey)` as the
  key code and meta state of `Controls.KEYS`. `locale(window)` is the window's own resources' locale,
  which the date and clock dialogs read; it is not `AppProbe.locale()`. After this commit
  `Controls` has no `Tree.roots()`, no view and no `process.activity`.
- **`AppTime` (commit 7)** has `passT`, `frame`, `settle()`, `composeBusy()`, `read()` and
  `awaitChange`. `settle()` takes no budget and returns whether it ran a frame: it is today's
  drain and today's "one frame while Compose has work", which `Idle` follows with `continue` as
  before. The budget and a reading from `settle` wait for stage 3, where the number of calls per
  loop is measured (R5). `AppReading` has no `generation` and no `reportsSent` yet (no caller).
  `tMs` and `tickAmbient` have no caller yet either. `LocalAppTime(device, compose, busy)` is built
  by `ScenarioRun`, which still takes the `ComposeTestRule` until commit 9, so commit 7's check
  holds for `Idle` only. `LocalUiSource` takes the `AppTime` instead of a function.
  `Idle.waitFor` still fires S's due timers with `device.main.run`; commit 9 needs an `AppSide`
  member for that (the local one runs on the main thread, the remote one is R4's queue).
- `run.appCode` now wraps `Idle`'s reading and its settle as a whole, so a throw in Compose's
  apply notifications ends the app (STEPS.md 4.7) instead of failing the harness.

**Commit 8** differs from S2-D1 to S2-D7 as follows.

- **`AppProbe` has the members that its callers need**, not S2-D1's list. `state` stays with
  `Device.AppProcess` (`running` and `inFront` are the device's facts; the driver reads them from
  the platform); `activity()` gives the rest (`finishing`, `isMain`). `reducedMotion()` and
  `work(request)` are not members: step 159 reads reduced motion from `run.platform` (the
  world's side), and the timing steps take `works()`, a `Timing.Starter`, as before
  (LocalAppSide only until change 7). New against S2-D1: `graphId()`, `watchCreations`, `regionStatusLines()`,
  `packageName()`, `fonts()`, `reachHorizons`, `rebuildGraph` and `endProcess` (the timing
  steps' cold start).
- **`app/Frames` names the graph by `graphId()`**, a number that changes when the graph is
  replaced, instead of a weak reference to the graph; "a new process" is the same test. Its
  watch of the activities is `watchCreations`, a callback across the seam; stage 3 turns it into
  events that the agent records with the hook's counts (R9).
- **`Horizons`' hook is `side/local/LocalHorizons`.** `Horizons` keeps only `claimReach()`, the
  "once per world"; `HorizonsTest` calls `LocalHorizons.reach` with the same assertions.
- **`StoreOp`** holds data and applies today's call: `SaveAnswers`, `WriteTile`, `TileBytes`,
  `PlaceCount`, `AnswerTexts`, `TileState` (the file's length or null, and the index's row),
  `NextRegionId`, `WriteRegion`, `CommitSettings` (the rows, turned into entries by the app's
  `SettingsFormat` inside the op; with `lastViewOnly` it first reads `start_at`, step 52) and
  `BreakSettings` (step 34). `AppStore` has no `files()` yet (no caller outside `Device.Files`).
- **`Boxes`' window frame** is `UiSource.activityFrame()` (px; `Boxes` converts to pt), since it
  reads the activity's views.
- `Fonts.bundled(context)` is a companion function used by `LocalUiSource` and `LocalAppProbe`;
  `Fonts.bundled()` goes through `probe.fonts()`. A `Bundled` carries a loader, so stage 3 sends
  names and bytes and the remote loader is the agent's (`renderText` already runs there).
- After commit 8, `ui/`, `steps/`, `app/Frames` and `world/` hold no `.graph`, `process.app` or
  `process.activity`. Left for commit 9: `device.main.run` in `ui/Fonts` (the text origin),
  `ui/Timing` (a work's start and cancel), `steps/Layout` (a range's value), `steps/Map` (step
  159, reduced motion from the platform) and `run/Advance` (S's timers), with
  `Idle`'s.

**Commit 9** differs from S2-D1 to S2-D7 as follows.

- **`LocalDevice` is in `side/local/`**, since it names `HarnessApplication`. It holds `main`
  (`LocalDevice.MainThread`, moved unchanged from `Device`) and `process: LocalDevice.Process`,
  which adds `activityClass`, `app` and `activity` to `Device.AppProcess`. `JvmDevice` and
  `EmuDevice` implement it. `Device.Radio.connectivity(app: HarnessApplication, …)` still names
  the application: it is the platform's build, which only `LocalAppSide` calls (commit 10's rule
  has to allow it or move it).
- **`AppSide` has `prepare(world, uncaught)` and `close()`** besides S2-D1's four parts. The
  platform's build moved unchanged from `ScenarioRun` into `LocalAppSide` (with `Busy` and the
  executor); the remote side's `prepare` is the start state of O7. `ScenarioRun` has no
  `platform` any more.
- **S's firing is `AppTime.firingS(block)`**: `Idle` and `Advance` fire due timers through it;
  the local one runs the block on the main thread, the remote one on the caller's thread (R4).
- **`UiNode.innerOffset` became `UiSource.innerOffset(node)`**, and step 134's scroll position is
  `UiSource.verticalScroll(node)`: both read Compose on the main thread.
- **`AppProbe.works()`** now looks up the self-test stub's stand-in and starts and cancels a work
  on the main thread; it fails the step when no platform is built, as `Timing` did.
  `AppProbe.reducedMotion()` joins (step 159), as S2-D1 had it.
- **`Suites.run` takes an `AppSide`**; the JVM's suites and `ScenarioOnDevice` build
  `LocalAppSide(device, compose)`. `StepContext.compose` is gone.
- After commit 9, `ScenarioRun` imports only `Device` and `side/` interfaces, and no
  `device.main`, `process.app` or `process.activity` remains outside `side/local/` and the two
  devices. Left for stage 3: `AppProbe.watchCreations` is a callback (it becomes events, R9) and
  `Fonts.Bundled` carries a loader (it becomes names and bytes).
- **One self-test message names another thread.** "an uncaught exception on a pool thread"
  reported `harness-work-1` at commit 8 and `harness-work-2` at commit 9 (3 runs each), and
  `harness-work-1` again with a log in `HarnessExecutor`. WorkManager's serial tasks alternate
  between the pool's two threads, and the stub's work goes to whichever is idle first: a race of
  real time, not a change of the app's behaviour. The self-test checks the failing step, and
  the feature's `# fails with` leaves the thread's number out.

**Commit 10** differs from S2-D2, S2-D3 and step 10 of S2-D7 as follows.

- **The rule** (`check-boundaries.mjs`, `APP_SIDE_ONLY`): in `harness/src/main/` outside
  `side/local/`, `stub/` and `app/`, no line names Compose's test API, `SemanticsNode`,
  `AppGraph` or `SunshineApplication`, `HarnessApplication` or `HarnessPlatform`,
  `ApplicationProvider`, or `side/local/`. `app/` is exempt as well as `stub/`: it is the
  harness's application and platform, which run in the app's process (`Frames` there names none
  of them). The rule reads code lines, so a fully qualified name in code counts as an import.
- **What moved for it.** The platform's connectivity is `LocalDevice.connectivity(app, tasks)`
  (the devices delegate to their radios); `Device.Radio` keeps only the switches. The graph
  sampler of step 175 is `side/local/LocalGraph.processes()`, set on the world's request log by
  `LocalAppSide.prepare` instead of `Rules`' constructor; its test moved from `RulesTest` to
  `LocalGraphTest` unchanged. `Controls.placed` is gone: `PlacedTest` tests `LocalNode.placed`.
  `Node.sn` and `Tree.roots()` are gone.
- **Strict mode** is the system property `sunshine.strict=true`, given by `run.mjs scenarios
  --strict` (and `selftest --strict`), not `sunshine.ui.strict`: every `sunshine.*` Gradle
  property reaches the test JVM under its own name, and run.mjs's options are single words.
  `Generations` (in `side/local/`) is shared by `LocalUiSource` and `LocalAppTime`; it ends at
  every action, accessibility action, touch, tap on a window, key, back, focus change, text
  commit, advance of T, frame and firing of S. A device's own events (rotation, process end) do
  not end it: they reach the app through `Device`, which knows no nodes; the remote side's
  snapshots will. A node's `window` and `semanticsId` stay readable when stale: they are the
  identity by which its holder finds it again. `UiSource` has no `generation` member: no caller
  needs it.
- **The strict runs are green**: `selftest --strict` passes its own check (every scenario
  passes or fails at its step with its sentence, as in the normal run) and `scenarios --strict` 977/977. The first strict run
  failed 11 self-test scenarios (`selftest-controls` steps 84 to 87, 89 to 91, 93 and 99,
  `selftest-elements` step 117) on holders that read a node after an action:
  - `LocalUiSource.syncWindowFocus` ended the generation also when no window's focus changed;
    it now ends it only when one did (nothing reached the app otherwise). `focus` finds its node
    again after a sync that ran, `connect` reads the field's window before the sync, and
    `replaceText` reads the known length before it.
  - Messages named their node after the action (`focus`, `connect`, `typeInto`,
    `replaceText`, `performAccessibility`, `scroll`, `scrollBy`, `scrollUntil`, `Find.tap`'s
    and `scrollIntoView`'s failures): each takes the node's name before the action, which is
    also the name the step was given.
  - Step 86 named the focused element to its step after the key: `press` now hands it over
    before the key (`press(key, target) { focused -> … }`).
  - `slide` reads the slider again after each touch through a `SliderRef` (name, window,
    semantics id, the id of its value text); a slider that is gone fails the step.
  - `scrollUntil` finds its node and scroller again at each try and after each scroll; one that
    is gone fails the step instead of reading the old one. Step 117 finds the list of months
    again before its second scroll.
  A device's own events (rotation, a process end) still end no generation (above).
- **The codec moved to stage 3a** (task 3.1 already names it). It copies values into the
  `Parcel` of `Rpc` v2 (3a.1), and its round trip over every node of the self-test is the
  loopback run of 3a.2; written alone in stage 2 it would have had neither its transport nor its
  test. The second test (a key that `ui/` or `steps/` reads without a codec) comes with it.

## 4. Stage 3: the remote side

### R1. The parts

```
driver process                                   app process (agent build)
ScenarioRun, Idle, Advance, steps, World, S      AgentApplication ── start state ──┐
RemoteAppSide ── IAgent (Rpc) ───────────────►   AgentCore ─ LocalAppSide over views, TestClock
WorldServer  ◄── IWorld (Rpc) ───────────────    RemotePlatform: RemoteClock, RemoteHttp, RemoteHook,
DriverDevice (UiAutomation, UI Automator)                        FaultyStorage, SimulatedConnectivity
                                                 process ":store": StoreProvider (R9)
```

`AgentCore`, `RemoteAppSide`, `WorldServer` and `RemotePlatform` live in
`harness/remote/`, so that the JVM can run them in loopback (O5). `:agent` holds only
`AgentApplication`, `TestClock`, the component factory and the providers; `:driver` the runner's
entry, `WorldProvider` and `DriverDevice`.

### R2. `Rpc`, second version

- One call stays (`call(method, Bundle): Bundle`); typed wrappers on both sides name the methods.
- The reply is `{ok: Bundle}` or `{error: {kind, class, message, stack}}`. `kind` is `APP` (thrown
  inside the agent's `appCode { }`; the driver throws `AppEnded`), `STEP` (a `StepFailed` of shared
  code, such as "the window 1 is gone"; thrown again as `StepFailed`) or `HARNESS` (anything else;
  "the harness failed", with the remote stack).
- Payloads over 256 KB (a snapshot, an answer's body, a coverage, a bitmap) travel as a
  `SharedMemory` region in the bundle; smaller ones inline. Binder's buffer of 1 MB is never neared.
- The driver links to the agent's death (`linkToDeath`). A `DeadObjectException` or the death
  notice is "the app's process ended": expected inside a window that a step opened
  (`expectEnd`, used by steps 58, 59, 61, 254, 26, 29, 209 in stage 4), else `AppEnded` (4.7).
- A watchdog thread guards every call of the step thread with the step's deadline (5.5). On expiry
  it asks a second Binder of the agent, served on a Binder thread, for the stacks of every thread
  and `Busy`'s labels, fails the step with them and kills the app's process, which frees the
  blocked call.

### R3. The threads and the ordering guarantees

D is the driver's step thread; M the app's main thread.

1. **Only D lets the app run and only D moves S.** Every call of D that runs code of the app
   (`fire`, `httpEvent`, `settle`, `touch`, `perform`, `key`, `connectivity`, …) carries the
   current S; the agent sets its copy before it runs anything (O3). S changes only between two
   such calls, so the app never sees S move under its feet.
2. **Calls of D into the agent are synchronous** and return after M has run the handler. The
   agent's handler posts to M and waits; M never waits for D.
3. **Calls of the app into the world are synchronous** (`schedule`, `cancel`, `httpStart`,
   `httpCancel`, `storageTook`, `stub`) and are served on the driver's Binder threads. A handler
   there touches only the world's own thread-safe state (`SimulatedClock`, `Servers`, the log) and
   never calls the agent. So there is no cycle: D waits for M, M waits for a Binder thread of the
   driver, which waits for nobody. The order of two calls of one app thread is the order in which
   it made them.
4. **Reports are one-way** (`report(kind, Bundle)`: the hook's calls, reads of kept tiles, frame
   verdicts). One-way calls to one Binder object arrive in the order sent. The agent counts what it
   sent; `AppReading.reportsSent` carries the count, and the driver is idle only when it has
   received as many (the barrier). A report that was sent survives the sender's death.
5. **Events of one instant** are fired by D one at a time, in the queue's order (due instant, then
   the order of scheduling, one sequence for the world's and the app's timers); after each, D
   waits for idle (`Servers.Yield`, unchanged). This is STEPS.md 5.4 as today's single process
   gives it.

### R4. S: one queue in the driver

```kotlin
/** The app's clock in the agent build. */
class RemoteClock(private val world: WorldClient) : Clock {
    @Volatile private var s: Long                       // set by the start state and by every call of D
    private val actions = ConcurrentHashMap<Long, () -> Unit>()
    override fun nowMs() = s
    override fun schedule(delayMs: Long, label: String, action: () -> Unit): Cancellable {
        val id = ids.incrementAndGet(); actions[id] = action
        world.schedule(id, delayMs, label)              // synchronous: the driver's queue has it on return
        return Cancellable { if (actions.remove(id) != null) world.cancel(id) }
    }
    fun fire(id: Long) { actions.remove(id)?.invoke() } // on M, called by AgentCore for D
}
```

In the driver `WorldServer.schedule` calls `world.clock.s.schedule(delayMs, "app: $label") {
agent.fire(id, s) }`. The driver's `SimulatedClock` is today's class. When the app's process ends,
the driver cancels the timers of that process (they carry its attach number): a timer of a dead
process must not fire into the next one. `Advance.to` and `Idle` read `nextDueMs`, `hasDue`,
`pending` from the local queue as today; the runaway limit of 100 000 instants is unchanged.

Cost: one Binder call per timer scheduled and one per cancellation. Alternative kept in reserve if
the measurement of step 3b.6 shows it matters: S and the sequence counter in a `SharedMemory`
region that both processes read and increment atomically, the app's timers in a local queue,
merged by (due, sequence). It gives the same order without calls, at the price of a second queue.

### R5. Idle across both processes

`Idle.waitFor` in the driver, with `time` remote:

```
loop:
  fail if the app ended unexpectedly
  r = time.settle(budget = 50 ms)          // one call: the agent drains M, runs Compose's frames on T
                                           // while it has work, reads; returns early when its part
                                           // is idle twice in a row with nothing changed
  if clock.hasDue():  fire one event (R3.5); continue
  if r is idle and reports received == r.reportsSent and no call of the app is being served:
       if the previous round was idle with the same r.changes and the same count of calls served: return
       remember r; continue
  if r.busy > 0: time.awaitChange(r.changes, 5 ms)
  check the step's deadline (5.5): on expiry NotIdle with r.describe() and the driver's part
```

Idle is then: the agent's part (`Busy` counts nothing, Compose has no pending work, M has no due
message, no motion of the platform) and the driver's part (no timer of S due, which includes the
servers' answers; every report received; no call of the app in service), read twice with nothing
changed between. "Nothing changed" is the agent's `changes` plus the driver's count of calls
served, since any work of the app that matters to the world shows as one of the two.

Frames run inside `settle` without a round trip each. That matches today's loop, which also runs
frames before it looks at due timers.

T: `passT(ms)` is a call that moves the agent's `TestClock` and the platform's own clock;
`Advance.to` is unchanged and makes, per slice, `passT`, the events at the instant, and the idle
wait. A later commit of stage 3b (R12) joins `passT` into `settle`.

### R6. The snapshot

`RemoteUiSource` holds one snapshot per generation. `AppReading.generation` comes with every
`settle`; the agent counts it up on every frame it ran, every layout pass, every call that ran
code of the app, and every change of its list of windows. A read of the tree with a cached
snapshot of the current generation costs no call, so consecutive `THEN` steps share one snapshot.

- Content: per window its index, origin, size, frame, insets, whether it is the activity's and
  resumed; per node the members of `UiNode` (S2-D1) and its entries through the codec (S2-D3).
  Written as a flat `Parcel` (not JSON): about 200 bytes per node; a map screen with 300 nodes is
  about 60 KB and 2 to 5 ms to build on the emulator (to be measured, R12).
- The roots are read from the views (`WindowInspector`, O9), the activity's first, dialogs and
  popups in the order of their creation, also while the activity is paused behind a window of the
  platform. `behindPlatform` is "there is a root and the activity is started but not resumed and
  has no window focus". The driver confirms it with UI Automator where a step acts on the platform's
  dialog (D6).
- Text layouts are not in the snapshot. The first `textLayout` of a generation fetches the layouts
  of all text nodes in one call and caches them.
- A node of an older generation throws `StaleNode` (S2-D2).

### R7. Actions and input in the agent

- `perform(window, semanticsId, action)`: the agent finds the live node in the window's
  `semanticsOwner`, calls the action's lambda on M inside `appCode`, and answers its boolean; a
  node that is gone answers a `STEP` failure "the element is gone".
- `touch(window, steps)`: the agent's `ViewTouch` builds `MotionEvent`s (pointer properties and
  coordinates per pointer, source touchscreen, `downTime` and `eventTime` in ms of T) and calls
  `dispatchTouchEvent` on the root's view on M; between steps it moves `TestClock` by `afterMs`.
  This is what Compose's own test input does under `performTouchInput`; the gesture detectors'
  timeouts run on the composition's clock, which is `TestClock`, and the velocity trackers read the
  events' times. `Click` and `Hold` use the same pauses as Compose's `click` and
  `advanceEventTime`.
- `key`, `back`, `readerTap`, `clearViewFocus`: `side/local/LocalInput.kt` of stage 2, run in the
  agent. Where today's back uses the instrumentation (`sendKeyDownUpSync`), `back()` answers
  `BackResult.NeedsPlatformKey` and the driver sends the key as the shell.
- The platform's own windows are not the agent's: the driver reads and taps them with UI Automator.

Alternative: every touch as the shell (`UiAutomation.injectInputEvent`). Its event times are real
time, so the double-tap window and flings would no longer run on T (STEPS.md 5.1). Rejected for
the app's windows.

### R8. The seam in the agent

`AgentApplication.createPlatform()` builds `HarnessPlatform` from the start state and the world's
Binder:

| Part | Agent build | Calls |
| --- | --- | --- |
| `clock` | `RemoteClock` (R4); the zone is the device's, which the driver sets as the shell | per timer |
| `http` | `RemoteHttp`: `start` stores `events` under an id and calls `world.httpStart(id, url, method, headers)`; `Servers.start` runs in the driver with a proxy `HttpEvents` whose calls are `agent.httpEvent(id, event, …, s)`, run on M, synchronous (R3.2); `cancel` is `world.httpCancel(id)` | 1 per request, 1 per event |
| `hook` | `RemoteHook`: every call is a report (R3.4) with the app's values as data (`Camera`, `DrawnTile`, `TileKey`, `Computation`, `PositionRequest` each get a writer and a reader beside the codec); the driver's `HarnessHook` records them unchanged | one-way |
| `storage` | `FaultyStorage` over a `StorageView` instead of `World`: the conditions, the armed ends and the removal failures are pushed by the driver when a step changes them and are in the start state; taking one is local, followed by `world.storageTook(what)`; a read of a kept tile is a report. An armed end writes the part, calls `world.storageCut(target)` and kills the process (stage 4) | rare |
| `connectivity` | `SimulatedConnectivity`; the driver's radio calls `agent.connectivity(online, metered, s)` | per change |
| `tasks`, `ambient`, `decoder`, `location`, `device` | as today, in the agent; `Busy` and the uncaught-exception handler are the agent's | none |
| `work` | WorkManager's test mode on `HarnessExecutor` (O11) | none |

`World.network` (what the servers see) stays in the driver and is set by the same step.

The start state (O7) is the bundle that `attach` returns: the world's Binder, S, the attach
number, connectivity, the storage view, the horizons, the self-test's stage, and whether this
start was expected. `AgentApplication.onCreate` applies it before `super.onCreate()`.
`Horizons.reach` becomes: the agent applies the start state's horizons before each `MainActivity`
is created; a step that sets horizons while the app runs calls `probe.applyHorizons`.

### R9. The graph and the private files

- **The graph**: `AppProbe` (S2-D1). Each member is one call whose answer is data; the agent runs
  the same code as `LocalAppSide` on M. `page()` and `starts()` come with the reply of `settle`
  when a scenario uses steps 235 to 242, so that `Frames` needs no extra call per step.
  `probe.work` (the timing steps, 6.16) throws `NotOnDriver("the timing steps")` remotely until
  change 7: no scenario of D8 uses them.
- **The files**: `AppStore.run(op)` sends the `StoreOp` as data. While the app's main process runs,
  the agent applies it there, on a pool thread, as today's in-process call does. While it does not
  run, the driver calls `content://com.sunshine.app.store` (`StoreProvider`,
  `android:process=":store"`, caller checked against the driver's uid and signature); the platform
  starts that small process, whose `AgentApplication.onCreate` sees its process name and does
  nothing but serve operations. The main process is not started. The driver ends the `:store`
  process after each batch (`am kill` cannot target one process; the provider answers a last call
  `exit` by ending itself), so that no second process of the app lingers when the scenario goes on.
- Reads that need no code of the app stay in the driver: the package's version and identity for
  `placeholders()` (the package manager), `Device.Installed`.

Alternative: `run-as` as the shell. The steps write SQLite databases and preferences through
`Context`; staging them in the driver and copying them in would need a second, different writer.

### R10. Errors (STEPS.md 4.7)

- **An exception of the app's code on any thread**: the agent's uncaught-exception handler sends
  `world.appThrew(thread, class, message, stack)` synchronously, then lets the process end as an
  app's does (no loop that keeps M alive, unlike `EmuDevice`: the process is real now). The driver
  queues it as today's `uncaught`; `throwIfAppEnded` throws `AppEnded` with the remote class,
  message and stack. An exception inside a call of D arrives as an `APP` failure (R2) and becomes
  the same `AppEnded`.
- **The process ends without a word** (a native crash, the platform's kill): the death notice
  outside an `expectEnd` window is `AppEnded("the app's process <pid> ended unexpectedly")`.
- **A start that nobody expected**: an `attach` while the driver expects no start is recorded as a
  fault of the world (`world.fault`), which fails the current step by 4.7's rule.
- **The step's limit** (5.5): the watchdog of R2; the message names what the agent was doing.
- **A failure of the harness** in either process is "the harness failed", never a failed check.

### R11. The self-test's stub (D9)

- `StubApp.current` is process state of the app, set by the start state's `stage`. The agent
  build's `AppComponentFactory` (`AgentComponentFactory : CoreComponentFactory`, declared with
  `tools:replace="android:appComponentFactory"`) returns `StubActivity` for `MainActivity`'s class
  name while a stage is set. The task, the intent and the manifest's entry stay `MainActivity`'s.
- A stage's file is data; both processes read it from the agent build's assets (the driver through
  `createPackageContext`) or from the start state.
- The stub's actions that use the app's platform (requests, timers, pool work) run in the app, as
  today. Its actions on the world (a server's plan, a release) and the eleven places where
  `StubApp` reads `world.` become `world.stub(action)` calls, carried out by a `StubWorld` in the
  driver; `Servers.override` is installed there from the stage's data.
- `stub/Observe.kt` and `StubLifecycle.kt` record what the stub's activity saw; they keep doing so
  in the app and show it in the stub's elements, which is how the self-test reads them.

### R12. The budget

Assumed costs on the emulator: 0.1 to 0.3 ms for a Binder round trip, about 1 ms for a call that
hops to M. `ScenarioRun.phasesMs` gains `rpc.calls`, `rpc.ms`, `snapshot.count`, `snapshot.bytes`
and `settle.count` per scenario, written to the measurement that `emulator-overhead` already
reads.

| What | Calls of D | Budget |
| --- | --- | --- |
| A check (`THEN`) after another check | 1 `settle`, 0 snapshots | 3 ms |
| A check after an action | 2 `settle`, 1 snapshot (60 KB) | 10 ms |
| A tap | `touch` (1), idle (2 to 4) | 10 ms plus σ |
| A stroke of 60 moves | `touch` (1) | 70 ms (60 frames in the agent) |
| The settle second σ (125 slices of 16 ms, then to the end) | first form: 3 per slice, about 375; joined form: 1 per slice, about 125 | first 0.5 s; joined 0.15 s |
| A request of the app | 1 `httpStart`, 2 to 3 events, 2 timer calls | 5 ms |
| A scenario of 15 steps, 6 of them with σ | joined form: about 1 000 calls | at most 1.5 s over the in-process run, and at most 20 % |

"Joined form": `settle(passT, s, budget)` passes T, sets S and settles in one call. It is a commit
of its own after the first green run (3b.6), with the measurement before and after. A further
form, in which the agent runs the slices between two due instants by itself and stops when the app
schedules a timer inside the span, is left to change 7's A/B: it saves calls but adds a second
place that moves S.

### R13. The steps of stage 3

**3a: on the JVM, in loopback.** Check for each: `unit --modules harness,app` green in the normal
mode, and the named run.

| # | Step | Check |
| --- | --- | --- |
| 3a.1 | `Rpc` v2 (R2) with a loopback transport that writes each call and reply through a `Parcel`; unit tests of the three kinds of failure and of a large payload | `node android/scripts/run.mjs unit --modules harness` |
| 3a.2 | `AgentCore` serving `ui` over a `UiSource` that it is given; `RemoteUiSource` with the snapshot, the generations and `StaleNode` | the self-test suite on the JVM with `-Dsunshine.side=loopback` |
| 3a.3 | `AppTime`, `AppProbe`, `AppStore` remote; errors (R10) | the whole JVM suite with `-Dsunshine.side=loopback`: the same results as the normal run |
| 3a.4 | The remote seam (R8): `RemoteClock`, `RemoteHttp`, `RemoteHook`, `StorageView`, `WorldServer`; the writers and readers of the hook's values | the whole JVM suite with `-Dsunshine.seam=loopback` too: the same results |
| 3a.5 | The view-based parts on Robolectric as far as it carries them: roots from the views, `ViewTouch` | the gesture and control scenarios in loopback with `-Dsunshine.touch=view`; what Robolectric cannot do is recorded and left to 3b.3 |

In loopback D is the JVM's main thread, so the transport calls the handlers directly; the thread
rules of R3 are proven only in 3b.

**3b: on the emulator.** Check for each: the driver's CI job on API 37 and 31.

| # | Step | Check |
| --- | --- | --- |
| 3b.1 | The attach with the start state; "no scenario" at once (O7); `WindowInspector` (O9) | the spike's test, extended: start state applied before the graph; an app started while no run is in progress ends within 1 s |
| 3b.2 | `DriverDevice`: the parts of `Emu*` that need no code of the app, moved to a source set that both runners compile; `ScenarioRun` over `RemoteAppSide` in `:driver`; one scenario a `am instrument`, the report part as `ScenarioOnDevice` writes it | three scenarios of `map-screen` without input pass |
| 3b.3 | `ViewTouch`, keys, back; `TestClock` as `AppTime` with the platform's clock | the gesture scenarios of `map-screen` pass; a double tap and a single tap are told apart within σ |
| 3b.4 | The seam on the device; the watchdog; the death link | the request scenarios of `map-screen`; a self-test stage whose tap throws fails its step as "the app ended unexpectedly" |
| 3b.5 | `StoreProvider` and the `:store` process (R9); the stub by the component factory (R11) | a `GIVEN` that stores a tile before the launch; the self-test suite without its lifecycle stages on the driver |
| 3b.6 | The whole capability `map-screen` on the driver; the counters of R12; then the joined form | green on both API levels; the budget met or the difference reported with its cause |

### Stage 3a as built

**3a.1** differs from R2 and S2-D3 as follows.

- **`Rpc` has two transports behind one `Endpoint`:** `Rpc.over(binder)` with `Rpc.Server` across
  processes, and `Rpc.loopback(handler)`, which runs the handler on the caller's thread and passes
  the call's bundle and the answer each through a `Parcel`. `Rpc.call(binder, …)` and
  `Rpc.Server { … }` of the spike keep their shape.
- **The failure's kind** is chosen on the answering side: `Rpc.AppThrew` (thrown by `Rpc.appCode { }`)
  is `APP`, `StepFailed` is `STEP`, anything else `HARNESS`. The caller throws `AppEnded` with the
  remote class, message and thread (`AppEnded` gained a constructor that takes the class's name, so
  its sentence is the same as in one process), `StepFailed` with the sentence, or
  `Rpc.HarnessFailed` with the remote stack, which `ScenarioRun` reports as "the harness failed".
- **Large payloads:** `Rpc.putBytes`/`getBytes` put bytes inline up to 256 KB and in a
  `SharedMemory` region above. Robolectric parcels the region; closing it needs
  `--add-exports=java.base/jdk.internal.access=ALL-UNNAMED`, which every test JVM now gets
  (`android/build.gradle.kts`). The unit test sends 3 MB both ways in loopback.
- **The watchdog and the death link** are not in 3a.1: in loopback the handler runs on the
  caller's thread, so nothing can be watched or die. They come with 3b.4, as R13's table has them.
- **The codec** (`side/codec/SemanticsCodec.kt`) has S2-D3's table by key name; every value that is an
  `AccessibilityAction` crosses as its presence and label whatever its key, so no list of actions
  has to be kept. Each entry also carries its text as the app's process wrote it, so the tree's
  description is the same on both sides. A copied custom action throws `NotCallable` when called.
- **The codec's tests:** a round trip of every form through a `Parcel`, a key without a codec
  (described, `has` true, `get` throws `NoCodec`), and a reading of `harness/src/main/` outside
  `side/local/`, `stub/` and `app/` in which each key named as `SemanticsProperties.X`,
  `SemanticsActions.X` or `SunshineSemantics.X` has a codec or is an action. The round trip over
  every node of the self-test is the loopback run of 3a.2.

**3a.2** differs from R1, R6 and S2-D3 as follows.

- **`AgentCore` is in `side/local/`**, not `remote/`: it runs in the app's process and writes
  Compose's own configuration through the codec (`LocalNode.sn.config`), which the boundary rule
  allows only there. `RemoteUiSource`, `RemoteNode`, the method names (`UiMethods`) and the wire
  format of the values (`Wire`) are in `remote/`.
- **`UiSource.generation()`** joins the interface: the local source answers its `Generations`, the
  remote one asks the agent. Until `AppTime` is remote (3a.3), the driver cannot learn of a frame,
  an advance or an event of S by itself, so every read of a `RemoteNode` asks the agent for the
  generation (one call per read in loopback). With 3a.3 the generation comes with every `settle`
  and every call that runs the app (R6), and the reads cost no call.
- **A node crosses as its window and id;** for each call that names a node, the agent finds the
  live node again in a fresh reading of that window and fails the step when it is gone (R7).
  `RemoteUiSource` checks the node's generation before it sends the call.
- **A text input** is kept in the agent under a number until the scenario ends; the driver's
  `TextInput` names it.
- **The codec keeps a text's links** (`LinkAnnotation.Url` and `Clickable`, by their ranges):
  S2-D3 assumed that no reader uses spans from semantics, but step 120's controls and the visible
  text read a link inside a line of text from its `LinkAnnotation` (`ui/A11y.kt`). The loopback
  self-test found it (step 120 named an empty control instead of `Licence`).
- **`Rpc` treats `AppEnded` as `APP`** as well as `Rpc.AppThrew`: in loopback the local source
  already turns the app's exception into `AppEnded`, and its sentence must come out unchanged.
- **`Sides.of(device, compose)`** builds the JVM suites' side: `LocalAppSide`, or with
  `sunshine.side=loopback` (`run.mjs selftest|scenarios --side loopback`) the same side with its
  `ui` replaced by `RemoteUiSource(Rpc.loopback(AgentCore(local.ui)))`. The emulator's runner
  stays local.
- **Check:** the self-test in loopback gives the same 564 results as the normal run (240 passed,
  324 failing as meant), each with the same failing step and message, apart from the pool
  thread's number (the race noted under commit 9).

**3a.3** differs from R5, R6, R9 and R10 as follows.

- **`RemoteAppSide`** (`remote/`) holds the agent's endpoint and builds `RemoteUiSource`,
  `RemoteAppTime`, `RemoteAppProbe` and `RemoteAppStore` over it. `AgentCore` takes the whole
  `AppSide` and answers `time.*`, `probe.*` and `store.*` besides `ui.*`. `Sides.of` builds
  `RemoteAppSide(Rpc.loopback(AgentCore(local)), local)` in loopback.
- **The generation comes with every answer**, not only with `settle`: `AgentCore` puts the
  generation after the call into each answer, and the endpoint (`Tracked`) keeps it. The
  generation changes only inside a call of the agent, so `RemoteUiSource.generation()` and the
  check of a node need no call. A call that fails leaves it unknown, and the next read asks.
- **Members that do not cross as data yet** are answered by the local side, and leave the
  generation unknown after they ran: `AppTime.firingS` (S's timers are the world's until the seam
  crosses, 3a.4), and `AppProbe.watchCreations` (a callback; events in 3b, R9), `fonts` (loaders;
  names and bytes in 3b), `applyHorizons`, `reachHorizons`, `rebuildGraph`, `endProcess` (the
  world's horizons and S; the start state of 3a.4 and 3b) and `works` (the timing steps;
  `NotOnDriver` on the driver until change 7). `prepare` and `close` stay local until 3a.4.
- **Errors (R10):** the members whose callers run them as the app's code (`camera`,
  `overlayOpacityPercent`, `regionStatusLines`, `reducedMotion`) run inside `Rpc.appCode` in the
  agent, so what they throw crosses as `APP` and arrives as the same `AppEnded`. The app's
  exceptions on its own threads still reach `prepare`'s handler locally; the remote handler
  (`world.appThrew`) comes with the seam.
- **`StoreOp`s cross as data** (`remote/StoreWire.kt`): each operation and its result by an
  explicit writer and reader, a place's feature as its JSON text. `StoreWireTest` covers each
  operation and result through a `Parcel`.
- **Check:** the JVM scenarios in loopback, 977/977 passed both after 3a.2 and after 3a.3, as in
  the normal run; the self-test in loopback, the same 564 results as the normal run (240 passed,
  324 failing as meant), apart from the pool thread's number.

**3a.4** (first part: S, HTTP, the hook and the storage's conditions) differs from R3, R4 and R8 as
follows.

- **The seam is `remote/Seam.kt`:** `WorldServer` (the world's handler of the app's calls),
  `AgentSeam` with `RemoteClock`, `RemoteHttp`, `RemoteHook` and `RemoteStorageView` (the app's
  side), and `HookWire` (the hook's values and the headers as data, tested by `HookWireTest`).
  `run.mjs selftest|scenarios --side loopback --seam loopback` turns it on (`sunshine.seam`); the
  seam needs the side in loopback, since S travels with the agent's calls.
- **S travels with every call of the driver** (O3): `Tracked` puts S into each call's arguments
  once the seam crosses, and `AgentCore` sets the app's copy before it runs anything. The start
  of a process takes S from the world (`world.attach`, the first member of O7's start state)
  before its platform is built; the rest of the start state comes with 3b.1.
- **The app's timers keep their own labels** in S's queue, not `app: <label>` as R4 has it: the
  messages of idle and of a runaway timer name them, and they must read as in one process.
- **A timer of a process that ended still fires** into that process's actions, as it does in one
  process today; R4's cancellation by attach number comes with the real process ends of stage 4.
- **`firingS` runs on the caller's thread** once the seam crosses: each action of the app is a
  call (`seam.fire`), and each event of a request too (`seam.httpEvent`); the agent runs both on
  the main thread inside `Rpc.appCode`, so an exception of the app arrives as the same `AppEnded`.
  The app's cancellation of a request reaches the servers even after its answer, as in one process.
- **The zone is read from the world on each `zone()`** (S keeps it there), and `refreshZone` is a
  call, since the harness also refreshes it at a launch (step 51). R8's "the device's zone, set by
  the driver" belongs to 3b.
- **The storage's conditions are calls**, not pushed: `full`, `takeEnd` (the armed end's action
  runs in the world on the writing thread through `world.storageCut`), `takeRemovalFailure`, and a
  kept tile's read with the app's S. `FaultyStorage` reads a `StorageView`; `WorldStorageView` is
  the world's own in one process. Pushing the conditions with the start state is 3b's measure (R12)
  if the calls cost too much.
- **The hook's reports are synchronous calls** in loopback (R3.4's one-way reports and their
  barrier need Binder: 3b.4). `HarnessPlatform.clock` is a `Clock`, no longer a `SimulatedClock`;
  the horizons' hook (`reachHorizons`) knows its scenario's process also by the platform it built.
- **Still in one process after the first part:** the connectivity (`agent.connectivity`), the
  app's uncaught exceptions (`world.appThrew`), the horizons of the start state (`applyHorizons`,
  `reachHorizons`), `close`, and the graph's rebuild and end. They are 3a.4's second part.

**3a.4** (second part) differs from R8 and R10 as follows.

- **The horizons are asked, not carried.** Before each `MainActivity` is created, the agent's hook
  (`LocalHorizons.follow`, registered once per application when the seam's platform is built)
  asks the world `world.horizons` and writes what is stated into the graph, as `Horizons.reach`
  did in one process. R8's "the start state's horizons" would miss a horizon that a step states
  while the process runs without a `MainActivity` (in the background, its activity destroyed):
  nothing would push it, and the next creation would apply the old start state. Asking keeps one
  source, the world, at one call per creation of the activity. When nothing is stated the hook
  does not touch the graph, so the graph is built where the activity builds it, as before.
  `probe.reachHorizons` does nothing remotely with the seam across; `applyHorizons` and
  `rebuildGraph` send the horizons as data (`HorizonsWire`, tested by `HorizonsWireTest`) and run
  in `Rpc.appCode`, as their callers run them as the app's code. `endProcess` and `close` are calls.
- **The app's exceptions on its own threads go to the world** (`world.appThrew`: thread, class,
  message, stack) from the handler of the platform's `HarnessExecutor`; the world records an
  `AppEnded` with the app's class and message, and `throwIfAppEnded` throws one that it received
  as it is. The message reads as in one process. In loopback only the executor's threads take
  this way: the JVM's default handler is the harness's, shared by both sides. The agent's own
  default handler, which takes every thread of the app's process, comes with 3b.
- **The connectivity does not cross in the JVM.** On the JVM the device's radio is Robolectric's
  `ConnectivityManager`, process state that the app's real `AndroidConnectivity` reads: it is the
  device's, not the app's, so nothing crosses. `agent.connectivity(online, metered)` and the
  connectivity of the start state serve the emulator's `SimulatedConnectivity` (D9 gap 2), whose
  radio lives in the driver; they come with 3b, where they have their caller.
- **Still answered locally after 3a.4:** `watchCreations` (a callback; events in 3b), `fonts`
  (loaders; names and bytes in 3b), `works` (`NotOnDriver` in 3b) and `prepare`, whose start state
  is 3b.1's attach.
- **Check:** the self-test with side and seam in loopback gives the same 564 results as the normal
  run (240 passed, 324 failing as meant), each with the same failing step and message apart from
  the pool thread's number; the JVM scenarios with side and seam in loopback, 977/977 passed, and
  the normal run 977/977.

**3a.5** (the view-based parts) differs from R6 and R7 as follows.

- **`ViewRoots`** (`side/local/`) reads the windows with `WindowInspector.getGlobalWindowViews()`
  (O9), in the order in which they were added, and their Compose roots in the order of their
  views; `shown()` keeps those whose view tree's lifecycle is at least started (R6: also the
  activity's while a window of the platform pauses it). Robolectric (API 37) carries it: the roots
  are the same, in the same order, as Compose's registry gives in every read of the controls'
  self-test. The agent's spike reads its roots through it too; `WindowManagerGlobal.mViews` and its
  reflection are gone from the agent. The spike's `hidden_api_policy` setting stays until 3b.1
  proves the agent without it on the emulator.
- **`ViewTouch`** (`side/local/`) copies Compose's `performTouchInput` (ui-test 1.13.1,
  `InputDispatcher` and `AndroidInputDispatcher`) event for event: each injection starts at T; a
  move first advances the events' time by its delay; a click is a down, a move 16 ms later and an
  up; a gesture left open goes on in the next injection on the same view; the events are sent after
  the injection's last one, each after T moved to its time with `ignoreFrameDuration`, then what is
  due at T runs. Each event's raw position is on the screen and its position in the view
  (`offsetLocation` by the view's place on the screen), as Compose's own: without that offset the
  taps into a dialog, whose view does not lie at the screen's corner, missed (the first loopback
  run of the controls' self-test). `ViewTouch.Clock` is Compose's test clock on the JVM and
  `TestClock` in the agent. `ViewTouchTest` holds the sequence of a click and of a gesture across
  injections with two fingers.
- **`--touch view`** (`run.mjs selftest|scenarios`, `sunshine.touch=view`) has the local side
  read its roots through `ViewRoots` and send its touches through `ViewTouch`; with
  `--side loopback --seam loopback` the JVM runs what the agent will run, except Compose's test
  clock, keys and back. `behindPlatform` is R6's rule with it: a root is shown and the activity is
  not resumed.
- **What Robolectric does not prove, left to 3b.3:** `TestClock` as `ViewTouch.Clock` and as
  `AppTime` (on the JVM both are Compose's test clock); keys and back, which `LocalInput` still
  sends through the instrumentation (`sendKeySync`, `sendKeyDownUpSync`): in the agent keys go to
  the focused window's view and back answers `NeedsPlatformKey` (R7); the platform's own windows,
  which the driver reads with UI Automator; the views' real frames under the Choreographer.
- **A difference in what is read, not met by any scenario:** Compose's registry drops a root while
  its lifecycle is not resumed and adds it again at the end when it resumes, so after a pause with
  a dialog open it lists the dialog before the activity; the views keep the order in which the
  windows were added. With the activity paused, Compose's registry gives none and `behind()` gives
  the activity's roots only; the views give the dialogs' too (R6).
- **Check:** the self-test with side and seam in loopback and `--touch view` gives the same 564
  results as the normal run (240 passed, 324 failing as meant), each with the same failing step
  and message apart from the pool thread's number; the JVM scenarios with side and seam in
  loopback and `--touch view`, 977/977 passed, as in the normal run.

### Stage 3b as built

**3b.1** (the spike's test on the emulator, CI runs 50570474570 and 50572022147 on a temporary
branch, API 37 and 31) differs from O7 and R8 as follows.

- **The start state** is `StartState` (`remote/StartState.kt`): S, the attach's number within the
  run, the network (online, metered) and the self-test's stage, with the world's Binder beside it,
  or the answer "no run". The storage's conditions and the horizons are not in it: since 3a.4
  the agent asks for them when it needs them, so they cannot be stale. Whether a start was
  expected (O7) is left to stage 4, which can tell it from the attach's number.
- **The driver's provider** answers from a `WorldProvider.Run` that the runner begins and ends;
  with none, "no run" at once. `AgentApplication` builds the platform from the start state:
  `SimulatedClock` at S and `SimulatedConnectivity` set to the network. The rest of the seam (R8)
  is 3b.4's. In the loopback, `world.attach` still carries S alone: there the network is
  Robolectric's, not the app's (3a.4).
- **"No run" removes the task before the process ends.** A process that only ends itself is
  started again by the platform for the top activity of its task: once on API 37, 27 times
  within 3 s on API 31 (a loop that the platform's crash limits end). The agent now calls
  `finishAndRemoveTask()` on its tasks and then ends: one start and one end on both levels. The
  process ended 63 ms after the answer on API 37 and 646 ms after it on API 31, within the 1 s.
- **No hidden API:** the spike deletes `hidden_api_policy` instead of setting it, and the agent
  finds its one window and the Compose root (`#location-button`) through `ViewRoots`
  (`WindowInspector`) on both levels.
- **Checks:** `SpikeTest` (2 tests: the start state as applied, S on the platform's clock, T moved
  2 s by the driver, the snapshot; and an app started while no run is in progress ends within 1 s
  and is not started again within 3 s): `OK (2 tests)` on API 37 and 31. `StartStateTest` (3
  tests) on the JVM.

**3b.2** (temporary branch `claude/emulator-driver-spike-1797736504`, CI run 50575609685, API 37
and 31: three scenarios of `map-screen` from the driver, each `OK`) differs from the table and
from 3a.5's hand-over as follows.

- **The agent needed its side in 3b.2, not 3b.3.** No scenario runs without T and the app's part
  of idle, so the agent now hosts `AgentCore` over a `LocalAppSide` on the views with the agent's
  `TestClock` as its clock. `UiClock` (`side/local/UiClock.kt`) is T as the toolkit has it:
  `RuleClock` over Compose's test rule on the JVM and in the in-process run, `TestClock` in the
  agent. `LocalUiSource` takes the rule only for its own roots and touches (`views = false`).
- **`LocalDevice` is no `Device` any more.** It is what the harness holds inside the app's process
  (the main thread, the application, the activity, `running`, `inFront`, `awaitMoves`,
  `platformMotion`, the platform's connectivity). The JVM's and the in-process emulator's devices
  are both; the agent's `AgentDevice` is only this. `EmuMainThread` moved unchanged to
  `side/local/LooperMainThread.kt`, which the in-process run and the agent share.
- **The agent's platform is built over the seam** (`LocalAppSide.prepareAgent`), with S and the
  network from the start state: `AgentApplication` is a `HarnessApplication` whose process
  builds its platform at the start, as the delivered app does. The spike's own methods are gone;
  `SpikeTest` keeps 3b.1's test of a start without a run.
- **The activities' creations cross as reports** (`world.created`, `Creations`), with the graph's
  id at that moment: `AppProbe.watchCreations` now hands `(launch, graph)`, so `Frames` no longer
  calls the app from inside the callback, which across processes runs while the app waits (R3.3).
  In the loopback with the seam they take the same way.
- **Without a process of the app** the driver's side answers as the in-process side does: no T,
  nothing in progress, no window, no graph, page or activity (`RemoteAppSide(attached = …)`). The
  generation is then `RemoteUiSource.NO_PROCESS`. The agent is known from its attach, before the
  launch's command returns, since the app's start already calls the world.
- **The shared source set** `android/app/src/emulatorShared/kotlin/` holds what both runners'
  test APKs compile and that needs no code of the app: `OnDevice` (with `takeArguments`), `Status`
  and `EmuShell`. The rest of `Emu*` reads the app's process (the activity's configuration, the
  insets, the keyboard's motion, PixelCopy of the window) and moves with the step that brings its
  member to the driver.
- **`DriverDevice`** has the launch (`am start -W` as the launcher; the attach within 30 s), the
  process's state, the screen's size and shots, and the network before the launch. Every other
  part fails with what it waits for (a proxy per part), never silently: the window (3b.3), the
  network while the app runs (3b.4), the insets (3b.3), the lifecycle (stage 4).
- **The run**: `DriverScenario` under `DriverRunner`, one scenario an instrumentation, the entry
  and the phases as `ScenarioOnDevice` sends them. The host's run (`emulator-run.mjs`) is not yet
  taught the driver; the spike's job pushes `scenarios.json` and the test data itself.
- **Measured** (phases, API 37 / 31): step 51 (the launch) 6.2 to 8.5 s, against about 4.2 s in
  the in-process run (change `emulator-overhead`); the later steps 1 to 34 ms each; the whole
  instrumentation 8.3 to 10.0 s of wall time. The launch's cost is 3b.6's to measure and cut.
- Not yet in the agent: the keyboard's and the compass's motions (`AgentDevice.platformMotion` is
  null), the moves after a key or back, and a default handler for the main thread's exceptions
  (3b.3, 3b.4).

**3b.3** (temporary branch `claude/emulator-driver-spike-1797739106`, API 37 and 31: CI run
50579282859, 13 and 12 of 15 scenarios from the driver; after the fixes below CI run 50581664659,
15 of 15 on both levels) differs from the table as follows.

- **Keys and back through the driver.** `LocalDevice.platformKey` and `platformBack` are the
  keys that only the platform's input delivers (a back, a key without a text field's focus). In
  the app's own process they are the instrumentation's injection, as before; the agent has no
  instrumentation, so `AgentDevice` sends the event over the seam (`world.platformKey`, the
  `KeyEvent` parcelled) and the driver injects it as the shell (`UiAutomation.injectInputEvent`,
  synchronous) while the agent's thread waits. Instead of R7's `BackResult.NeedsPlatformKey`
  answer, the agent calls the driver back: the rest of `LocalInput` (the focus wait before the
  back, whether the platform takes it, the moves after it) then runs unchanged in the agent.
- **`AgentProcess.awaitMoves`** is the in-process run's, over the agent's own lifecycle state;
  what the app opened does not hold the wait yet (`Device.Opened` comes to the driver later).
- **The keyboard's motion in the agent** reads the app's windows through `WindowInspector` and
  the IME's animation through a `WindowInsetsAnimation.Callback` on each window's root view
  (`DISPATCH_MODE_CONTINUE_ON_SUBTREE`, so the app's own callbacks below it still run). The
  request (`InsetsController.getRequestedVisibleTypes`, hidden) is not readable in the agent's
  process (logged on both levels), so a text field with the window's focus stands for it, with
  the in-process run's bound of 4 s. The compass's next reading does not come to the agent; it
  comes with the driver's sensors.
- **The touch mode** (`Device.fingerDown`) is the driver's: `Instrumentation.setInTouchMode`, then a
  wait for the app's window (`AppProbe.inTouchMode`), which the wait does not fail after.
- **The insets** of the activity's window are read in the app's process (`AppProbe.windowInsets`,
  the in-process run's reading); `DriverScreen.insets` asks the side.
- **The app's exceptions** on any of its threads reach the world through the agent's default
  handler (`world.appThrew`), then the platform's handler ends the process.
- **Proven** (both levels, run 50581664659): taps, toggles and switches (`map-screen`), drags
  of the time tape (`time-and-sun-information`, three scenarios), typing, `Backspace`, the clear
  button, a search after its pause and the keyboard shown when Search opens (`place-search`), the
  platform's back from Settings and Search and on the map screen, which leaves the app
  (`screens-and-navigation`), a back arrow's name and a status message that leaves the focus in
  the field (`look-and-accessibility`). A scenario takes 4.7 to 15.7 s of wall time (one
  instrumentation each, `pm clear` before it).
- The keyboard scenario failed in the first run on both levels (step 119, the keyboard not shown)
  and passed after the two changes together (the request's stand-in and the touch mode); which of
  them it needed was not isolated.
- **Not proven yet:**
  - The map's gestures and a double tap told apart from a single tap: every such scenario of
    `map-screen` stores the last view before the launch (step 52), and the app's files without
    its process come with 3b.5 (R9). So this check of 3b.3 moves to 3b.5.
  - The window's size and rotation (`Device.Window`): `EmuWindow` reads the app's configuration
    in the app's process throughout (its awaits, the return after a rotation in the background),
    so it moves to the driver as its own step, with a probe of the app's and the activity's
    configuration, after 3b.5.
- **A harness bug found:** `URLDecoder.decode(String, Charset)` is API 33; on API 31 step 163
  failed with `NoSuchMethodError` (`RequestLog`, `RequestChecks`). Both now pass `"UTF-8"`. The
  in-process run on API 31 has never run a scenario that reaches it.

**3b.4** (temporary branch `claude/emulator-driver-spike-1797743675`, API 37 and 31: CI runs
50584903129, 50587262002, 50588041288 and 50588943146) differs from R2, R3.4 and R8 as follows.

- **The watchdog** is `AgentLink` (`remote/AgentLink.kt`), the driver's endpoint of the agent: a
  call still out 5 s after the step's deadline (`ScenarioRun.stepDeadlineNanos`) asks the agent
  for its main thread's state and stack (`seam.stacks`, answered on a Binder thread), ends the
  app's process (`am force-stop`, which frees the blocked call) and fails the step with "the app
  did not answer `<method>` within the step's limit of real time (STEPS.md 5.5)" and the stack.
  The 5 s let idle's own message come first. The busy labels are not in it: reading them needs
  the main thread. Proven on the JVM only (`AgentLinkTest`); no scenario hangs the app.
- **The death link**: `Rpc` turns a `DeadObjectException` into `Rpc.Ended`; `AgentLink` throws the
  exception that the agent's handler sent before the end (the world's `uncaught`), else
  `AppEnded.silently` ("the app ended unexpectedly: its process ended while the harness called
  ..."). `DriverProcess` links to the agent's death at each attach; a death outside an expected
  end (`expectEnd`: the scenario's end, the watchdog's kill; stage 4's steps) queues the same
  `AppEnded` for the step's check. `AppEnded` got a factory for an end without an exception; its
  other messages are unchanged. Proven by `SpikeTest` (the notice within 5 s of `am force-stop`
  and `Rpc.Ended` on the next call).
- **One-way reports need flow control.** 10 000 reports from four threads at once (CI runs 50584903129, 50587262002) filled the
  driver's buffer for one-way calls (about 500 KB: `binder_alloc: ... spamming oneway? 1369
  buffers`, `BR_FAILED_REPLY ... -28 Binder buffer full`). The sender saw a
  `DeadObjectException`, so the proof's threads ended the app; and while the buffer was full the
  platform's own calls into the driver's process failed too (`AbstractAccessibilityServiceConnection:
  DeadObjectException`, the connection of `UiAutomation`). So every 128th report waits, as a call
  (`world.reportsReached`), until the world has read all but 128 of those sent (about 40 KB on
  the way at most); the main thread may wait there, which makes no cycle, since the world reads
  reports on its Binder threads without the agent (R3.3). A one-way call that still finds the
  buffer full is sent again after 1 ms while the world's process lives (`Rpc.onewayRetries`);
  the proof asserts that none was needed.
- **The barrier**: `time.read`'s answer carries the agent's count of reports sent after the
  reading, and `RemoteAppTime.read` waits (at most 5 s, then "the harness failed") until the
  world's count received reaches it, so the app is idle only with every report in the world. A
  report that the world cannot read is a finding of the world (`world.fault`), since nothing goes
  back on a one-way call; in the loopback it is the same.
- **The network while the app runs**: `DriverRadio` sets the app's `SimulatedConnectivity`
  through `RemoteAppSide.network` (`seam.connectivity`, with S), as `EmuRadio` sets it in the
  in-process run (the same values for online, offline, without internet and metered); the
  agent's platform hands its source to the seam when it builds it. The job scheduler's sync of
  `EmuRadio` waits for `Device.Jobs` on the driver (stage 4).
- **Proven from the driver** (both levels): 11 of 13 request and network scenarios of
  `network-etiquette` and `common-states`: Photon's 404 and unreadable answer, a search that
  takes 9 s and one that does not end within 10 s, at most 1 search in progress, no places found,
  Searching..., the offline notice when the device goes offline and its end within 5 s of the
  network's return, without internet counts as offline, no offline regions yet. The two others
  fail at step 118 (`no dialog is shown`), which reads `Device.Positions` (the location dialog):
  not yet on the driver. `SpikeTest` (3 tests) `OK` on both levels in run 50588943146: 10 000 reports of 10 000
  received, none out of its thread's order, none sent again, sent in 0.4 to 1.0 s, the barrier
  reached 0 to 1 ms after the answer.
- **Intermittent on API 31** (once in four runs, run 50588943146): "At most 1 search request is
  in progress" saw 1 search request where 2 are expected (step 163); it passed in the three other
  runs and on API 37 in all four. Not yet explained.
- Not proven: `map-screen`'s request scenarios (they launch with a stored view, step 52, which
  needs 3b.5) and R13's self-test stage whose tap throws (the stub on the driver is 3b.5's).

**3b.5** (temporary branches `claude/emulator-driver-spike-1797748358`, `-1797749111` and
`-1797749986`, API 37 and 31: CI runs 50591669661, 50592770446, 50593980995 and 50594948562)
differs from R9 and R11 as follows.

- **The store is a process `:store`, as O6 and R9 have it; the Risks table's fallback (the main
  process started with a flag that builds no graph) is not taken.** The reason is stage 4: what
  the platform does to the app's *main* process (a cold start, the exit reason of its end, a
  once-grant taken back with the process ended, the task kept or removed) must be what it does
  to the delivered app's, and a store that starts the main process makes every `GIVEN` before a
  launch a start of the app that the scenario did not state, which the platform records (exit
  reasons, the process's start time, the stopped state cleared by its own start). With `:store`
  the main process is never started for the files; the driver ends `:store` before each launch
  and at the scenario's end, so no second process of the app runs beside the scenario's. What
  `:store` shares with the main process is the package's state: a provider's start also clears
  the stopped state, exactly as the fallback would. Stage 4's probe checks that a `:store` that
  ran and ended before the launch changes nothing of the once-grant's expiry and the exit
  reasons of the main process; if it does, the fallback is the alternative.
- **The parts**: `StoreProvider` (agent build, `android:process=":store"`, exported, caller
  checked against the driver's uid) answers `connect` with a Binder (`Rpc.Server` over
  `StoreMethods.handler`, `remote/StoreWire.kt`) that serves `store.run` (the `StoreOp` as data,
  the same bytes as the agent's `store.run`) and `store.exit` (ends the process 50 ms after its
  answer). `AgentApplication.onCreate` returns at once in `:store`: no attach, no graph.
  `DriverStore` holds that Binder, not the provider: the provider comes through an *unstable*
  client, since a client that holds a provider stably is killed by the platform when the
  provider's process ends. `RemoteAppStore` sends each operation to the agent while a process of
  the app is attached and to `DriverStore` otherwise; the loopback has no offline store.
- **The end of `:store` is seen by `pingBinder`, not `isBinderAlive`**: a proxy learns of a death
  only through a death link, so in run 50591669661 the driver waited 5 s for an end it had
  caused, on every launch with stored files (14 of 15 failed at step 52).
- **The stub (R11)**: `AgentComponentFactory : CoreComponentFactory` (declared with
  `tools:replace="android:appComponentFactory"`, so AndroidX's factory is still the base: no
  conflict, the Risks table's fallback is not needed) returns `StubActivity` for `MainActivity`
  while `StubApp.current` is set. The agent sets it at the attach from the start state's stage
  (`DriverScenario` sends `scenario.tagValue("stage-")` with `-e sunshine.suite selftest`). The
  eleven reads of `world.` that R11 counted are two actions, a server's plan and a release:
  `stub/StubWorld.kt` holds them, `StubWorld.Local` on the world itself (JVM, in-process
  emulator, loopback) and `AgentSeam.stubWorld` as `world.stubPlan` / `world.stubRelease` calls
  to the driver's world, which applies `StubWorld.Local`. The stage's file is read from the
  agent build's assets, which carry the harness's.
- **The app's own exception**: the agent's default handler now unwraps the platform's
  `RuntimeException("Unable to … activity …")`, as `MainRescue` does in the in-process run; run
  50592770446 named the wrapper at step 51 of the self-test stage whose launch throws.
- **Proven from the driver** (both levels): 14 `map-screen` scenarios that launch with a stored
  view (step 52): tiles requested and drawn, a two-finger rotation, drags, pinches and their
  limits, double taps told apart from single taps on and off the axes, unpublished tiles in Fog,
  a drag and a tap that change the selected location (run 50592770446, 6 to 16 s each). Of
  `selftest-base`'s 38 scenarios, 36 pass or fail at their step with their sentence (run
  50594948562): the world's plans and releases, step 52 before the launch, the launch that throws
  (step 51), the pool thread's exception, a request to another host. The two others are
  lifecycle stages (step 51 on an app in front, step 54): stage 4.
- **Intermittent on API 31, again**: "At most 1 search request is in progress" saw 1 search
  request where 2 are expected (step 163) in run 50594948562; it passed in runs 50591669661 and
  50592770446. Twice in seven runs on API 31 now, never on API 37. Investigated below.

**Investigation: step 163 sees 1 search request on API 31 from the driver.**

- Facts (temporary branch `claude/emulator-driver-spike-1797751708`, CI run 50596596227, the
  scenario 12 times on API 31 with a log of the seam's calls and of each `commit` with the
  field's text after it): it failed 2 of 12 times. In all 12 runs the first typing gives `e`,
  `ei`, `eig`, one pause of 300 ms and the request for `eig` at 1.3 s. In the 10 passing runs the
  second typing gives `eige`, `eiger`, two pauses and the request for `eiger` at 2.1 s. In both
  failing runs the second typing's first commit leaves the field at `e`, then `er`: the field's
  whole text was replaced. With 2 characters the app sends no request (NETW-7's 3), so the app
  did what its text asked for. The cause is in the harness's typing, not in the app (no app bug
  to report under QA-2).
- The second typing makes a new input connection (`Controls.connect`, then
  `LocalInput.textInput` calls `onCreateInputConnection`); `commitText` replaces the composing
  text, or the selection, where there is one.
- Hypotheses, not yet told apart: (a) the system's keyboard, shown since the tap (step 119),
  set a composing region over `eig` (a keyboard does so when the cursor sits at the end of a
  word, for its suggestions), and the harness's `commitText("e")` replaced it; API 31's
  keyboard differs from API 37's. (b) the new connection began from a stale state of the field
  (the input session not yet given `eig` by a frame under `TestClock`), with a selection over
  the text.
- Second experiment (CI run 50597390761, the same with each new connection's text and
  selection logged): failed again, 2 of 12 runs. In every run, the failing ones
  included, the second connection begins with `eig`, selection 3..3, as `EditorInfo` gives it;
  in the failing runs `commitText("e")` still left `e`. So (b) is ruled out. (a) stays the
  likely cause (a composing region does not show in `ExtractedText`); not yet proven.
- Third experiment (CI run 50598575999, 20 times on API 31): each commit first ends the
  composing text (`finishComposingText`), with the text before the cursor logged with its
  styles: 20 of 20 passed (before: 4 failures in 24 runs; 0 in 20 at that rate has a chance of
  about 3 %). The log could not show the composing span: Compose's connection gives the text
  before the cursor without spans. So the fix works (confidence medium to high), and (a) stays
  the likely mechanism, unproven.
- Fix (in the harness, both runners): `LocalInput`'s `commit` and `replaceAll` end the
  composing text before `commitText`, as a character typed on a hardware keyboard goes to the
  cursor. The check of step 163 is unchanged; JVM scenarios and self-test unchanged.
- **Harness failures in driver code read as the app's end**: the 5 s timeout of `DriverStore.end`
  (an `IllegalStateException` on the instrumentation's thread) was reported as "the app ended
  unexpectedly", not as "the harness failed" (R10). Not explained or fixed here; the driver must
  tell its own failures from the app's (3b.6). Fixed in "3b (window)" below.

**3b (window)**: the window's size, rotation and settings from the driver (temporary branch
`claude/emulator-driver-spike-1797754937`, API 37 and 31: CI runs 50601419376 and 50603447727).

- **`EmuWindow` is shared** (`app/src/emulatorShared/`, moved unchanged in its logic) and reads
  the app only through `WindowApp`: the configurations of the application and of the activity
  (copies taken on the app's main thread), whether the activity is visible, its task, its
  multi-window mode and window bounds, the screen reader as the app's accessibility manager
  reports it, a drain of the main thread, the return to the front, the waits, and a listener for
  the time zone's broadcast in the app's process. The in-process run's `EmuWindowApp` does what
  `EmuWindow` did before, on the same threads; the driver's `DriverWindowApp` asks the agent
  through four new `AppProbe` members (`windowState`, `drainMain`, `listenZone`, `zoneHeard`).
  Without a process of the app, the configuration is the driver's own (the platform's as it gives
  it to a process), there is no activity, and a change of zone waits for nothing: the next start
  reads it. The return to the front fails as stage 4's.
- `DriverDevice` starts and ends the window as `EmuDevice` does (the rotation set back before the
  app's end, round 11), sets the driver's own zone as the in-process run sets the harness's, and
  checks the rotation after each launch (`EmuWindow.returned`).
- **Proven from the driver** (both levels unless named): the rotation scenarios of `map-screen`,
  `platform-android`, `screens-and-navigation` (the camera, the date and the typed text kept
  across the activity's recreation) and `sun-and-shade-overlay`; dark mode; the zone before the
  launch and while the app runs, with the platform's broadcast heard in the app's process
  (step 2); the date dialog in landscape (step 92); step 44's, 45's, 46's, 49's and 210's
  failures as meant. On API 37 also every self-test of steps 44, 45, 46, 49 and 210 that
  passes, the window of 850 × 400 pt and the device's language (9 of 9 in the second run).
- **The self-test's stub in the agent** found its activity through AndroidX's lifecycle monitor,
  which only an instrumentation registers ("No lifecycle monitor registered" at a tap of
  `#now-button`): the agent now names the activity (`StubApp.activityLookup`).
- **Step 49**: `LocalePicker.updateLocales` from the driver's package was refused without
  `WRITE_SETTINGS` (`updatePersistentConfiguration`; the message on API 31). On API 37 the
  first run timed out with the app's configuration at `en_US`, likely the same refusal followed
  by the fallback of the app's own language, which leaves the application's configuration
  (inferred, not proven). `EmuWindow` now adopts `WRITE_SETTINGS` with `CHANGE_CONFIGURATION`:
  the language is taken on both levels in the second run.
- **API 31 only, and not a regression**: the self-test runs on `default` alone and the profile
  `android-12` only its own scenarios (`emulator-images.json`), so these scenarios never ran on
  API 31 before. There the app's configuration leaves the system bars out (`400x778dp` against
  the self-test's `400x850dp`, steps 45, 46, 49, 210), and `wm size` wider than 1600 px gave a
  display 1600 px wide (step 44: 850 × 400 pt and 820 × 1180 pt).
- **Harness failures from the driver** (R10): `AppSide.appInThisProcess` (true in the in-process
  runs and in the JVM's loopback, where both sides share the process; false from the driver).
  From the driver, `ScenarioRun.appCode` lets a failure other than the app's (`AppEnded`) or the
  end of its process (`Rpc.Ended`) through as the harness's, and a thread of the driver that
  throws fails the step as "the harness failed on its thread …" instead of an end of the app.
  The JVM's runs are unchanged by construction (normal and loopback with side, seam and touch: 977/977 each, `verify-jvm-report` passed; the self-test the same as before but for the known pool-thread race).
- **Location (`Device.Positions`, step 118) is not moved yet.** Plan: the driver adds the test
  providers itself (it is the test package, never the app, so the platform does not make the
  app a provider's owner; `PositionFeeder`'s process is not needed), with `mock_location` for
  the driver's package; the wait for the app to take a position and the permissions it asked
  for (`EmuOpened`) need probe members; the dialogs (`EmuDialog`) are UI Automator's and move as
  they are; the compass (`EmuCompass`) injects through the sensor service and moves with them.

**3b (location)**: location and its dialogs from the driver (temporary branches
`claude/emulator-driver-spike-1797759374` and `-1797761215`, API 37 and 31: CI runs
50608422725, 50610298929, 50611349807 and 50613125131).

- **`EmuPositions` and `EmuDialog` are shared** (`app/src/emulatorShared/`) and reach the app
  only through `LocationApp`: its context and package, the shell, the world, whether it is in
  front, its permissions as the platform holds them, a drain of its main thread, the test
  providers (`Feed`), the app's requests of permissions (`Asks`) and the compass. The in-process
  run's `EmuLocationApp` delegates to `EmuDevice` as `EmuPositions` did before (`PositionFeeder`,
  `EmuOpened`, `EmuCompass`); the driver's `DriverLocationApp` adds the test providers itself,
  since the driver is the test package and `mock_location` is set for it.
- **The app's requests of permissions** cross as a report: the agent sets AndroidX's
  `PermissionCompatDelegate`, which tells the driver (`world.permissionsAsked`, synchronous, so
  the record is there before the platform's dialog) and lets the platform go on.
- **The driver cannot listen for positions.** The first run (35 of 60 `my-location` scenarios on
  API 37) waited 5 s at each position and showed no dot in many scenarios. The diagnostic run
  logged, on both levels: the driver's listener heard nothing in 5 s; `getLastKnownLocation` was
  null for gps, network and fused; `dumpsys location` showed the driver's request active for 0 ms
  with 0 locations, the app's with its positions; the hook recorded the app's taking within the
  following wait. The platform throttles a background process's location to nothing. So
  `LocationApp.listens` is false in the driver: a position's step there waits for the app to
  take it, up to 5 s while the app's request runs and it holds a permission, and the driver
  holds no location permission (granting it back changed no result: runs 50611349807 and
  50613125131 alike). In the in-process run the harness is part of the app, in front, and keeps
  its listener and its 1 s wait for the app.
- **Google Play services' warning that location is off** covered the app after the driver's
  launch on API 37 (a tap blocked by a platform window); the driver's launch now closes it as
  the in-process run's does.
- **Proven from the driver**, 36 of 60 `my-location` scenarios on API 31 and 37 on API 37: the
  button idle, waiting and ready from positions; the map centred at a tap; Start at My location;
  the permission dialogs (asked, precise and approximate offered, allowed, refused for good,
  asked again, not asked in the background); Settings' notes; a notice's time and its
  replacement; no dot before the first position and none from a last known position; the
  highest accuracy; the updates stopped on the pages. The 24 others (23 on API 37):
  - **Open: the app's taking of a position is not seen** (8 scenarios: the dot not shown,
    step 157, 6; no position taken, step 206; the map not centred with approximate access,
    step 141). The step that reports a position waits its 5 s and the app's taking does not
    reach the hook, while in the diagnostic run the hook had it after the driver's (deaf)
    listener's 5 s. What the driver's listener could change for the app is not known;
    competing theories: the reports of the app's taking reach the driver late (the seam's
    one-way reports), the platform delivers to the app seconds later, or the polling's drain of
    the app's main thread delays it. The next step logs the app's own delivery times against
    the hook's.
  - Not moved yet: the app in the background and the screen switched off (stage 4, steps 55
    and 57: 6), what the app opened (step 113: 2), the notices' dialog (step 118), the compass
    (step 203), step 26's refusal (the known limit).
  - The approximate notice's text is not on screen (step 100, 3 scenarios) and a tap with
    precise access shows the button steady, not pulsing (step 159); on API 31 the ready
    button's pixels lag its symbol (step 139): likely the frames that the driver does not wait
    for (3b.3), not proven.
- **Not moved yet**: what the app opened (`Device.Opened.all`, step 113), the notices' dialog
  (step 118's `getNotifyDialog`), the compass (step 203; `DriverLocationApp.heading` fails), the
  app sent to the background (stage 4, step 55), and step 26's refusal (the known limit).

**3b (fonts)**: the bundled fonts (step 138) cross as names and bytes (`probe.fonts`, the files
as `Rpc` bytes, inline or in shared memory). `Fonts.Bundled` keeps the name, the bytes and the
parsed file; Compose's loading of a font stays in the app's process and fails, named, for a font
that crossed. The driver asks once per scenario. Loopback and normal JVM runs: 977/977 each, with
`verify-jvm-report`; the self-tests as before.

**3b (host)**: `emulator-run.mjs --driver` installs the agent build and the driver
(`app-agent.apk`, `driver-agent.apk`) and starts each scenario and self-test from
`sunshine.driver.DriverScenario` with `DriverRunner`; it refuses `--cases`, `--plan`,
`--selftest-union`, `--apk` and `--test-apk` with it. A node test covers the command. Run on CI
for a whole capability (spike run 50625201351, at 7f0afa8: `emulator-run.mjs --driver --compiled
--profile default --capability my-location`): 60 scenarios in 694 s (11.4 s a scenario), 53
passed; 5 fail at steps 55 and 57 (the app's move to the background, the screen's switching off:
stage 4) and 2 at step 26, the known limits that the in-process run has too. The part
(`targeted.json`) and the log came out as the in-process run writes them. The profile android-12
has no scenario of my-location, and the script says so and fails.

**3b (location, continued)** (temporary branch `claude/emulator-driver-spike-1797763664`, CI runs
50615427494, 50616934747 and 50618058159; the app's delivery, its taking and the driver's wait
logged side by side).
- **The positions reach the app at once.** At this branch's head (with e2e082e: the warning
  that location is off closed after the driver's launch, and the step's wait on the app's
  taking) the five dot scenarios and "At most one position is taken per second" pass on API 31
  and 37: the platform delivered within 6 ms of the driver's position, the app took it in
  the same millisecond, and the one-way report was in the driver's world before its first poll.
  The earlier failures of steps 157, 206, 100 and 159 (run 50613125131) came from taps that the
  warning's window blocked, not from the seam or the drain.
- **The driver's shots wait for a still screen** as `EmuScreen`'s do: the app's main thread
  drained, then shots until two in a row are equal. A single shot caught the frame before the
  app's change (step 139: the symbol exposed, the pixels the old one's); with the wait, "The
  ready button turns idle again when the position gets old" passed 3 of 3 on each level.
- **Open, API 31 only: approximate access gets no position from the driver** (step 141 in "A tap
  on the ready button with approximate access centres the map…", 7 of 7 runs; it passes on API
  37, from the driver and in-process). Facts from `dumpsys location` and `appops`: COARSE granted, its
  app-op `foreground`, FINE denied (user set); the app's fused registration is listed `{na}
  (COARSE) Request[@+10m0s0ms LOW_POWER] (inactive)`, that is not permitted, for the whole
  wait, while the provider's last location is the driver's. Refuted (run 50618058159): that the
  registration came too early in the launch, before the uid's app-op state was foreground; a
  registration made 1.5 s later, with the app in front, is listed `{na}` the same way (3 of 3).
  Not known: whether the in-process run ever met this, since the profile `android-12` runs only
  its own tagged scenarios in-process, so this scenario has not run on API 31 before. If the
  platform of API 31 refuses an app that holds approximate access alone its fused positions, a
  real Android 12 device does too: then the scenario stays red and is reported (QA-2).
  At the missed position (run 50619061321) `dumpsys appops` gives the uid `state=top` and
  COARSE_LOCATION `mode=foreground`, so the app-op allows it; what the location service's
  `{na}` rests on is not found yet (8 of 8 runs).
- **Found: API 31's location service checks the wrong app-op for approximate access** (a fact
  of the platform, not of the harness). `{na}` is `!isPermitted()` (`LocationProviderManager`
  `Registration.toString`), and `isPermitted` is `LocationPermissionsHelper
  .hasLocationPermissions(level, identity)`. In `android12-release` that ends with
  `mAppOps.checkOpNoThrow(permissionLevel, identity)`
  ([source](https://android.googlesource.com/platform/frameworks/base/+/refs/heads/android12-release/services/core/java/com/android/server/location/injector/LocationPermissionsHelper.java)),
  which hands the permission level to `SystemAppOpsHelper.checkOpNoThrow(int appOp, …)` as the
  app-op itself: `PERMISSION_COARSE` is 1, and app-op 1 is `OP_FINE_LOCATION`, not
  `OP_COARSE_LOCATION` (0). `android12L-release` and later map it first
  (`checkOpNoThrow(LocationPermissions.asAppOp(permissionLevel), identity)`). So on API 31 a
  registration at the approximate level is permitted only while FINE_LOCATION's app-op allows
  it, and with approximate access alone that app-op is `ignore` (the logs of run 50618058159:
  `appops FINE_LOCATION: Uid mode: FINE_LOCATION: ignore`, `COARSE_LOCATION: foreground`). The
  platform's `LocationManager` then gives an app with approximate access alone no position on a
  real Android 12 device as well (inferred, not checked: apps that use Google Play services'
  fused client go through its own checks and would not meet it). The scenario therefore stays red on API 31 and is
  reported (QA-2): the in-process profile `android-12` does not run it (its tagged scenarios
  only), so CI is unchanged; a driver run of the whole `my-location` capability on API 31 meets
  it. Whether the app should work around it on API 31 is the product owner's question, not the
  harness's. Confidence high: the source, the op numbers and the logged modes agree, and API 37
  (with the mapping) passes the same scenario.
- **The notifications' dialog from the driver** (`DriverNotices`): the platform's dialog that asks
  to allow notifications is the platform's window, so the driver reads and answers it as
  `EmuPositions.notificationDialog`; step 118 in "A location notice does not block the map"
  passed on API 31 and 37 (run 50619061321). The app's own notifications, their channels and its
  foreground job are the app's process's to read (the platform gives each caller its own) and
  still fail as not yet on the driver.

**3b (opened, notices).** What the app opens outside it and its own notifications from the driver.
- **What the app opened** (`Device.Opened`, steps 111 to 113): the in-process run's `EmuOpened`
  is an `Instrumentation.ActivityMonitor`, which the agent's process has no instrumentation for.
  Considered: the platform's `IActivityController` (what `am monitor` and the monkey use; it can
  block a start) needs hidden interfaces in the driver; letting the platform open the browser or
  the settings and reading them from `dumpsys activity` would send the app to the background and
  change every later step, where the monitor leaves it in front; a hook on the app's
  `Instrumentation` needs `ActivityThread` (hidden). Taken: the agent's application overrides
  `startActivity` (public API). The app opens links and the system settings through its
  application's context (`AndroidDeviceState.start`), so a start of an activity outside the app
  reaches `AgentApplication.startActivity`, which reports it over the seam (`world.opened`, the
  intent as a parcel) and does not make it, as the monitor's cancelled result does not; the app's
  own activities go on. The driver keeps them in order (`DriverOpened`). What it does not see: a
  start made through an activity's own context (`Activity.startActivity` goes through the
  instrumentation, not the application); the app makes none, and a change that adds one shows
  as a step 111 to 113 that finds nothing. Proven (spike run 50621818898): the 11 scenarios
  that open links, the app's system settings and the location settings, 11 of 11 on API 37 and
  on API 31.
- **The app's notifications, channels and foreground job** (steps 181, 182, 244, 245):
  `EmuNotices` moves to the shared source set over `NoticesApp`; what only the app's process may
  read (its shown notifications, its channels, the types its manifest declares for its running
  foreground service) is `AppNotices`, read by the in-process run directly (`EmuNoticesApp`) and
  by the driver through three probe members (`progressNotification`, `notificationChannel`,
  `declaredForegroundTypes`; `Notification` and `NotificationChannel` cross as parcels). The
  platform's record of the services (`dumpsys activity services`) is the shell's in both runners.
  The type names moved to `device/ForegroundTypes.kt`, unchanged. Every notification scenario
  downloads a region, and a download runs only when the job scheduler runs WorkManager's work: in
  spike run 50621818898, without `Device.Jobs` on the driver, the regions stayed at
  `Downloading 0 %` and step 181 found no notification. Proven with the scheduler below (spike run
  50623531193): the six scenarios of offline-regions' and platform-android's notifications pass
  where their device tags put them, 5 on API 37 and the Android 12 one on API 31; on the other
  level each fails at its first step that needs the other level (step 211, or steps 30 and 31:
  API 31 has no notification dialog), as the device tags expect.
- **The job scheduler** (`Device.Jobs`; steps 213 and the downloads): WorkManager runs in its
  test mode in the agent's process as in the in-process run (`HarnessPlatform`). `EmuJobs`' core,
  which drives WorkManager's `TestDriver` as the platform's scheduler would, moves unchanged to
  the harness as `AppJobs` (`side/local`); `EmuJobs` keeps the in-process run's world, step 213's
  two ways and the app op's restore around it. The agent holds an `AgentJobs` over `AppJobs`: it
  attaches at the platform's start (`startProcess`), its network constraint follows the app's
  `SimulatedConnectivity`, which the driver's radio sets with S (R8), and each change syncs it.
  The driver's `DriverJobs` calls it (`jobs.constraints`, `jobs.running`,
  `jobs.refuseForeground`, routed by `AgentCore` to the agent's handler, as `seam.` calls go to
  the seam). Step 213's injected refusal is `AgentApplication.startForegroundService`, as
  `EmuApplication`'s; its `appops` way runs in the driver's shell and is restored at the
  scenario's end. Not modelled yet: storage is never low for the agent's scheduler (`Device.Files`
  is not yet on the driver), and a process that ends ends with its scheduler, so the platform's
  restart of the process for its work (steps 58 to 61, 209) comes with stage 4's process steps.
- **The compass** (step 203): `EmuCompass` moves to the shared source set over `CompassApp`. The
  sensor service lets a connection take part in an injection mode when its package contains the
  mode's package (`SensorService::isAllowListedPackage` is `packageName.contains(mAllowListedPackage)`,
  [android14-release](https://android.googlesource.com/platform/frameworks/native/+/refs/heads/android14-release/services/sensorservice/SensorService.cpp)):
  in the in-process run the app's package, as before; from the driver `sunshine`, which both
  `com.sunshine.app` (the listeners) and `sunshine.driver` (the injector) contain. The driver
  injects through its own sensor manager with the shell's permission that its own `UiAutomation`
  lends, as the in-process run does in its process. The app's listeners (the compass's next
  reading on its way to a new one, `platformMotion`) are hidden fields of the app's sensor
  managers, which the agent may not read without the hidden-API setting; the driver reads them
  from the service's record instead (`dumpsys sensorservice`: one active connection per listener,
  named by its package), a listener being its place among the app's connections there
  (`DriverCompassApp`). A listener that goes while another comes in the same poll is not seen as
  new; a step then may not wait for the new one's first reading. The driver's motion joins the
  agent's reading of idle (`RemoteAppSide`'s `driverMotion`). Proven on API 37 (spike run
  50622374901, with `--no-hidden-api-checks` as `emulator-run.mjs --driver` starts the driver):
  the self-test's four scenarios of step 203, 4 of 4. On API 31 the two that read a heading fail
  (the app's listener got none); the in-process run's android-12 profile runs no scenario of step
  203 (its device tags are `@android-12` only), and the in-process `EmuCompass` records that the
  emulator's HAL refuses to activate a sensor in the data injection mode, the only mode before
  API 34. Belief, not checked (the run kept no logcat): the same refusal; confidence medium. No
  CI job runs step 203 on API 31, so this changes nothing in CI.

**3b (files, installed)**: the app's files, the storage's conditions and the installed app from
the driver (temporary branch `claude/emulator-driver-spike-1797772145`, CI run 50629303688, API 37:
`emulator-run.mjs --driver` over `storage`, `privacy` and `platform-android`).
- **`Device.Files` is `DriverFiles`.** The cache (step 43) and the app's files are operations on
  the app's storage (`StoreOp.ClearCache`, `StoreOp.AppFiles`), in the app's process while it
  runs, else in `:store`. Clearing the data (step 42, the app closed) is the platform's own
  `pm clear`, which the in-process run cannot use (it would end the instrumented process): it
  deletes the data folder, cancels the app's jobs and resets its runtime permissions; the
  positions' part forgets its grants as in the in-process run. Low storage (step 38) is forced
  from the driver's shell; while the app runs, the agent listens for the monitor's broadcast before
  the command and the step waits until the app's process heard it (`jobs.storageListen`,
  `jobs.storageHeard`, at most 5 s, as `EmuFiles`), then the agent's scheduler syncs. The
  scheduler's storage-not-low constraint reads the world's condition over the seam
  (`world.storageLow`), so a process that starts later reads it at its start.
- **`Device.Installed` is the in-process run's `EmuInstalled`, moved to the shared source set over
  `InstalledApp`.** The package's record comes from the driver's package manager (the package is
  visible through the driver's `<queries>` of the store's provider; its hidden `ApplicationInfo`
  fields are read under `--no-hidden-api-checks`); the files that hold the data and the app's
  folders by backup domain come from the app's storage (`StoreOp.BackupPlaces`, which also holds
  the settings' flush of the step 259 investigation). The in-process run reads the same operation
  in its own process (`EmuInstalledApp`).
- **The agent build requested `REORDER_TASKS`** (from AndroidX Test's core library, which the
  agent's harness brings), which the delivered app does not: step 184 from the driver failed on
  it, since it reads the installed agent build. The agent's manifest removes it, so the agent build
  requests exactly the delivered app's permissions; steps 183, 184 and 263 from the driver read
  the agent build, which the release build initialises (the same id, label, version and lowest
  level).
- Results (API 37): `privacy` 7 of 7 (both backup scenarios: step 259); `storage` 6 of 18, the 12
  others stop at stage 4's steps (54, 58, 60; the interrupted writes at the launch's end of the
  process); `platform-android` 20 of 33: the lowest version, the identity, the version, the two
  cache-clearing scenarios (step 43), the windows, the permissions' requests, the foreground job
  and its refusal, the font scales and the 12-hour clock; the failures are stage 4's
  steps (51 on a running app, 54, 55, 58, 59, 60, 252, 254), step 184's `REORDER_TASKS` (fixed
  above: "The installed app requests only the permissions of the spec" passes from the driver at
  c529840, spike run 50633067224), and two that stop at step 257 (below). The two low-storage scenarios
  of `storage` (step 38 with the scheduler) pass.
- **Open: "the agent is not ready for store.run" at step 257** before the launch, in "The platform
  resumes a region download after the network returns" (step 2) and "… after the device restarts"
  (step 1), right after "… after the process ends" failed at stage 4's step 58. Facts: the driver
  sent the store's operation to the agent, so a process of the app had attached while no launch
  had been made in the scenario, and the agent's core was not yet set (the agent hands its Binder
  over in the attach, before its core exists). Hypotheses, not tested: (1) the platform started
  the app's process by itself between scenarios (a job or a broadcast after the force stop of the
  failed scenario's end), and it attached to the next scenario's world; (2) the attach of a process
  that the driver did not start should be refused or held until a launch. Both belong to stage 4,
  which owns the platform's starts of the process (steps 58 to 61, 209).

**3b.6: the budget** (temporary branch `claude/emulator-driver-spike-1797771719`, CI run
50628583453, API 37, one job: `emulator-run.mjs` in-process and then `--driver` on the same
emulator, for `map-screen` and `time`; at 1b6b671).

| | `map-screen` in-process | `map-screen` driver | `time` in-process | `time` driver |
| --- | --- | --- | --- | --- |
| Scenarios, passed | 91, 91 | 91, 81 | 22, 22 | 22, 20 |
| Mean of the scenarios that passed in both runs (s) | 8.27 | 7.57 | 7.70 | 7.65 |
| Host's reset (ms, mean over all) | 385 | 573 | 321 | 663 |
| The instrumentation's command (ms) | 8 016 | 7 127 | 7 460 | 6 841 |
| Of it: start, steps, finish (ms) | 150, 6 050, 633 | 158, 5 676, 740 | 129, 5 454, 809 | 185, 5 290, 817 |
| Launch, step 51 (ms, mean) | 4 186 | 4 050 | 4 064 | 3 916 |
| The view stored before the launch, step 52 (ms) | 3 858 | 3 708 | 3 997 | 4 119 |
| The platform's dialogs, step 118 (ms) | 753 | 2 549 | | |

- **The driver is not slower.** Over the 81 `map-screen` scenarios that pass in both runs it is
  0.70 s a scenario faster (ratio 0.915), over the 20 of `time` 0.05 s (0.994): R12's limit (at
  most 1.5 s and 20 % over the in-process run) holds with room. The earlier figures (11.4 s a
  scenario, a launch of 6 to 8 s) were the spike's own loop, with an install and a cold driver per
  scenario, not `emulator-run.mjs`; they compared different things.
- **Where the time goes.** The launch costs the same: both start the app's process cold (in-process
  `am instrument` starts it with the instrumentation inside the command; from the driver
  `am start -W` starts it in step 51, while the instrumentation starts only the driver's lighter
  process). The driver's instrumentation is 0.6 to 0.9 s shorter and its host's reset 0.2 to
  0.3 s longer; neither is split further yet (belief, not measured: the in-process command
  carries the app's process with the Compose test rule, the driver's reset resets two packages).
- **The scenarios that fail only from the driver** (10 of `map-screen`, 2 of `time`) all stop at
  stage 4's steps (54, 55, 58); none fails only in-process.
- **No cheap cut is taken.** Candidates for change 7's A/B, with their measured size:
  (1) step 118 from the driver, 1.8 s more each time (5 uses in `map-screen`; the platform's
  dialogs read through UI Automator and the notices' part); (2) one instrumentation for many
  scenarios: the driver's process is not the app's, so it could stay for a whole shard, saving
  about 0.5 s of `am instrument` and the host's reset each (instrument minus start, steps and
  finish: 0.55 s in `map-screen`); (3) the joined `settle` of R12. The Binder calls of a scenario
  are counted since c529840 (`rpc.calls`, `rpc.ms` in the phases): over the 22 scenarios of `time`
  from the driver (spike run 50634664684, 870335a, a slower runner: 11.5 s a scenario) a scenario
  makes 2,057 calls and spends 4.7 s in them, about twice the 1,000 calls R12 assumed. The Binder
  time overlaps the steps' own waits, so it is not 4.7 s to win; how much of it the joined
  `settle` removes is change 7's A/B to measure, and (3) is the largest candidate by this count.

**Timing: "The altitude at Interlaken is ready in under 0.1 ms with its tiles held"** (in-process
run, job "Android: timing on the emulator (BUDGET-2)") failed once, in PR run 50625133104 at
7f0afa8: the median 0.123 ms of the samples 0.619, 0.089, 0.036, 0.123 and 0.146 ms. It passed in
the 18 other PR runs of this branch with a timing job (4d4429b to fb0ebaa) and in the last five
runs on `main` (50362569779 to 50472317107). Neither the log nor the timing part records a passing
run's median, so the margin cannot be read; the samples of the failing run spread over a factor of
17, and the commits since the last pass (2a2e322, 3172b09, 7f0afa8: the compass, the
scheduler's move to `AppJobs`, documents) do not touch the altitude's path. Reading: noise of a sub-millisecond measurement on the emulator, no trend seen (confidence
medium; a record of every run's median would tell). The limit stays (QA-2).

**Investigation: step 259 finds no file of the settings (in-process run).** PR run 50607780295
(at 8b4773a), job "Android: emulator, shard 6 of 13": privacy's "Saved places are left out of the
device's backup and the settings are in it" failed at step 259, "no file of the app holds the
settings now"; it passed in the four PR runs before (10.1 to 13.6 s; the failing run took 9.4 s).
- Facts: the app stores a change of the settings with one `apply()` (`Settings.store`); the step
  lists `shared_prefs/settings.xml` in the app's data folder (`EmuInstalled.filesOf`) and no
  wait of the harness covers the platform's write: idle (STEPS.md 5.2) counts the app's work,
  not the platform's `QueuedWork`. The commits between the green and the red run do not touch
  the settings, the step or `EmuInstalled`.
- Cause (from the platform's source, not measured on the emulator): `apply()` hands the write to
  `QueuedWork` with a delay of 100 ms, then writes and syncs the file. The scenario's three steps
  from the choice to step 259 can take less than that; the faster run lost the race.
- Fix: before it lists the settings' file, the step makes an empty `commit()` of the same
  process's preferences when they hold entries. It queues behind a pending `apply()` and returns
  once that is on disk; with nothing pending it writes nothing new, and without entries nothing
  is written, so "the scenario stores such data first" still fails a scenario that stored none.
  The driver has no `BackupFiles` yet: when it gets one, the same flush runs in the agent.

## 5. Risks

| Risk | Seen in | If it fails |
| --- | --- | --- |
| Hand-built `MotionEvent`s on T do not behave as Compose's test input (pointer ids, the click's pause, velocity) | 3a.5, 3b.3 | Copy the event sequence of Compose's `AndroidInputDispatcher` exactly; it is the reference |
| `WindowInspector.getGlobalWindowViews()` misses a window that `mViews` shows, or orders them otherwise | 3b.1 | Keep the hidden field with the setting for this change and report it |
| `tools:replace` of the component factory conflicts with AndroidX's | 3b.5 | Subclass `CoreComponentFactory` (planned); else a second launcher activity for the stub, with the lifecycle self-tests on it |
| A second process `:store` changes what the platform does with the package (the stopped state, grants "only this time", the cached-process limit) | 3b.5, stage 4's probe | Serve the files from the main process only, started with a flag in the start state that builds no graph, and end it after the batch |
| One-way reports arrive out of order or after the barrier | 3b.4 (a test sends 10 000 numbered reports from four threads) | Make reports synchronous; costs one call per frame of the map |
| The cost of timer calls (R4) or of snapshots (R6) breaks the budget | 3b.6 | The shared-memory sequence of R4; node-level differences instead of whole snapshots |
| Code holds nodes across actions in ways the strict run does not reach (emulator-only steps) | stage 2 step 10, then 3b | The driver fails loudly with `StaleNode`; fix the holder |
| Stage 2 changes timing on the in-process emulator runner although the JVM is green (the main thread's hops in `settle`) | the pushes of stage 2 | `LocalAppTime.settle(0)` must make exactly today's two calls; compare `phasesMs` before and after |
| Robolectric cannot run the view-based loopback | 3a.5 | Loopback proves the codec, the staleness and the seam; views and touch are proven in 3b only |
| `SharedMemory` in a `Bundle` across the two packages is refused by SELinux on one API level | 3a.1 cannot see it; 3b.2 | A pipe (`ParcelFileDescriptor.createPipe`) for large payloads |
| The stub reads the world in more places than the eleven found by `grep` | 3b.5 | Each becomes a `world.stub` call; the self-test's results name the stage |
