package sunshine.app.engine

import androidx.compose.runtime.State
import androidx.compose.runtime.mutableStateOf
import kotlin.math.abs
import sunshine.app.data.AppService
import sunshine.app.data.ElevationStore
import sunshine.app.data.Settings
import sunshine.app.data.TileSource
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Platform
import sunshine.app.testhook.Computation
import sunshine.app.testhook.ComputationKind
import sunshine.core.COMPUTED_SUN
import sunshine.core.Day
import sunshine.core.Horizon
import sunshine.core.HorizonOptions
import sunshine.core.LatLon
import sunshine.core.MINUTE_MS
import sunshine.core.Periods
import sunshine.core.StepState
import sunshine.core.SunEdge
import sunshine.core.SunPosition
import sunshine.core.SunState
import sunshine.core.TileTerrain
import sunshine.core.azimuthsAround
import sunshine.core.edgeState
import sunshine.core.isNight
import sunshine.core.stepStates
import sunshine.core.steps
import sunshine.core.sunEdge
import sunshine.core.sunPeriods
import sunshine.core.sunPosition
import sunshine.core.traceHorizon

/**
 * The step of [Point.steps] in minutes: the finest step of the tape. Every step of the tape and of
 * the overlay (5, 10, 15, 20 or 30 min, INFO-5, OVL-9) is a multiple of it, so each of their steps
 * starts on one of these.
 */
const val POINT_STEP_MINUTES = 5

/**
 * Two crosshair locations that differ by at most this in latitude and in longitude are the same
 * location (INFO-2): a zoom about the crosshair, whose round trip through the map's projection moves
 * the centre by far less, keeps the horizon; any move of the map by a fraction of a pt does not.
 */
const val SAME_LOCATION_DEG = 1e-6

/**
 * The overlay's part of the strip (INFO-6): with `Sun & shade` at zoom 11 or more, the state of the
 * overlay cell under the crosshair in each step of the overlay's day (OVL-3, OVL-7), in the order of
 * [starts] (the selected steps of [day], `Selection.steps`), [StepState.NOT_COMPUTED] for a step not
 * computed yet; null where the overlay does not decide the strip (`Off`, below zoom 11, or a day
 * that is not the overlay's). Called in composition on the main thread: what it reads must be
 * snapshot state, so that the strip follows it. Package 27 gives it ([Point.followOverlay]).
 */
fun interface OverlayStrip {
    fun states(day: Day, starts: LongArray): List<StepState>?
}

/** The sun periods and the strip's states of a day at a location: what [pointDay] gives. */
class PointDay(
    val day: Day,
    /** The sun periods (LIGHT-2): empty where there are none, null where they are unknown. */
    val periods: Periods,
    /** The state of each step of [POINT_STEP_MINUTES] of the day (INFO-6), night included. */
    val states: List<StepState>
)

/**
 * The sun periods and the states of the [POINT_STEP_MINUTES] steps of [day] at [p] with [horizon]
 * (LIGHT-2, INFO-6), with the computed sun (SKY-1): the app's one way to them, for [Point] and the
 * timing work (`Works`, STEPS 6.16). Null [horizon]: no ground height, unknown wherever the sun is
 * up. Runs on a compute thread (BUDGET-4: at most 50 ms on the reference device).
 */
fun pointDay(day: Day, p: LatLon, horizon: Horizon?): PointDay =
    PointDay(day, sunPeriods(day, p, horizon, COMPUTED_SUN), stepStates(day, POINT_STEP_MINUTES, p, horizon, COMPUTED_SUN).asList())

/**
 * Whether the sun's upper edge is at or below 0° at the start of each [POINT_STEP_MINUTES] step of
 * [day] at [p] (SKY-4): night, known at once without terrain (INFO-6). A few hundred sun positions:
 * well under a millisecond, on the main thread.
 */
