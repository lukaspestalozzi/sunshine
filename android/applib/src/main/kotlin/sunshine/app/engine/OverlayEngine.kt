package sunshine.app.engine

import androidx.compose.runtime.State
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.snapshots.SnapshotStateObserver
import java.time.LocalDate
import java.time.ZoneId
import java.util.concurrent.atomic.AtomicInteger
import sunshine.app.data.AppService
import sunshine.app.data.Connectivity
import sunshine.app.data.ElevationStore
import sunshine.app.data.Resolution
import sunshine.app.data.Settings
import sunshine.app.data.TileSource
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Platform
import sunshine.app.platform.Stopwatch
import sunshine.app.testhook.Computation
import sunshine.app.testhook.ComputationKind
import sunshine.core.CELL_UNKNOWN
import sunshine.core.Cancel
import sunshine.core.CellStates
import sunshine.core.Day
import sunshine.core.OverlayGrid
import sunshine.core.OverlaySweep
import sunshine.core.StepState
import sunshine.core.SunEdge
import sunshine.core.SunState
import sunshine.core.TileKey
import sunshine.core.TileLoader
import sunshine.core.TileTerrain
import sunshine.core.ViewArea
import sunshine.core.cellState
import sunshine.core.dayOf
import sunshine.core.fromWorld
import sunshine.core.nearestStep
import sunshine.core.overlayGrid
import sunshine.core.steps
import sunshine.core.sunEdge
import sunshine.core.sunPosition
import sunshine.core.toWorld

/** Below this map zoom `Sun & shade` draws and computes nothing (OVL-2). */
const val OVERLAY_MIN_ZOOM = 11.0

/** The texts of the status card's notice (OVL-2, OVL-6; the website's decision 14). */
object OverlayTexts {
    const val ZOOM_IN = "Zoom in to see sun and shade"
    const val COMPUTING = "Computing sun and shade …"
    const val FAILED = "Sun and shade could not be computed."
}

/**
 * A day of the overlay as OVL-8 keeps it: the resting area (its centre, zoom and size: the website's
 * E12), the date in its zone, and the resolution (OVL-9). Equal days are the same day.
 */
data class OverlayDayKey(val area: ViewArea, val date: LocalDate, val zone: ZoneId, val resolution: Resolution) {
    /** The day's name for the hook (STEPS 3.3: equal for equal days). */
    val id: String
        get() = "$date ${zone.id} ${area.center.lat},${area.center.lon} z${area.zoom} ${area.widthPt}x${area.heightPt} " +
            "${resolution.cellPt} pt ${resolution.stepMinutes} min"
}

/** The overlay that the map draws (OVL-5, OVL-6): one step's cells, the start of that step, and the resolution and day that made it. */
class ShownOverlay(val cells: CellStates, val stepMs: Long, val resolution: Resolution, val day: OverlayDayKey)

/**
 * The strip from the overlay (INFO-6): with `Sun & shade` at rest at zoom 11 or more, for each step
 * of the day ([starts], the same steps as the tape's), night where the sun's upper edge is at or
 * below 0° at the crosshair, else the state of the overlay cell under the crosshair, or not computed
 * yet; and the progress, the share of the day's steps that are ready to show, rounded down.
 */
class OverlayStripState(val starts: LongArray, val states: List<StepState>, val percent: Int)

/**
 * CFG-4's `Day state` (the website's decision 15): the steps of the shown day that are ready, the
 * resolution, the resting area, the share of the computed cells that were reused from a kept day
 * (null before any), and the number of kept days.
 */
data class OverlayDayState(
    val ready: Int,
    val steps: Int,
    val resolution: Resolution,
    val area: ViewArea,
    val reusedPercent: Double?,
    val keptDays: Int
)

