package sunshine.app.engine

import sunshine.app.data.AppService
import sunshine.app.data.ElevationStore
import sunshine.app.data.Resolution
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Platform
import sunshine.core.LatLon
import sunshine.core.TileKey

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
 * timing steps 195 to 198. Package 20 writes those of the sun, altitude and horizon, 26 the periods,
 * 27 those of the overlay; until then each run fails, naming its package.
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
     * thread with the run, or with the failure that ended it.
     */
    fun start(work: Work, view: TimedView, done: (Result<WorkRun>) -> Unit): Cancellable {
        platform.tasks.post("works") {
            done(Result.failure(UnsupportedOperationException("the work $work is not built yet (packages 20, 26, 27)")))
        }
        return Cancellable {}
    }
}
