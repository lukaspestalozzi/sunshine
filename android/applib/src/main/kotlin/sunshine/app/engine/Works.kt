package sunshine.app.engine

import java.time.ZoneId
import sunshine.app.data.AppService
import sunshine.app.data.ElevationStore
import sunshine.app.data.Resolution
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Platform
import sunshine.core.Cancel
import sunshine.core.Horizon
import sunshine.core.HorizonOptions
import sunshine.core.LatLon
import sunshine.core.SunEvents
import sunshine.core.SunPosition
import sunshine.core.Terrain
import sunshine.core.TileKey
import sunshine.core.TileTerrain
import sunshine.core.altitude
import sunshine.core.dayOf
import sunshine.core.sunEvents
import sunshine.core.sunPosition
import sunshine.core.traceHorizon

/** The works of STEPS 6.16, each a row of BUDGET-4. */
enum class Work {
    /** The sun position, events and day length at the timed view's centre. */
    SUN,

    /** The altitude at the timed view's centre. */
    ALTITUDE,

    /** The horizon at the timed view's centre. */
    HORIZON,

    /** The sun periods at the timed view's centre, from its horizon. */
    PERIODS,

    /** The overlay of the timed view, one time. */
    OVERLAY,

    /** The whole `Sun & shade` day of the timed view without a kept day to reuse. */
    FRESH_DAY,

    /** The day of the timed view after a pan by half its width to the east, the day before the pan complete and kept (OVL-8). */
    DAY_AFTER_PAN,

    /** The same area as [DAY_AFTER_PAN] without a kept day. */
    FRESH_DAY_AFTER_PAN
}

/** The view of the timing steps (step 194): its size in pt, map zoom, centre, instant and resolution. */
data class TimedView(
    val widthPt: Double,
    val heightPt: Double,
    val zoom: Double,
    val center: LatLon,
    val instantMs: Long,
    val resolution: Resolution
)

/** One run of a work: the real time of the work without its waits for tiles, and the elevation tiles it read. */
class WorkRun(val nanos: Long, val tilesRead: Set<TileKey>)

/**
 * The works of STEPS 6.16, run through the code that the app uses, not a copy (4.6 item 6), for the
 * timing steps 195 to 198 (`harness/ui/Timing.kt`).
 *
 * Each run is one job of [Compute] for the selected time, counted for "idle", with the elevation
 * tiles from [elevation] as the app reads them (memory, storage, network). Its time is the
 * platform's stopwatch from the job's start on its compute thread to its end, without the time
 * spent in the tile loader ([Meter]): in a warm run that is the lookup of the tiles held in memory,
 * in a cold run the waits for storage and the network (6.16: "without waits for tiles"). Its tiles
 * are those that the work's terrain read.
 *
 * Package 20 wrote the sun, the altitude and the horizon, package 26 the sun periods; the overlay
 * and the days are package 27's: until then each of those runs fails, naming its package.
 */
