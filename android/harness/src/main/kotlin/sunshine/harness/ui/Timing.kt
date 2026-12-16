package sunshine.harness.ui

import java.util.WeakHashMap
import sunshine.app.data.Resolution
import sunshine.app.engine.TimedView
import sunshine.app.engine.Work
import sunshine.app.engine.WorkRun
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Platform
import sunshine.app.testhook.KeptTileKind
import sunshine.core.LatLon
import sunshine.harness.geo.Position
import sunshine.harness.geo.TileKeyH
import sunshine.harness.run.DateTime
import sunshine.harness.run.Params
import sunshine.harness.run.ScenarioRun
import sunshine.harness.run.StepFailed
import sunshine.harness.world.Servers

/**
 * The timing steps (STEPS.md 6.16, steps 194 to 198; design D6.3): works run through the app's
 * own code (`AppGraph.works`, STEPS.md 4.6 item 6), not through the screen, and measured by the
 * app's own stopwatch ([WorkRun.nanos]: real time, without the waits for tiles).
 *
 * A measurement (step 195) runs the work [UNCOUNTED] times uncounted, the first of them cold, and
 * then [COUNTED] times; it is the median of the counted runs. Cold: when the app is not running
 * (the timing scenarios start no app), the app's object graph is built anew before the first run,
 * so that nothing is held in memory and only what is stored is (BUDGET-5: "with nothing stored");
 * what the scenario states (horizons, the sun) is written into it as a launch would. The cold run
 * records the elevation tiles that it reads (step 198): those it requests from the elevation
 * server, by the request log, and those it reads from storage, by the storage's read log (the
 * hook's kept reads). The later runs find the tiles held unless they are unavailable (6.16). The
 * graph that a measurement built is dropped when the scenario ends. While a run waits for tiles,
 * S advances from due instant to due instant, at most [MAX_WAIT_MS].
 *
 * The self-test's stub has no app: it lends its own works ([standIn]) by the run's platform.
 */
class Timing(private val run: ScenarioRun) {
    /** One measurement: the work, its counted runs in ns, their median, the tiles of its cold run. */
    class Measurement(val work: Work, val runsNanos: List<Long>, val medianNanos: Long, val coldTiles: Set<TileKeyH>)

    /** What starts a work: the app's `Works.start`, or the stub's stand-in. */
    fun interface Starter {
        fun start(work: Work, view: TimedView, done: (Result<WorkRun>) -> Unit): Cancellable
    }

    /** The view of step 194, once set. */
    var view: TimedView? = null
        private set

    private val measurements = LinkedHashMap<String, Measurement>()
    private var dropAtEnd = false

    /** Step 194: the timed view (STEPS.md 6.16): its size, map zoom, centre, instant and shade resolution (`Normal` by default). */
    fun setView(widthPt: Double, heightPt: Double, zoom: Double, centre: Position, at: DateTime, resolution: String?) {
        if (widthPt <= 0 || heightPt <= 0) {
            throw StepFailed("a timed view of ${Gestures.fmt(widthPt)} × ${Gestures.fmt(heightPt)} pt has no area")
        }
        val instant =
            try {
                run.world.clock.resolve(at)
            } catch (e: IllegalArgumentException) {
                throw StepFailed(e.message ?: e.toString())
            }
        view = TimedView(widthPt, heightPt, zoom, LatLon(centre.lat, centre.lon), instant, resolution(resolution))
    }

    /** Runs [work] (a `{work}` of STEPS.md 6.16) and returns the median of its counted runs, in ns. */
    fun measure(work: String): Long = measure(work, null).medianNanos

    /** Step 195: measures [work] and keeps it under [label] (null: not kept). */
    fun measure(work: String, label: String?): Measurement {
        val timed = view ?: throw StepFailed("no timed view is set: step 194 comes before a measurement (STEPS.md 6.16)")
        val w = workOf(work)
        if (label != null && label in measurements) throw StepFailed("the measurement `$label` is taken already in this scenario")
        val starter = coldStart()
        val log = run.world.log
        val sentBefore = log.all().size
        val keptBefore = run.world.hook.keptReads.size
        once(w, timed, starter, work)
        val requested = log.all().drop(sentBefore).filter { it.server == Servers.ELEVATION }.mapNotNull { it.tile }
        val kept = run.world.hook.keptReads.drop(keptBefore).filter { it.kind == KeptTileKind.ELEVATION }
            .map { TileKeyH(it.key.z, it.key.x, it.key.y) }
        val cold = (requested + kept).toSet()
        repeat(UNCOUNTED - 1) { once(w, timed, starter, work) }
        val runs = (1..COUNTED).map { once(w, timed, starter, work).nanos }
        val m = Measurement(w, runs, median(runs), cold)
        if (label != null) measurements[label] = m
        return m
    }