/**
 * The `Sun & shade` overlay (OVL-1 to OVL-9, design D4.11).
 *
 * - **The toggle** ([enabled], [setEnabled]): `Off` at every launch ([launch], STATE-3); a return
 *   after the platform ended the app sets the saved choice through [setEnabled] (VIEW-4). With
 *   `Off` nothing is computed or requested, and nothing is shown (OVL-1).
 * - **Zoom** (OVL-2): below [OVERLAY_MIN_ZOOM] nothing is computed or drawn, the previous overlay is
 *   removed at once (the website's decision 30) and the notice asks to zoom in.
 * - **Days** (OVL-8): a day is the resting area, the date and the resolution ([OverlayDayKey]). Its
 *   cells lie on the lattice of [overlayGrid]; each step's sun is the sun at the view's centre at the
 *   step's start (OVL-3). Computed days are kept, partial ones included, the least recently used
 *   dropped first beyond [KEPT_BYTES] and [KEPT_DAYS], never the day shown. Night steps share one
 *   array of cells.
 * - **The selected time** (OVL-6): at rest, its step is computed first, on every compute thread
 *   ([Compute], `Priority.SELECTED`: [OverlaySweep] prepared on one, its lines split over all). A
 *   move, an older selected step, or leaving the day cancels it. Until the new overlay is ready,
 *   the previous one stays ([shown]) and moves with the map.
 * - **The whole day** (OVL-7): once the selected step is shown, the day's other steps are computed
 *   one job each with `Priority.BACKGROUND` (at most half the threads), nearest to the selected
 *   step first, later before earlier. A change of time within the day keeps that work; a move, a
 *   change of date or resolution, or `Off` stops it, and the computed steps are kept. No step of a
 *   day is computed twice (step 242), except a step with unknown cells, which is computed again
 *   when its day is shown while online or the network returns (OVL-6, OVL-8); the end of such a
 *   step's computation says so (`Computation.unknownCells`).
 * - **Reuse** (OVL-8): a step takes over the sun and shade cells of the same step of the kept day
 *   of the same date, zone and resolution on the same lattice (the same zoom, never a lower one)
 *   used most recently.
 * - **The notice** ([notice]): `Zoom in …` below zoom 11; `Computing …` while part of the view
 *   lacks the overlay of the selected step at the current resolution; the website's decision 14's
 *   text where the selected step could not be computed.
 * - **The strip** ([strip], INFO-6) and CFG-4's day state ([dayState]) follow the day at rest and
 *   keep their values while the camera moves.
 * - **Timings** ([Stats]): each selected step's duration and tiles (`overlay`), and a day computed
 *   in one go from its first step (`whole day`).
 *
 * It starts with the app's first time in front ([onForeground]), so that a graph that no screen
 * shows computes nothing. [work] runs the works of STEPS 6.16 for [Works]. Main thread, except
 * [work], which runs on a compute thread.
 */
