package sunshine.app.engine

import androidx.compose.runtime.State
import androidx.compose.runtime.mutableStateOf
import java.math.BigDecimal
import java.math.RoundingMode
import java.util.concurrent.atomic.AtomicLong
import sunshine.app.data.AppService
import sunshine.app.data.TileSource
import sunshine.app.platform.Platform
import sunshine.app.platform.Stopwatch
import sunshine.core.Cancel
import sunshine.core.TileAnswer
import sunshine.core.TileKey
import sunshine.core.TileLoader

/** A duration of the app's own work by the platform's stopwatch (real time, QA-6): the whole, and the part spent on tiles. */
data class Duration(val totalNanos: Long, val tilesNanos: Long = 0) {
    /** The work without its tiles: the time outside the loader. */
    val workNanos: Long get() = (totalNanos - tilesNanos).coerceAtLeast(0)
}

/** The durations that the app measures (CFG-4's `Timings`, and the altitude and the sun for the timing records). */
enum class Measured(val label: String) {
    HORIZON("horizon"),
    PERIODS("sun periods"),
    OVERLAY("overlay"),
    WHOLE_DAY("whole day"),
    ALTITUDE("altitude"),
    SUN("sun")
}

/**
 * Measures one work by the platform's stopwatch from the moment it is made: the whole, and the part
 * spent in [loader] (tiles from memory or storage, and the waits for the network; CFG-4's "the part
 * spent on tiles"). A work loads its tiles through the meter. Thread-safe.
 */
class Meter(private val stopwatch: Stopwatch, private val loader: TileLoader) : TileLoader {
    private val tiles = AtomicLong()

    override fun load(keys: Collection<TileKey>, cancel: Cancel): Map<TileKey, TileAnswer> {
        val start = stopwatch.elapsedNanos()
        try {
            return loader.load(keys, cancel)
        } finally {
            tiles.addAndGet(stopwatch.elapsedNanos() - start)
        }
    }

    /** The time spent in the loader so far. */
    fun tilesNanos(): Long = tiles.get()

    /** The duration from the meter's making until now. */
    fun duration(): Duration = Duration(stopwatch.elapsedNanos(), tiles.get())
}

/**
 * The numbers of the debug box (CFG-4, the website's decision 15): the latest duration of each
 * measured work by the platform's stopwatch, with the part spent on tiles, and the tiles that the
 * horizon and the overlay read by source (network, storage, memory, unavailable). The memory in use
 * is `ElevationStore.memory()`. Package 20 writes the members; 26 and 27 record into them; 29 shows
 * them. Each record also goes to the hook as measured durations (STEPS 4.6, design D6.3).
 *
 * The states change on the main thread only: [record] is called there (a job's `done`).
 */
class Stats(private val platform: Platform) : AppService {
    private val durations = Measured.entries.associateWith { mutableStateOf<Duration?>(null) }
    private val sources = Measured.entries.associateWith { mutableStateOf<Map<TileSource, Int>?>(null) }

    /** A meter for one work, its stopwatch started now: [loader] is the work's way to its tiles. */
    fun meter(loader: TileLoader): Meter = Meter(platform.clock.stopwatch(), loader)

    /** The latest duration of [what] since the launch; null before the first. */
    fun duration(what: Measured): State<Duration?> = durations.getValue(what)

    /** The tiles that the latest [what] read, by source; null before the first or where none were recorded. */
    fun tiles(what: Measured): State<Map<TileSource, Int>?> = sources.getValue(what)

    /** The last horizon (CFG-4 `Timings`, with the part spent on tiles). */
    val horizon: State<Duration?> get() = duration(Measured.HORIZON)

    /** The last sun periods. */
    val periods: State<Duration?> get() = duration(Measured.PERIODS)

    /** The last overlay of one time. */
    val overlay: State<Duration?> get() = duration(Measured.OVERLAY)

    /** The last whole day. */
    val wholeDay: State<Duration?> get() = duration(Measured.WHOLE_DAY)

    /** The tiles of the last horizon by source (CFG-4 `Tiles`). */
    val horizonTiles: State<Map<TileSource, Int>?> get() = tiles(Measured.HORIZON)

    /** The tiles of the last overlay by source (CFG-4 `Tiles`). */
    val overlayTiles: State<Map<TileSource, Int>?> get() = tiles(Measured.OVERLAY)

    /** Records the latest [what]: its [duration] and, where given, the [tiles] it read by source. Main thread. */
    fun record(what: Measured, duration: Duration, tiles: Map<TileSource, Int>? = null) {
        durations.getValue(what).value = duration
        if (tiles != null) sources.getValue(what).value = tiles
        platform.hook?.let { hook ->
            hook.measured(what.label, duration.totalNanos)
            hook.measured("${what.label}: tiles", duration.tilesNanos)
        }
    }
}

/** A duration as the debug box shows it: whole ms, tenths below 10 ms (the website's decision 15), without the unit. */
fun millisText(nanos: Long): String {
    val ms = BigDecimal.valueOf(nanos).movePointLeft(6)
    val tenths = ms.setScale(1, RoundingMode.HALF_UP)
    return if (tenths < BigDecimal.TEN) tenths.toPlainString() else ms.setScale(0, RoundingMode.HALF_UP).toPlainString()
}