class Works(
    private val platform: Platform,
    private val elevation: ElevationStore,
    private val compute: Compute,
    private val point: Point,
    private val overlay: OverlayEngine,
    private val overrides: Overrides
) : AppService {
    /**
     * Runs one work on a view through the compute pool, counted for "idle"; [done] runs on the main
     * thread with the run, or with the failure that ended it. A cancelled run calls nothing.
     */
    fun start(work: Work, view: TimedView, done: (Result<WorkRun>) -> Unit): Cancellable = when (work) {
        Work.SUN -> timed(work, done) { _ -> sunWork(view) }
        Work.ALTITUDE -> timed(work, done) { cancel -> altitudeWork(view, cancel) }
        Work.HORIZON -> timed(work, done) { cancel -> horizonWork(view, cancel) }
        Work.PERIODS -> timed(work, done) { cancel -> periodsWork(view, cancel) }
        Work.OVERLAY, Work.FRESH_DAY, Work.DAY_AFTER_PAN, Work.FRESH_DAY_AFTER_PAN -> notYet(work, "27", done)
    }

    /** The sun's position at the view's instant, and the events and day length of its day in the app's zone (SKY-1, SKY-3). */
    private fun sunWork(view: TimedView): WorkRun {
        val stopwatch = platform.clock.stopwatch()
        val sun = sunAndEvents(view.instantMs, view.center, platform.clock.zone())
        val nanos = stopwatch.elapsedNanos()
        check(!sun.first.elevationDeg.isNaN()) { "the sun's position at ${view.center} is not a number" }
        return WorkRun(nanos, emptySet())
    }

    /** The altitude at the view's centre, as `PointAltitude` takes it (INFO-1, TERR-3). */
    private fun altitudeWork(view: TimedView, cancel: Cancel): WorkRun {
        val meter = Meter(platform.clock.stopwatch(), elevation.loader(ElevationPriority.ALTITUDE))
        val terrain = TileTerrain(meter)
        altitude(terrain, view.center, cancel)
        return WorkRun(meter.duration().workNanos, terrain.tilesRead())
    }

    /** The horizon at the view's centre (TERR-4, TERR-5): a stated one where the scenario states it, else traced from the terrain. */
    private fun horizonWork(view: TimedView, cancel: Cancel): WorkRun {
        val meter = Meter(platform.clock.stopwatch(), elevation.loader(ElevationPriority.HORIZON))
        val terrain = TileTerrain(meter)
        crosshairHorizon(terrain, view.center, overrides, cancel)
        return WorkRun(meter.duration().workNanos, terrain.tilesRead())
    }

    /**
     * The sun periods and the strip's steps at the view's centre on the day of its instant in the
     * app's zone, from its horizon (LIGHT-2, INFO-6), as `Point` computes them ([pointDay]). The
     * horizon is taken first, untimed; its tiles are the work's tiles.
     */
    private fun periodsWork(view: TimedView, cancel: Cancel): WorkRun {
        val terrain = TileTerrain(elevation.loader(ElevationPriority.HORIZON))
        val horizon = crosshairHorizon(terrain, view.center, overrides, cancel)
        val day = dayOf(view.instantMs, platform.clock.zone())
        val stopwatch = platform.clock.stopwatch()
        pointDay(day, view.center, horizon)
        return WorkRun(stopwatch.elapsedNanos(), terrain.tilesRead())
    }

    /** Runs [work] as one job for the selected time; its failure reaches [done]. */
    private fun timed(work: Work, done: (Result<WorkRun>) -> Unit, run: (Cancel) -> WorkRun): Cancellable = compute.run(
        "work: ${work.name.lowercase()}",
        Priority.SELECTED,
        JobOptions(failed = { done(Result.failure(it)) }),
        run
    ) { done(Result.success(it)) }

    private fun notYet(work: Work, pkg: String, done: (Result<WorkRun>) -> Unit): Cancellable {
        platform.tasks.post("works") {
            done(Result.failure(UnsupportedOperationException("the work $work is not built yet (package $pkg)")))
        }
        return Cancellable {}
    }
}

/** The sun's position at [instantMs] and the events and day length of its day in [zone] at [p] (SKY-1, SKY-3, INFO-9). */
fun sunAndEvents(instantMs: Long, p: LatLon, zone: ZoneId): Pair<SunPosition, SunEvents> =
    sunPosition(instantMs, p) to sunEvents(dayOf(instantMs, zone), p)

/**
 * The crosshair's horizon at [p] (INFO-2, TERR-4): the horizon that the scenario states for that
 * location ([Overrides], STEPS 4.3), which reads no terrain, else the whole horizon traced from
 * [terrain]; null where the ground height is unknown. Throws `CancellationException` once [cancel]
 * says so.
 */
fun crosshairHorizon(terrain: Terrain, p: LatLon, overrides: Overrides, cancel: Cancel): Horizon? =
    overrides.horizonAt(p) ?: traceHorizon(terrain, p, HorizonOptions(), cancel)