class OverlayEngine(
    private val platform: Platform,
    private val camera: CameraInput,
    private val selection: SelectionInput,
    private val settings: Settings,
    private val connectivity: Connectivity,
    private val elevation: ElevationStore,
    private val compute: Compute,
    private val stats: Stats
) : AppService {
    private val current = mutableStateOf(false)
    private val shownState = mutableStateOf<ShownOverlay?>(null)
    private val noticeState = mutableStateOf<String?>(null)
    private val stripState = mutableStateOf<OverlayStripState?>(null)
    private val dayStateValue = mutableStateOf<OverlayDayState?>(null)

    /** The toggle's choice (OVL-1): true for `Sun & shade`, false for `Off`, which every launch starts with. */
    val enabled: State<Boolean> = current

    /** The overlay that the map draws now; null: none. It may belong to an earlier view or time until its replacement is ready (OVL-6). */
    val shown: State<ShownOverlay?> = shownState

    /** The status card's notice (OVL-2, OVL-6), or null for none. */
    val notice: State<String?> = noticeState

    /** The strip's states and progress from the overlay (INFO-6); null where the strip follows the crosshair's own states. */
    val strip: State<OverlayStripState?> = stripState

    /** CFG-4's `Day state`; null while no day is shown. */
    val dayState: State<OverlayDayState?> = dayStateValue

    private var started = false
    private var closed = false

    /** The kept days, the least recently used first. */
    private val days = LinkedHashMap<OverlayDayKey, KeptDay>(16, 0.75f, true)

    /** The day at rest that is shown now; null while moving, `Off` or below zoom 11. */
    private var currentDay: KeptDay? = null

    private var retriesSeen = elevation.retries.value
    private var resolutionSeen: Resolution? = null
    private val shownListeners = ArrayList<() -> Unit>()

    private val cameraSubscription: Cancellable = camera.listen { update() }
    private val selectionSubscription: Cancellable = selection.listen { update() }
    private val networkSubscription: Cancellable =
        connectivity.listen {
            // After the app's own listeners (ElevationStore counts up its retries).
            platform.tasks.post("overlay: network changed") { networkChanged() }
        }
    private val observer = SnapshotStateObserver { change -> platform.tasks.post("overlay: settings changed", change) }
    private val settingsChanged: (OverlayEngine) -> Unit = { followSettings() }
    private var observing = false

    /** Chooses `Sun & shade` or `Off` (OVL-1). */
    fun setEnabled(on: Boolean) {
        if (closed || current.value == on) return
        current.value = on
        update()
    }

    /** A launch (STATE-3): the overlay starts `Off`; computed days may stay. */
    fun launch() = setEnabled(false)

    /** Calls [listener] on the main thread after each change of [shown]. */
    fun listen(listener: () -> Unit): Cancellable {
        shownListeners += listener
        return Cancellable { shownListeners -= listener }
    }

    override fun onForeground() {
        if (started || closed) return
        started = true
        observer.start()
        observing = true
        followSettings()
        update()
    }

    override fun close() {
        closed = true
        cameraSubscription.cancel()
        selectionSubscription.cancel()
        networkSubscription.cancel()
        if (observing) {
            observer.stop()
            observing = false
        }
        observer.clear()
        currentDay = null
        for (day in days.values) stop(day)
        days.clear()
        shownListeners.clear()
    }

    // --- following the app ---------------------------------------------------------------------------------

    /** Follows the resolution of the stored settings (OVL-9): a change computes the day again, the selected time first. */
    private fun followSettings() {
        if (closed) return
        var resolution: Resolution? = null
        observer.observeReads(this, settingsChanged) { resolution = settings.values.value.resolution }
        if (resolution == resolutionSeen) return
        resolutionSeen = resolution
        update()
    }

    /** The network returned (`ElevationStore.retries` counted up): the shown day's steps with unknown cells are computed again (OVL-6, OVL-8). */
    private fun networkChanged() {
        val retries = elevation.retries.value
        if (retries == retriesSeen) return
        retriesSeen = retries
        if (!started || closed) return
        currentDay?.markUnknownStale()
        update()
    }

    /** Brings everything in line with the toggle, the camera, the selected time and the resolution. Idempotent. */
    private fun update() {
        if (!started || closed) return
        if (!current.value) {
            leaveDay()
            setShown(null)
            noticeState.value = null
            stripState.value = null
            dayStateValue.value = null
            return
        }
        if (camera.camera.value.zoom < OVERLAY_MIN_ZOOM) {
            leaveDay()
            setShown(null)
            noticeState.value = OverlayTexts.ZOOM_IN
            stripState.value = null
            dayStateValue.value = null
            return
        }
        val resolution = settings.values.value.resolution
        val selectedDay = selection.day.value
        val instant = selection.instant.value
        val area = camera.area.value
        if (!camera.atRest.value || area.widthPt <= 0.0 || area.heightPt <= 0.0) {
            // Moving: the work stops; the previous overlay moves with the map; the strip keeps its states.
            leaveDay()
            val step = nearestStep(selectedDay, resolution.stepMinutes, instant)
            noticeState.value = if (covers(shownState.value, area, resolution, step)) null else OverlayTexts.COMPUTING
            return
        }
        val key = OverlayDayKey(area, selectedDay.date, selectedDay.zone, resolution)
        val day = days[key] ?: KeptDay(key, selectedDay).also { days[key] = it }
        if (day !== currentDay) enter(day)
        if (day.size == 0) {
            noticeState.value = null
            publish(day)
            return
        }
        val index = day.indexOf(instant)
        day.selected = index
        // A newer cause cancels the running computation of the selected time (OVL-6).
        for (run in day.runs.values.toList()) {
            if (run.priority == Priority.SELECTED && run.index != index) run.cancel()
        }
        val cells = day.cells[index]
        if (cells != null) setShown(day.shownAt(index))
        if ((cells == null || day.stale[index]) && !day.failed[index]) ensureSelected(day, index)
        fillBackground(day)
        noticeState.value = when {
            covers(shownState.value, area, resolution, day.steps[index]) -> null
            day.failed[index] -> OverlayTexts.FAILED
            else -> OverlayTexts.COMPUTING
        }
        publish(day)
    }

    /** [day] becomes the day at rest: the previous day's work stops; a day with unknown cells is computed again while online (OVL-8). */
    private fun enter(day: KeptDay) {
        currentDay?.let { stop(it) }
        currentDay = day
        day.failed.fill(false)
        if (connectivity.online.value) day.markUnknownStale()
        day.session = if (!day.complete()) Session(platform.clock.stopwatch(), fresh = day.computed == 0) else null
        trim()
    }

    /** No day is at rest any more (a move, `Off`, below zoom 11): its work stops, its cells are kept. */
    private fun leaveDay() {
        val day = currentDay ?: return
        currentDay = null
        stop(day)
    }

    private fun stop(day: KeptDay) {
        for (run in day.runs.values.toList()) run.cancel()
        day.runs.clear()
        day.session = null
    }

    /** The selected step is computed with every thread: a background job of it that has not begun yet makes way. */
    private fun ensureSelected(day: KeptDay, index: Int) {
        val running = day.runs[index]
        if (running != null) {
            if (running.priority == Priority.SELECTED || running.began) return
            running.cancel()
        }
        StepRun(day, index, Priority.SELECTED).start()
    }

    /** Once the selected step is shown, the day's other steps in the background, nearest first, at most half the threads (OVL-7). */
    private fun fillBackground(day: KeptDay) {
        if (day !== currentDay || day.cells[day.selected] == null) return
        var running = day.runs.values.count { it.priority == Priority.BACKGROUND }
        while (running < compute.backgroundThreads) {
            val next = day.nextBackground() ?: return
            StepRun(day, next, Priority.BACKGROUND).start()
            running++
        }
    }

    /** Whether [overlay] covers the whole view [area] with the step at [stepMs] at [resolution], on the lattice of the view's zoom (OVL-6). */
    private fun covers(overlay: ShownOverlay?, area: ViewArea, resolution: Resolution, stepMs: Long): Boolean {
        if (overlay == null || overlay.stepMs != stepMs || overlay.resolution != resolution) return false
        val grid = overlay.cells.grid
        if (grid.zoom != area.zoom) return false
        val c = toWorld(area.center, area.zoom)
        val eps = 1e-6
        return grid.westPt(0) <= c[0] - area.widthPt / 2 + eps &&
            grid.westPt(grid.columns) >= c[0] + area.widthPt / 2 - eps &&
            grid.northPt(0) <= c[1] - area.heightPt / 2 + eps &&
            grid.northPt(grid.rows) >= c[1] + area.heightPt / 2 - eps
    }

    private fun setShown(overlay: ShownOverlay?) {
        val before = shownState.value
        if (before === overlay) return
        if (before != null && overlay != null && before.cells === overlay.cells && before.day == overlay.day) return
        shownState.value = overlay
        for (listener in shownListeners.toList()) listener()
    }

    /** The strip and the day state of [day]. */
    private fun publish(day: KeptDay) {
        val states = day.stripStates()
        val percent = if (day.size == 0) 100 else day.ready() * 100 / day.size
        val before = stripState.value
        if (before == null || before.starts !== day.steps || before.percent != percent || before.states != states) {
            stripState.value = OverlayStripState(day.steps, states, percent)
        }
        val reused = if (day.decidedCells == 0L) null else day.reusedCells * 100.0 / day.decidedCells
        dayStateValue.value = OverlayDayState(day.ready(), day.size, day.key.resolution, day.key.area, reused, days.size)
    }

    /** Drops the least recently used kept days beyond the bounds (BUDGET-6), never the day shown. */
    private fun trim() {
        var bytes = days.values.sumOf { it.bytes }
        val iterator = days.values.iterator()
        while (iterator.hasNext() && (bytes > KEPT_BYTES || days.size > KEPT_DAYS)) {
            val day = iterator.next()
            if (day === currentDay) continue
            stop(day)
            bytes -= day.bytes
            iterator.remove()
        }
    }

    /**
     * The cells that a step of [day] may take over (OVL-8): the same step of the kept day used most
     * recently with the same date, zone and resolution, on the same lattice, whose cells overlap.
     */
    private fun reuseFor(day: KeptDay, index: Int): CellStates? {
        val stepMs = day.steps[index]
        var found: CellStates? = null
        for (other in days.values) {
            if (other === day || other.key.date != day.key.date || other.key.zone != day.key.zone) continue
            if (other.key.resolution != day.key.resolution || !other.grid.sameLattice(day.grid)) continue
            val i = other.indexOfStart(stepMs)
            if (i < 0) continue
            val cells = other.cells[i] ?: continue
            if (cells.sun?.night == true || !overlaps(other.grid, day.grid)) continue
            found = cells // the later in the order, the more recently used
        }
        return found
    }

    // --- the computation of a step -------------------------------------------------------------------------

    /** The prepared sweep of a step, or its outcome where one job did it all. */
    private class Prepared(
        val sweep: OverlaySweep,
        val meter: Meter,
        val loader: ElevationStore.Recording,
        val reuse: CellStates?,
        val outcome: StepOutcome?
    )

    /**
     * One step's computation: a job that prepares its sweep, then, for the selected time, its lines
     * split over every compute thread. The hook hears its start when the first job begins and its end
     * once (Compute reports it, except where the lines' jobs are cancelled or fail: then this run).
     */
    private inner class StepRun(val day: KeptDay, val index: Int, val priority: Priority) {
        private val stepMs = day.steps[index]
        private val computation = Computation(ComputationKind.SUN_AND_SHADE, day.key.id, stepMs)
        private val handles = ArrayList<Cancellable>()
        private var cancelled = false
        private var completed = false
        private var lines = false

        /** Whether its first job has begun on a compute thread. */
        @Volatile var began = false
            private set

        fun start() {
            day.runs[index] = this
            val reuse = reuseFor(day, index)
            val loader = elevation.loader(if (priority == Priority.SELECTED) ElevationPriority.OVERLAY else ElevationPriority.BACKGROUND)
            val parts = if (priority == Priority.SELECTED) compute.threads else 1
            val grid = day.grid
            if (priority == Priority.SELECTED && day.night[index]) {
                night(loader, grid, reuse)
                return
            }
            handles +=
                compute.run(
                    "overlay ${if (priority == Priority.SELECTED) "selected" else "background"}",
                    priority,
                    JobOptions<Prepared>(
                        computation,
                        ended = { p -> p.outcome?.let { computation.copy(unknownCells = it.unknown) } },
                        failed = { failed() }
                    ),
                    { cancel ->
                        began = true
                        prepare(loader, grid, reuse, parts, cancel)
                    }
                ) { prepared(it) }
        }

        /**
         * The selected time at night (SKY-4): all shade, no tile read, made at once on the main thread
         * (BUDGET-4: at most 20 ms). On a compute thread it would wait while every thread is held by
         * a calculation that waits for its tiles (the crosshair's altitude, horizon and sun direction
         * take three); the final step of a tape drag is shown all the same (OVL-6). Reported to the
         * hook as any computation.
         */
        private fun night(loader: ElevationStore.Recording, grid: OverlayGrid, reuse: CellStates?) {
            began = true
            platform.hook?.computationStarted(computation, platform.clock.nowMs())
            val outcome = requireNotNull(prepare(loader, grid, reuse, 1) { false }.outcome)
            platform.hook?.computationEnded(computation.copy(unknownCells = outcome.unknown), platform.clock.nowMs(), finished = true)
            complete(outcome)
        }

        fun cancel() {
            if (completed || cancelled) return
            cancelled = true
            for (handle in handles) handle.cancel()
            if (day.runs[index] === this) day.runs.remove(index)
            // While its lines run, no job of Compute names the computation: its end is reported here.
            if (lines) platform.hook?.computationEnded(computation, platform.clock.nowMs(), finished = false)
        }

        /** On a compute thread: the sweep prepared; all of it where one job suffices. */
        private fun prepare(loader: ElevationStore.Recording, grid: OverlayGrid, reuse: CellStates?, parts: Int, cancel: Cancel): Prepared {
            val meter = Meter(platform.clock.stopwatch(), loader)
            val sweep = OverlaySweep(TileTerrain(meter), grid, overlaySun(stepMs, grid), reuse)
            sweep.prepare(cancel)
            if (parts <= 1 || sweep.lineCount < parts * MIN_LINES_PER_PART) {
                sweep.computeLines(0, sweep.lineCount, cancel)
                return Prepared(sweep, meter, loader, reuse, outcomeOf(sweep, meter, loader, reuse))
            }
            return Prepared(sweep, meter, loader, reuse, null)
        }

        /** On the main thread: done, or the lines split over every compute thread. */
        private fun prepared(p: Prepared) {
            if (cancelled) return
            p.outcome?.let {
                complete(it)
                return
            }
            lines = true
            val count = p.sweep.lineCount
            val parts = compute.threads
            val remaining = AtomicInteger(parts)
            for (k in 0 until parts) {
                val from = (count.toLong() * k / parts).toInt()
                val to = (count.toLong() * (k + 1) / parts).toInt()
                handles +=
                    compute.run(
                        "overlay lines",
                        priority,
                        JobOptions<StepOutcome?>(
                            ended = { outcome -> outcome?.let { computation.copy(unknownCells = it.unknown) } },
                            failed = { failed() }
                        ),
                        { cancel ->
                            p.sweep.computeLines(from, to, cancel)
                            if (remaining.decrementAndGet() == 0) outcomeOf(p.sweep, p.meter, p.loader, p.reuse) else null
                        }
                    ) { outcome -> if (outcome != null) complete(outcome) }
            }
        }

        private fun complete(outcome: StepOutcome) {
            if (cancelled || completed) return
            completed = true
            if (day.runs[index] === this) day.runs.remove(index)
            day.store(index, outcome)
            trim()
            if (priority == Priority.SELECTED) stats.record(Measured.OVERLAY, outcome.duration, outcome.tiles)
            day.session?.let { session ->
                session.tilesNanos += outcome.duration.tilesNanos
                if (day.complete()) {
                    if (session.fresh) {
                        val total = session.stopwatch.elapsedNanos()
                        stats.record(Measured.WHOLE_DAY, Duration(total, session.tilesNanos.coerceAtMost(total)))
                    }
                    day.session = null
                }
            }
            update()
        }

        /** The work threw: the step could not be computed (the website's decision 14). */
        private fun failed() {
            if (cancelled || completed) return
            cancel()
            day.failed[index] = true
            update()
        }
    }

    // --- kept days -----------------------------------------------------------------------------------------

    /** A whole day computed in one go from its first step, for the `whole day` timing. */
    private class Session(val stopwatch: Stopwatch, val fresh: Boolean) {
        var tilesNanos = 0L
    }

    /** A kept day (OVL-8): its steps' cells, as far as computed, and the work on it. */
    private inner class KeptDay(val key: OverlayDayKey, day: Day) {
        val grid: OverlayGrid = overlayGrid(key.area, key.resolution.cellPt)
        val steps: LongArray = steps(day, key.resolution.stepMinutes)
        val size: Int get() = steps.size
        private val zoneDay = day

        val cells = arrayOfNulls<CellStates>(steps.size)
        val unknown = BooleanArray(steps.size)
        val stale = BooleanArray(steps.size)
        val failed = BooleanArray(steps.size)

        /** Night at the crosshair, the view's centre (INFO-6; the overlay's sun is the same, OVL-3). */
        val night = BooleanArray(steps.size) { overlaySun(steps[it], grid).night }

        /** The state of the cell under the crosshair, per computed step. */
        val crosshair = arrayOfNulls<SunState>(steps.size)
        private val shownSteps = arrayOfNulls<ShownOverlay>(steps.size)

        val runs = HashMap<Int, StepRun>()
        var selected = 0
        var computed = 0
        var bytes = 0L
        var reusedCells = 0L
        var decidedCells = 0L
        var session: Session? = null
        private var nightPacked: ByteArray? = null
        private val stepBytes = LongArray(steps.size)

        fun indexOf(instantMs: Long): Int {
            val step = nearestStep(zoneDay, key.resolution.stepMinutes, instantMs)
            val i = indexOfStart(step)
            return if (i >= 0) i else nearestIndex(instantMs)
        }

        fun indexOfStart(stepMs: Long): Int = java.util.Arrays.binarySearch(steps, stepMs).coerceAtLeast(-1)

        private fun nearestIndex(instantMs: Long): Int {
            var best = 0
            for (i in steps.indices) if (kotlin.math.abs(steps[i] - instantMs) < kotlin.math.abs(steps[best] - instantMs)) best = i
            return best
        }

        fun shownAt(index: Int): ShownOverlay {
            val cellsNow = requireNotNull(cells[index])
            val made = shownSteps[index]
            if (made != null && made.cells === cellsNow) return made
            return ShownOverlay(cellsNow, steps[index], key.resolution, key).also { shownSteps[index] = it }
        }

        fun store(index: Int, outcome: StepOutcome) {
            var made = outcome.cells
            var size = made.packed.size.toLong()
            if (made.sun?.night == true) {
                // Every night step is all shade (SKY-4): one array serves them all.
                val shared = nightPacked
                if (shared != null && shared.size == made.packed.size) {
                    made = CellStates(grid, shared, made.sun)
                    size = 0
                } else {
                    nightPacked = made.packed
                }
            }
            if (cells[index] == null) computed++
            bytes += size - stepBytes[index]
            stepBytes[index] = size
            cells[index] = made
            unknown[index] = outcome.unknown
            stale[index] = false
            failed[index] = false
            crosshair[index] = outcome.crosshair
            reusedCells += outcome.reused
            decidedCells += grid.cellCount
        }

        fun markUnknownStale() {
            for (i in steps.indices) if (unknown[i]) stale[i] = true
        }

        /** The steps ready to show (INFO-6): computed, or night, which is known at once. */
        fun ready(): Int {
            var n = 0
            for (i in steps.indices) if (cells[i] != null || night[i]) n++
            return n
        }

        /** Every step computed and none to compute again. */
        fun complete(): Boolean = computed == size && stale.none { it }

        fun stripStates(): List<StepState> = List(size) { i ->
            when {
                night[i] -> StepState.NIGHT

                else -> when (crosshair[i]) {
                    SunState.SUN -> StepState.SUN
                    SunState.SHADE -> StepState.SHADE
                    SunState.UNKNOWN -> StepState.UNKNOWN
                    null -> StepState.NOT_COMPUTED
                }
            }
        }

        /** The next step for the background (OVL-7): the nearest to the selected one that needs computing, later before earlier. */
        fun nextBackground(): Int? {
            for (d in 1 until size) {
                for (i in intArrayOf(selected + d, selected - d)) {
                    if (i < 0 || i >= size) continue
                    if ((cells[i] == null || stale[i]) && !failed[i] && runs[i] == null) return i
                }
            }
            return null
        }
    }

    // --- the works of STEPS 6.16 ------------------------------------------------------------------------------

    private val worksLock = Any()
    private var worksKept: Pair<Any, Array<CellStates>>? = null

    /**
     * Runs one of the overlay's works of STEPS 6.16 on the calling compute thread, through the same
     * calculation as the app's steps ([overlayCells]), the elevation tiles from [elevation]:
     *
     * - [Work.OVERLAY]: the step at the view's instant.
     * - [Work.FRESH_DAY]: every step of the view's day in the app's zone, one after the other.
     * - [Work.DAY_AFTER_PAN]: the day of the view panned by half its width to the east, each step
     *   taking over the cells of the same step of the view's own day, which is computed first, untimed,
     *   and kept for the next runs (OVL-8).
     * - [Work.FRESH_DAY_AFTER_PAN]: the panned view's day without a kept day.
     *
     * Its time is the stopwatch without the time spent in the tile loader; its tiles, those that the
     * timed part read. Throws `CancellationException` once [cancel] says so.
     */
    fun work(work: Work, view: TimedView, cancel: Cancel): WorkRun {
        val zone = platform.clock.zone()
        val area = ViewArea(view.center, view.zoom, view.widthPt, view.heightPt)
        val loader = elevation.loader(ElevationPriority.OVERLAY)
        return when (work) {
            Work.OVERLAY -> {
                val meter = Meter(platform.clock.stopwatch(), loader)
                val terrain = TileTerrain(meter)
                overlayCells(terrain, overlayGrid(area, view.resolution.cellPt), view.instantMs, cancel)
                WorkRun(meter.duration().workNanos, terrain.tilesRead())
            }

            Work.FRESH_DAY -> timedDay(loader, area, view, zone, null, cancel)

            Work.DAY_AFTER_PAN -> {
                val before = keptForWorks(view, zone, area, cancel)
                timedDay(loader, pannedArea(area), view, zone, before, cancel)
            }

            Work.FRESH_DAY_AFTER_PAN -> timedDay(loader, pannedArea(area), view, zone, null, cancel)

            else -> throw IllegalArgumentException("the work $work is not the overlay's")
        }
    }

    /** Every step of the day of [view] over [area], each reusing the same step of [reuse] where given; timed. */
    private fun timedDay(
        loader: TileLoader,
        area: ViewArea,
        view: TimedView,
        zone: ZoneId,
        reuse: Array<CellStates>?,
        cancel: Cancel
    ): WorkRun {
        val meter = Meter(platform.clock.stopwatch(), loader)
        val tiles = LinkedHashSet<TileKey>()
        dayCells(meter, area, view, zone, reuse, tiles, cancel)
        return WorkRun(meter.duration().workNanos, tiles)
    }

    /** The view's own day, kept between the runs of [Work.DAY_AFTER_PAN]: the day before the pan. */
    private fun keptForWorks(view: TimedView, zone: ZoneId, area: ViewArea, cancel: Cancel): Array<CellStates> {
        val key = Pair(view, zone)
        synchronized(worksLock) { worksKept?.takeIf { it.first == key }?.let { return it.second } }
        val made = dayCells(elevation.loader(ElevationPriority.OVERLAY), area, view, zone, null, LinkedHashSet(), cancel)
        synchronized(worksLock) { worksKept = key to made }
        return made
    }

    private fun dayCells(
        loader: TileLoader,
        area: ViewArea,
        view: TimedView,
        zone: ZoneId,
        reuse: Array<CellStates>?,
        tiles: MutableSet<TileKey>,
        cancel: Cancel
    ): Array<CellStates> {
        val grid = overlayGrid(area, view.resolution.cellPt)
        val starts = steps(dayOf(view.instantMs, zone), view.resolution.stepMinutes)
        return Array(starts.size) { i ->
            val terrain = TileTerrain(loader)
            val cells = overlayCells(terrain, grid, starts[i], cancel, reuse?.getOrNull(i))
            tiles += terrain.tilesRead()
            cells
        }
    }

    private companion object {
        /** The kept days' cells, at most (BUDGET-6); the day shown stays whatever its size. */
        const val KEPT_BYTES = 64L * 1024 * 1024

        /** The kept days, at most. */
        const val KEPT_DAYS = 32

        /** A selected step's lines are split over the threads only where each part gets at least this many. */
        const val MIN_LINES_PER_PART = 16
    }
}

