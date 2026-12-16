package sunshine.app.engine

import androidx.compose.runtime.State
import androidx.compose.runtime.mutableStateOf
import sunshine.app.data.AppService
import sunshine.app.data.ElevationStore
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Platform
import sunshine.core.ALTITUDE_ZOOM
import sunshine.core.Camera
import sunshine.core.Cancel
import sunshine.core.LatLon
import sunshine.core.TileAnswer
import sunshine.core.TileKey
import sunshine.core.TileLoader
import sunshine.core.TileTerrain
import sunshine.core.ViewArea
import sunshine.core.altitude
import sunshine.core.tilesAt

/**
 * The altitude at the crosshair (INFO-1, TERR-3; the website's decision 16: also with the details
 * collapsed).
 *
 * - **Follows the crosshair.** At each change of the camera, moving or at rest, the altitude of the
 *   new location is taken at once from the zoom-12 tiles that `ElevationStore` holds in memory, in
 *   the same frame (BUDGET-4: under 0.1 ms). Where a tile is not held it shows loading (`…`), and
 *   its tiles are fetched at once, also while the camera moves (VIEW-8: the altitude follows every
 *   frame; only the horizon, the periods, the strip and the overlay wait for the rest): one job on
 *   [Compute] with the altitude's priority among the elevation tiles (the website's decision 17).
 *   A move away cancels it, and its requests that are not sent yet are dropped (NETW-4); a tile
 *   already asked for still arrives and stays in memory. A zoom alone keeps the location, and so
 *   the altitude, and fetches nothing.
 * - **Unknown** where a tile it needs is unavailable (TERR-2), or beyond the map's limit (no tile).
 * - **The network's return** (`ElevationStore.retries` counts up) determines an unknown altitude
 *   again (INFO-1: known within 5 s where its tiles can now be had).
 * - **A rest at another location or area** lets the elevation tiles that failed be requested again
 *   (`ElevationStore.forgetFailures`, NETW-8). This service is the first of the engine to see a
 *   rest (`AppGraph` builds it first), so it does this for all of them. An altitude left unknown by
 *   a failed tile is determined again at a rest at another location, not at a zoom alone.
 *
 * It starts with the app's first time in front ([onForeground]), so that a graph that no screen
 * shows (the timing steps, STEPS 6.16) fetches nothing. Main thread.
 */
class PointAltitude(
    private val platform: Platform,
    private val camera: CameraInput,
    private val elevation: ElevationStore,
    private val compute: Compute,
    private val stats: Stats
) : AppService {
    private val current = mutableStateOf<Double?>(null)

    /** The altitude in m: null while it loads, NaN where it is unknown (STATE-1). */
    val metres: State<Double?> = current

    /** INFO-1's text of [metres]: `Altitude 568 m`, `Altitude …` or `Altitude unknown`. */
    val text: String get() = altitudeText(current.value)

    private var started = false
    private var closed = false

    /** The location that [current] belongs to, or is being determined for. */
    private var location: LatLon? = null

    /** The job that fetches the tiles of [location], while it runs. */
    private var job: Running? = null

    /** The camera and area of the last rest, to know a rest at another location or area (NETW-8). */
    private var lastRest: Pair<Camera, ViewArea>? = null
    private var retriesSeen = elevation.retries.value

    private val cameraSubscription: Cancellable = camera.listen { update() }
    private val networkSubscription: Cancellable =
        platform.connectivity.listen {
            // After the app's own listeners (Connectivity, then ElevationStore, which counts up its retries).
            platform.tasks.post("altitude: network changed") { networkChanged() }
        }

    private class Running(val handle: Cancellable)

    override fun onForeground() {
        if (started || closed) return
        started = true
        update()
    }

    override fun close() {
        closed = true
        cameraSubscription.cancel()
        networkSubscription.cancel()
        cancelJob()
    }

    /** A change of the camera, or the start: follow the crosshair, and fetch what memory does not hold. */
    private fun update() {
        if (!started || closed) return
        val now = camera.camera.value
        val elsewhere = camera.atRest.value && rested(now, camera.area.value)
        val p = now.center
        if (p != location) {
            cancelJob()
            location = p
            current.value = altitudeInMemory(elevation, p)
        } else if (elsewhere && job == null && current.value?.isNaN() == true) {
            // Its failed tiles may be requested again now (NETW-8).
            current.value = null
        }
        if (current.value == null && job == null) fetch(p)
    }

    /**
     * The camera rests: at another location or area, failed elevation tiles may be requested again
     * (NETW-8). True where the rest is at another location than the last rest.
     */
    private fun rested(at: Camera, area: ViewArea): Boolean {
        val rest = at to area
        val last = lastRest
        if (rest == last) return false
        lastRest = rest
        elevation.forgetFailures()
        return last == null || last.first.center != at.center
    }

    /** The network returned: an altitude that is unknown, or waits for nothing, is determined again (INFO-1). */
    private fun networkChanged() {
        val retries = elevation.retries.value
        if (retries == retriesSeen) return
        retriesSeen = retries
        if (!started || closed) return
        val value = current.value
        if (value != null && !value.isNaN()) return
        if (value == null && job != null) return
        current.value = null
        update()
    }

    private fun fetch(p: LatLon) {
        val loader = elevation.loader(ElevationPriority.ALTITUDE)
        var running: Running? = null
        // The result arrives on the main thread after this returns: `running` is set by then.
        val handle = compute.run("altitude", Priority.SELECTED, { cancel -> altitudeAt(loader, p, cancel) }) { metres ->
            if (job === running) job = null
            if (location == p) current.value = metres
        }
        running = Running(handle)
        job = running
    }

    private fun cancelJob() {
        job?.handle?.cancel()
        job = null
    }
}

/** The altitude at [p] from [loader]'s zoom-12 tiles (TERR-3): NaN where unknown. The app's one way to it. */
fun altitudeAt(loader: TileLoader, p: LatLon, cancel: Cancel): Double = altitude(TileTerrain(loader), p, cancel)

/** The altitude at [p] from the tiles that [elevation] holds in memory; null where one of them is not held. */
fun altitudeInMemory(elevation: ElevationStore, p: LatLon): Double? {
    val keys = tilesAt(p, ALTITUDE_ZOOM)
    val held = HashMap<TileKey, TileAnswer>(keys.size * 2)
    for (key in keys) held[key] = elevation.inMemory(key) ?: return null
    return altitudeAt({ _, _ -> held }, p, NEVER)
}

/** INFO-1's text: `Altitude <m> m` in whole metres, `Altitude …` while it loads (null), `Altitude unknown` (NaN). */
fun altitudeText(metres: Double?): String = "Altitude ${altitudeValue(metres)}"

/** The value of INFO-1's text, for the details' `Altitude` row: `<m> m` in whole metres, `…` while it loads (null), `unknown` (NaN). */
fun altitudeValue(metres: Double?): String = when {
    metres == null -> "…"
    metres.isNaN() -> "unknown"
    else -> "${Math.round(metres)} m"
}

private val NEVER = Cancel { false }