fun nightSteps(day: Day, p: LatLon): BooleanArray {
    val starts = steps(day, POINT_STEP_MINUTES)
    return BooleanArray(starts.size) { k -> isNight(sunPosition(starts[k], p)) }
}

/**
 * The share of [states] that is ready to show, in whole percent rounded down (INFO-6): every state
 * but [StepState.NOT_COMPUTED]; 0 for no steps.
 */
fun progressPercent(states: List<StepState>): Int {
    if (states.isEmpty()) return 0
    val ready = states.count { it != StepState.NOT_COMPUTED }
    return (ready * 100L / states.size).toInt()
}

/** The badge's state (INFO-7) for a state of LIGHT-1 by day. */
fun stepStateOf(state: SunState): StepState = when (state) {
    SunState.SUN -> StepState.SUN
    SunState.SHADE -> StepState.SHADE
    SunState.UNKNOWN -> StepState.UNKNOWN
}

/**
 * Sunshine at the crosshair (INFO-2, INFO-6 to INFO-8, INFO-10, LIGHT-1, LIGHT-2, STATE-1).
 *
 * - **The rest location.** Everything but the sun belongs to the location where the camera last
 *   came to rest ([rest]). A rest at another location ([SAME_LOCATION_DEG]) starts over; a zoom,
 *   a date or a time does not compute the horizon again (INFO-2). While the crosshair is away from
 *   the rest location (the map moves) its jobs are cancelled, the headline and the badge load
 *   ([periods] null, [state] `NOT_COMPUTED` unless it is night) and the strip keeps its states
 *   (INFO-6, INFO-8).
 * - **Night at once.** At rest, and at each change of day, the night of each step is known from
 *   the sun alone ([nightSteps]): the strip shows it before any terrain (INFO-6).
 * - **The horizon.** One job on [Compute] with the horizon's priority among the elevation tiles,
 *   reported to the hook as the crosshair's horizon computation: the stated horizon of [Overrides],
 *   else the whole horizon traced from the terrain, which waits for its tiles as they arrive
 *   (TERR-4, TERR-5). Its time and tiles go to [Stats].
 * - **The state before the periods** (the website's decision 17): while the whole horizon is
 *   computed, a trace of the grid azimuths around the sun's alone, with a higher priority among the
 *   elevation tiles, gives the badge its state first; it is asked for before the whole horizon, so
 *   that it comes first also on one compute thread. It is not a horizon computation of the hook.
 * - **The day** (LIGHT-2, INFO-6): from the horizon, a job gives the periods and the steps' states
 *   ([pointDay]); a change of date starts it again with the same horizon, and the headline keeps
 *   the periods it shows until the new ones are ready (INFO-8: a change of date never shows `…`).
 * - **A day without daylight** (the website's decision 18): where every step is night, a job first
 *   asks whether the sun's upper edge rises above 0° at all that day; if it does not, the day has
 *   no period and every step is night, and no horizon is computed.
 * - **The network's return** (`ElevationStore.retries` counts up, INFO-2): a horizon that is
 *   incomplete or has no ground height is computed again, and its day after it; one that is being
 *   computed is computed again after it ends if it is still incomplete.
 * - **The sun** ([sun]) follows the crosshair and the selected time at once (INFO-11): the stated
 *   sun of [Overrides] (step 202) or the computed one. Only the badge, the sun line and the details
 *   use a stated sun; the periods and the strip use the computed sun (QA-4).
 *
 * It starts with the app's first time in front ([onForeground]), so that a graph that no screen
 * shows (the timing steps) computes nothing; before that only [sun] follows the crosshair and the
 * selected time. Main thread.
 */