/** What a step's computation gave: its cells, whether any is unknown, the cell under the crosshair, the cells taken over, its time and tiles. */
internal class StepOutcome(
    val cells: CellStates,
    val unknown: Boolean,
    val crosshair: SunState,
    val reused: Int,
    val duration: Duration,
    val tiles: Map<TileSource, Int>
)

private fun outcomeOf(sweep: OverlaySweep, meter: Meter, loader: ElevationStore.Recording, reuse: CellStates?): StepOutcome {
    val cells = sweep.result()
    val grid = cells.grid
    var unknown = false
    for (i in 0 until grid.cellCount) {
        if (cells.code(i) == CELL_UNKNOWN) {
            unknown = true
            break
        }
    }
    return StepOutcome(cells, unknown, cellState(cells, grid.area.center), reusedCount(reuse, grid), meter.duration(), loader.counts())
}

/** The sun of a step's overlay (OVL-3): the sun at the view's centre at the step's start. */
fun overlaySun(stepMs: Long, grid: OverlayGrid): SunEdge = sunEdge(sunPosition(stepMs, grid.area.center))

/**
 * The cells of one step's overlay (OVL-3, OVL-4), as the app computes them: the sun of [overlaySun],
 * the terrain of [terrain], the sun and shade cells of [reuse] taken over where it lies on the same
 * lattice (OVL-8). Throws `CancellationException` once [cancel] says so.
 */