    /** The measurement [label] of step 195. */
    fun measurement(label: String): Measurement = measurements[label] ?: throw StepFailed(
        "no measurement `$label` in this scenario" +
            (if (measurements.isEmpty()) "" else " (there are ${measurements.keys.joinToString(", ") { "`$it`" }})")
    )

    /** The starter of a measurement, after the graph is built anew when the app is not running. */
    private fun coldStart(): Starter {
        val process = run.device.process
        val app = process.app
        if (!process.running) {
            run.appCode {
                run.device.main.run {
                    val graph = app.rebuildGraph()
                    run.world.horizons.applyTo(graph.overrides)
                }
            }
            if (!dropAtEnd) {
                dropAtEnd = true
                run.frames.atClose { if (!process.running) run.device.main.run { app.endProcess() } }
            }
        }
        val platform = run.platform ?: throw StepFailed("the app's platform is not built, so its works cannot run")
        standInFor(platform)?.let { return it }
        return Starter { w, v, done -> app.graph.works.start(w, v, done) }
    }

    /** One run of [work]: started on the main thread, waited for at idle, S advanced while it waits for tiles. */
    private fun once(work: Work, timed: TimedView, starter: Starter, text: String): WorkRun {
        var result: Result<WorkRun>? = null
        val handle = run.appCode { run.device.main.run { starter.start(work, timed) { result = it } } }
        val clock = run.world.clock.s
        val start = clock.nowMs()
        while (true) {
            run.waitIdle()
            result?.let { r ->
                return r.getOrElse { e -> throw StepFailed("$text failed: ${e.message ?: e}") }
            }
            val due = clock.nextDueMs()
            if (due == null || due - start > MAX_WAIT_MS) {
                run.appCode { run.device.main.run { handle.cancel() } }
                throw StepFailed(
                    "$text did not end: the app is idle" +
                        (if (due == null) " with nothing due on S" else " and nothing ends it within ${MAX_WAIT_MS / 1000} s of S")
                )
            }
            run.advanceTo(due)
        }
    }

    companion object {
        /** The runs that are not counted, the cold one first (design D6.3). */
        const val UNCOUNTED = 2

        /** The runs whose median is the measurement (design D6.3). */
        const val COUNTED = 5

        /** The longest that a run may wait for tiles, in ms of S. */
        const val MAX_WAIT_MS = 300_000L

        private val standIns = WeakHashMap<Platform, Starter>()

        /** The self-test's stub lends its works for the run whose platform is [platform] (the stub has no app). */
        fun standIn(platform: Platform, starter: Starter) {
            synchronized(standIns) { standIns[platform] = starter }
        }

        private fun standInFor(platform: Platform): Starter? = synchronized(standIns) { standIns[platform] }

        /** The work of a `{work}` text (STEPS.md 6.16), in the order of `Params.WORKS`. */
        fun workOf(text: String): Work {
            val i = Params.WORKS.indexOf(text)
            if (i < 0) throw StepFailed("`$text` is not a work of STEPS.md 6.16")
            return Work.entries[i]
        }

        /** The shade resolution of step 194's text: `Fast`, `Normal` (the default) or `Detailed` (OVL-9). */
        fun resolution(text: String?): Resolution = when (text) {
            null, "Normal" -> Resolution.NORMAL
            "Fast" -> Resolution.FAST
            "Detailed" -> Resolution.DETAILED
            else -> throw StepFailed("`$text` is not a shade resolution of a timed view (`Fast`, `Normal` or `Detailed`)")
        }

        /** The median: the middle value, or the mean of the two middle values. */
        fun median(values: List<Long>): Long {
            require(values.isNotEmpty()) { "no values" }
            val s = values.sorted()
            val m = s.size / 2
            return if (s.size % 2 == 1) s[m] else (s[m - 1] + s[m]) / 2
        }

        /** ns as ms, as messages name them. */
        fun ms(nanos: Long): String = java.math.BigDecimal(nanos).movePointLeft(6).setScale(3, java.math.RoundingMode.HALF_UP)
            .stripTrailingZeros().toPlainString()
    }
}