class Point(
    private val platform: Platform,
    private val camera: CameraInput,
    private val selection: SelectionInput,
    @Suppress("unused") private val settings: Settings,
    private val elevation: ElevationStore,
    private val compute: Compute,
    private val stats: Stats,
    private val overrides: Overrides
) : AppService {
    private val currentSun = mutableStateOf<SunPosition?>(null)
    private val currentState = mutableStateOf(StepState.NOT_COMPUTED)
    private val currentPeriods = mutableStateOf<Periods?>(null)
    private val currentSteps = mutableStateOf<List<StepState>>(emptyList())
    private val currentStepsDay = mutableStateOf<Day?>(null)
    private val currentHorizon = mutableStateOf<Horizon?>(null)
    private val overlaySource = mutableStateOf<OverlayStrip?>(null)

    /** The sun at the crosshair at the selected instant, computed or stated (SKY-1, step 202); null before the first. */
    val sun: State<SunPosition?> = currentSun

    /** The state that the badge shows (INFO-7): `NOT_COMPUTED` while it loads. */
    val state: State<StepState> = currentState

    /** The day's sun periods (LIGHT-2, INFO-8); null while they load. */
    val periods: State<Periods?> = currentPeriods

    /**
     * The state of each [POINT_STEP_MINUTES] step of [stepsDay] at the rest location, in order
     * (INFO-6): night at once, the others `NOT_COMPUTED` until the day is computed; empty before
     * the first rest. [stripStates] gives the strip's steps.
     */
    val steps: State<List<StepState>> = currentSteps

    /** The day that [steps] belong to: the selected day, once the camera has come to rest. */
    val stepsDay: State<Day?> = currentStepsDay

    /** The crosshair's horizon (INFO-2, TERR-4): null while it loads, where there is none, or while the crosshair is away. */
    val horizon: State<Horizon?> = currentHorizon

    private var started = false
    private var closed = false

    /** The location of the last rest: the horizon, the day and the strip belong to it. */
    private var rest: LatLon? = null

    private var phase = Phase.NONE

    /** The horizon of [rest] once [phase] is done; null where the location has no ground height. */
    private var restHorizon: Horizon? = null
    private var horizonJob: Cancellable? = null

    /** The network returned while the horizon was computed: compute it again if it ends incomplete. */
    private var again = false

    /** The network returned while the crosshair was away from an incomplete horizon: compute it again once back. */
    private var stale = false

    /** The trace in the sun's direction (decision 17), and the job that traces it. */
    private var direction: Direction? = null
    private var directionJob: Cancellable? = null
    private var directionAsked: IntArray? = null

    /** The night of each step of [nightDay] at [rest] ([nightSteps]). */
    private var nightDay: Day? = null
    private var night = BooleanArray(0)

    /** A day that has daylight although each of its steps is night: it needs the horizon. */
    private var daylight: Day? = null

    /** The computed day of [rest], and the job that computes [dayAsked]. */
    private var dayResult: PointDay? = null
    private var dayJob: Cancellable? = null
    private var dayAsked: Day? = null

    /** What [currentSteps] were made from: a [PointDay] or a [night] array. */
    private var stepsSource: Any? = null

    private var retriesSeen = elevation.retries.value

    private val cameraSubscription: Cancellable = camera.listen { update() }
    private val selectionSubscription: Cancellable = selection.listen { update() }
    private val networkSubscription: Cancellable =
        platform.connectivity.listen {
            // After the app's own listeners (Connectivity, then ElevationStore, which counts up its retries).
            platform.tasks.post("point: network changed") { networkChanged() }
        }

    init {
        // The sun line has its direction from the start, before any terrain work (INFO-10, INFO-11).
        currentSun.value = sunAt(camera.camera.value.center)
    }

    private enum class Phase { NONE, RUNNING, DONE }

    /** A horizon traced at [indices] alone; null [horizon]: the location has no ground height. */
    private class Direction(val indices: IntArray, val horizon: Horizon?) {
        fun covers(wanted: IntArray): Boolean = wanted.all { it in indices }
    }

    private class Traced(val horizon: Horizon?, val duration: Duration, val tiles: Map<TileSource, Int>)

    private class DayRun(val day: PointDay?, val nanos: Long)

    override fun onForeground() {
        if (started || closed) return
        started = true
        update()
    }

    override fun close() {
        closed = true
        cameraSubscription.cancel()
        selectionSubscription.cancel()
        networkSubscription.cancel()
        cancelJobs()
    }

    /**
     * The overlay's part of the strip (INFO-6), or null for the crosshair's own states alone.
     * Main thread. Package 27 calls it; see [OverlayStrip].
     */
    fun followOverlay(source: OverlayStrip?) {
        overlaySource.value = source
    }

    /**
     * The strip's state of each of the selected [starts] of [day] (INFO-6), read in composition:
     * night wins; otherwise the overlay's state of the cell under the crosshair where the overlay
     * decides the strip ([followOverlay]), else the crosshair's own ([steps]). `NOT_COMPUTED` where
     * nothing is known yet, also before the first rest.
     */
    fun stripStates(day: Day, starts: LongArray): List<StepState> {
        val own = currentSteps.value
        val ownDay = currentStepsDay.value
        val overlay = overlaySource.value?.states(day, starts)?.takeIf { it.size == starts.size }
        return List(starts.size) { k ->
            val i = if (ownDay == day) ((starts[k] - day.startMs) / (POINT_STEP_MINUTES * MINUTE_MS)).toInt() else -1
            val mine = if (i in own.indices) own[i] else StepState.NOT_COMPUTED
            when {
                mine == StepState.NIGHT -> StepState.NIGHT
                overlay != null -> overlay[k]
                else -> mine
            }
        }
    }

    // --- following the crosshair and the selected time -----------------------------------------------------

    /** A change of the camera or of the selected time, or the start: follow, and compute at rest. */
    private fun update() {
        if (closed) return
        val p = camera.camera.value.center
        val sun = sunAt(p)
        currentSun.value = sun
        // Before the first time in front only the sun follows (it needs nothing but the clock's arithmetic).
        if (!started) return
        val day = selection.day.value
        if (!isRest(p)) {
            if (camera.atRest.value) restAt(p) else leave()
        }
        val r = rest
        if (r != null) {
            ensureNight(r, day)
            if (isRest(p)) {
                if (stale) restartHorizon()
                // The sun's direction first: on one compute thread, which a job holds while it waits
                // for its tiles, the badge would otherwise wait for the whole horizon (decision 17).
                ensureDirection(r, sunEdge(sun))
                ensureDay(r, day)
            }
        }
        publish(sunEdge(sun), isRest(p), day)
    }

    /** The sun at the crosshair [p] at the selected instant: the stated one, else computed (SKY-1, step 202). */
    private fun sunAt(p: LatLon): SunPosition = overrides.sun ?: sunPosition(selection.instant.value, p)

    private fun isRest(p: LatLon): Boolean {
        val r = rest ?: return false
        return abs(p.lat - r.lat) <= SAME_LOCATION_DEG && abs(lonDifference(p.lon, r.lon)) <= SAME_LOCATION_DEG
    }

    /** The camera rests at a new location: everything starts over there. */
    private fun restAt(p: LatLon) {
        cancelJobs()
        rest = p
        phase = Phase.NONE
        restHorizon = null
        again = false
        stale = false
        direction = null
        nightDay = null
        daylight = null
        dayResult = null
        currentPeriods.value = null
    }

    /** The crosshair moved away from the rest location: its work stops, its results stay for a return. */
    private fun leave() {
        if (phase == Phase.RUNNING) phase = Phase.NONE
        cancelJobs()
    }

    private fun cancelJobs() {
        horizonJob?.cancel()
        horizonJob = null
        directionJob?.cancel()
        directionJob = null
        directionAsked = null
        dayJob?.cancel()
        dayJob = null
        dayAsked = null
    }

    /** The night of the steps of [day] at [r], at once (INFO-6). */
    private fun ensureNight(r: LatLon, day: Day) {
        if (nightDay == day) return
        nightDay = day
        night = nightSteps(day, r)
    }

    /** Starts what the periods and the strip of [day] at [r] still need. */
    private fun ensureDay(r: LatLon, day: Day) {
        if (dayResult?.day == day) return
        if (dayJob != null) {
            if (dayAsked == day) return
            dayJob?.cancel()
            dayJob = null
        }
        when (phase) {
            Phase.DONE -> startDay(r, day, restHorizon, withoutDaylight = false)

            Phase.RUNNING -> Unit

            Phase.NONE ->
                if (night.isNotEmpty() && night.all { it } && daylight != day) {
                    startDay(r, day, null, withoutDaylight = true)
                } else {
                    startHorizon(r)
                }
        }
    }

    // --- the horizon ---------------------------------------------------------------------------------------

    private fun startHorizon(r: LatLon) {
        phase = Phase.RUNNING
        // The trace in the sun's direction is handed to Compute first: on a device with one compute
        // thread (two cores) the jobs run one after the other, and queued behind the whole horizon
        // the badge would wait for all of it (decision 17).
        currentSun.value?.let { ensureDirection(r, sunEdge(it)) }
        val loader = elevation.loader(ElevationPriority.HORIZON)
        horizonJob = compute.run(
            "point: horizon",
            Priority.SELECTED,
            JobOptions(
                computation = Computation(ComputationKind.HORIZON),
                // An error of the trace leaves the horizon unknown (STATE-1: the headline says so); the network's return tries again.
                failed = { horizonDone(r, Traced(null, Duration(0), emptyMap())) }
            ),
            { cancel ->
                val meter = stats.meter(loader)
                val h = crosshairHorizon(TileTerrain(meter), r, overrides, cancel)
                Traced(h, meter.duration(), loader.counts())
            }
        ) { traced ->
            stats.record(Measured.HORIZON, traced.duration, traced.tiles)
            horizonDone(r, traced)
        }
    }

    private fun horizonDone(r: LatLon, traced: Traced) {
        horizonJob = null
        if (closed || rest != r) return
        val h = traced.horizon
        if (again && (h == null || !h.complete)) {
            again = false
            startHorizon(r)
            return
        }
        again = false
        phase = Phase.DONE
        restHorizon = h
        directionJob?.cancel()
        directionJob = null
        directionAsked = null
        direction = null
        update()
    }

    /** The horizon of the rest location is computed again (the network returned), and its day after it. */
    private fun restartHorizon() {
        stale = false
        cancelJobs()
        phase = Phase.NONE
        restHorizon = null
        direction = null
        dayResult = null
        currentPeriods.value = null
    }

    /** The network returned (INFO-2): an incomplete horizon, or one without a ground height, is computed again. */
    private fun networkChanged() {
        val retries = elevation.retries.value
        if (retries == retriesSeen) return
        retriesSeen = retries
        if (!started || closed || rest == null) return
        when (phase) {
            Phase.RUNNING -> again = true

            Phase.DONE -> {
                val h = restHorizon
                if (h != null && h.complete) return
                if (isRest(camera.camera.value.center)) {
                    restartHorizon()
                    update()
                } else {
                    stale = true
                }
            }

            Phase.NONE -> Unit
        }
    }

    // --- the state in the sun's direction (decision 17) -------------------------------------------------------

    /**
     * Traces the sun's direction while the whole horizon is not done: while it is computed, and on a
     * day without daylight (decision 18), where no whole horizon is computed but a stated sun
     * (step 202) can be up, so that the badge still has its state (EARTH-2: towards the pole the
     * elevation is unknown, so the direction is incomplete).
     */
    private fun ensureDirection(r: LatLon, edge: SunEdge) {
        if (phase == Phase.DONE || edge.night) return
        if (overrides.horizonAt(r) != null) return
        val indices = azimuthsAround(edge.azimuthDeg)
        if (direction?.covers(indices) == true) return
        val asked = directionAsked
        if (directionJob != null && asked != null && asked.contentEquals(indices)) return
        directionJob?.cancel()
        directionAsked = indices
        val loader = elevation.loader(ElevationPriority.SUN_DIRECTION)
        directionJob = compute.run(
            "point: sun direction",
            Priority.SELECTED,
            // An error here only leaves the badge to wait for the whole horizon.
            JobOptions(failed = { directionJob = null }),
            { cancel -> traceHorizon(TileTerrain(loader), r, HorizonOptions(indices), cancel) }
        ) { h -> directionDone(r, indices, h) }
    }

    private fun directionDone(r: LatLon, indices: IntArray, h: Horizon?) {
        directionJob = null
        directionAsked = null
        if (closed || rest != r || phase == Phase.DONE) return
        direction = Direction(indices, h)
        update()
    }

    // --- the day -------------------------------------------------------------------------------------------

    /**
     * The day's periods and steps from [horizon]; with [withoutDaylight], first whether the sun's
     * upper edge stays at or below 0° all day, which needs no horizon (decision 18).
     */
    private fun startDay(r: LatLon, day: Day, horizon: Horizon?, withoutDaylight: Boolean) {
        dayAsked = day
        dayJob = compute.run(
            "point: day",
            Priority.SELECTED,
            JobOptions(failed = { dayDone(r, day, DayRun(PointDay(day, Periods(null), unknownDay(day, r)), 0)) }),
            { _ ->
                val stopwatch = platform.clock.stopwatch()
                val result = if (withoutDaylight) {
                    pointDay(day, r, null).takeIf { it.periods.list?.isEmpty() == true }
                } else {
                    pointDay(day, r, horizon)
                }
                DayRun(result, stopwatch.elapsedNanos())
            }
        ) { run ->
            if (run.day != null) stats.record(Measured.PERIODS, Duration(run.nanos))
            dayDone(r, day, run)
        }
    }

    private fun dayDone(r: LatLon, day: Day, run: DayRun) {
        dayJob = null
        dayAsked = null
        if (closed || rest != r) return
        val result = run.day
        if (result == null) {
            // The sun rises above 0° between the steps: the day needs the horizon.
            daylight = day
        } else {
            dayResult = result
        }
        update()
    }

    /** A day whose computation failed: night where it is night, unknown elsewhere (STATE-1). */
    private fun unknownDay(day: Day, r: LatLon): List<StepState> = nightSteps(day, r).map { if (it) StepState.NIGHT else StepState.UNKNOWN }

    // --- what is shown -------------------------------------------------------------------------------------

    private fun publish(edge: SunEdge, here: Boolean, day: Day) {
        val d = dayResult
        currentState.value = when {
            edge.night -> StepState.NIGHT

            !here -> StepState.NOT_COMPUTED

            phase == Phase.DONE -> stepStateOf(edgeState(edge, restHorizon))

            else -> direction?.takeIf { it.covers(azimuthsAround(edge.azimuthDeg)) }
                ?.let { stepStateOf(edgeState(edge, it.horizon)) }
                ?: StepState.NOT_COMPUTED
        }
        currentHorizon.value = if (here && phase == Phase.DONE) restHorizon else null
        if (!here) {
            currentPeriods.value = null
        } else if (d != null && d.day == day) {
            currentPeriods.value = d.periods
        }
        // The strip's states change only with their source: the day's result, else the night of the steps.
        val nd = nightDay ?: return
        val source: Any = if (d != null && d.day == nd) d else night
        if (source === stepsSource) return
        stepsSource = source
        currentSteps.value = if (source is PointDay) source.states else night.map { if (it) StepState.NIGHT else StepState.NOT_COMPUTED }
        currentStepsDay.value = nd
    }

    private fun lonDifference(a: Double, b: Double): Double {
        var d = (a - b) % 360.0
        if (d > 180.0) d -= 360.0
        if (d < -180.0) d += 360.0
        return d
    }
}