fun overlayCells(terrain: TileTerrain, grid: OverlayGrid, stepMs: Long, cancel: Cancel, reuse: CellStates? = null): CellStates {
    val sweep = OverlaySweep(terrain, grid, overlaySun(stepMs, grid), reuse)
    sweep.prepare(cancel)
    sweep.computeLines(0, sweep.lineCount, cancel)
    return sweep.result()
}

/** The view [area] panned by half its width to the east (STEPS 6.16, BUDGET-4). */
fun pannedArea(area: ViewArea): ViewArea {
    val c = toWorld(area.center, area.zoom)
    return area.copy(center = fromWorld(c[0] + area.widthPt / 2, c[1], area.zoom))
}

/** Whether two grids on the same lattice share a cell. */
private fun overlaps(a: OverlayGrid, b: OverlayGrid): Boolean = a.firstColumn < b.firstColumn + b.columns &&
    b.firstColumn < a.firstColumn + a.columns &&
    a.firstRow < b.firstRow + b.rows &&
    b.firstRow < a.firstRow + a.rows

/** The cells of [grid] that [reuse] gives in sun or shade: those that [OverlaySweep] takes over. */
private fun reusedCount(reuse: CellStates?, grid: OverlayGrid): Int {
    if (reuse == null || !reuse.grid.sameLattice(grid)) return 0
    val g = reuse.grid
    val dc = g.firstColumn - grid.firstColumn
    val dr = g.firstRow - grid.firstRow
    var n = 0
    for (r in 0 until g.rows) {
        val row = r + dr
        if (row < 0 || row >= grid.rows) continue
        for (c in 0 until g.columns) {
            val column = c + dc
            if (column < 0 || column >= grid.columns) continue
            if (reuse.code(g.index(c, r)) != CELL_UNKNOWN) n++
        }
    }
    return n
}
