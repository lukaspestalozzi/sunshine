package sunshine.app.state

import androidx.compose.runtime.State
import androidx.compose.runtime.mutableStateOf
import java.time.Instant
import java.time.ZoneId
import sunshine.app.data.AppService
import sunshine.app.data.Region
import sunshine.app.data.Settings
import sunshine.app.data.Sizes
import sunshine.app.data.TileStore
import sunshine.app.engine.Interruption
import sunshine.app.engine.RegionDownloader
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Platform
import sunshine.core.REGION_MIN_ZOOM
import sunshine.core.ViewArea
import sunshine.core.crossesAntimeridian
import sunshine.core.estimateLine
import sunshine.core.formatCoords
import sunshine.core.regionElevationTiles
import sunshine.core.regionMapTiles
import sunshine.core.viewBounds

/**
 * What the `Offline maps` page and the storage entries of `Settings` read of the offline regions:
 * the downloader's members of design D4 ([RegionDownloader]), behind this interface so that the
 * page's state does not depend on how the downloader keeps them.
 */
interface RegionSource {
    /** Every region, the newest first (REG-3, REG-6). */
    val regionList: State<List<Region>>

    /** The region whose download runs or waits now; null when none is in work. */
    val inWork: State<Long?>

    /** Why the region in work waits; null while it downloads. */
    val interruption: State<Interruption?>

    /** Adds a region of this area at the top of the list and starts or queues its download. */
    fun add(area: ViewArea)

    /** Removes a region; [done] runs on the main thread with false when the removal failed. */
    fun remove(regionId: Long, done: (Boolean) -> Unit)
}

/** The downloader as the page reads it. */
private class DownloaderSource(private val downloader: RegionDownloader) : RegionSource {
    override val regionList: State<List<Region>> get() = downloader.regionList
    override val inWork: State<Long?> get() = downloader.inWork
    override val interruption: State<Interruption?> get() = downloader.interruption

    override fun add(area: ViewArea) = downloader.add(area)

    override fun remove(regionId: Long, done: (Boolean) -> Unit) = downloader.remove(regionId, done)
}

/** A region's state as its status line says it (REG-6). */
sealed interface RegionStatus {
    /** Complete: the day its download ended, in the device's time zone, and its size in bytes of the tiles' data. */
    data class Complete(val completedMs: Long, val bytes: Long) : RegionStatus

    /** In work and downloading, with its progress in % (REG-5). */
    data class Downloading(val percent: Int) : RegionStatus

    /** In work, but waiting for the network or for storage, with its progress in %. */
    data class Incomplete(val percent: Int, val cause: Interruption) : RegionStatus

    /** Behind the region in work (REG-5: one at a time, in the order added). */
    data object Waiting : RegionStatus
}

/** The button `Download visible area` (REG-3): whether it can be tapped, and its information line. */
data class DownloadLine(val enabled: Boolean, val text: String)

/**
 * The `Offline maps` page's state (REG-2, REG-3, REG-6, KEEP-3, KEEP-4, REG-7): the estimate and the
 * button's conditions for the area of `Settings` (VIEW-3), each region's name and status line,
 * also while the list is off the screen (step 260: [statusLines]), the storage used, and clearing
 * the browsed tiles.
 *
 * - **Statuses** follow the downloader: the region in work reads `Downloading <p> %`, or
 *   `Incomplete (<p> %) · waiting for network` or `· waiting for storage` while it waits; the
 *   regions behind it `Waiting`; a complete one `yyyy-MM-dd · <size> MiB`. While the downloader
 *   names no region in work although some are incomplete (the platform has not started the work,
 *   whose constraints are the network and storage that is not low), the oldest incomplete region
 *   is the next one, and its cause is read from the platform: offline (ANDROID-3), else storage
 *   low as the job scheduler counts it (KEEP-3, `BackgroundWork.storageLow`), else it downloads.
 * - **A removed region** disappears from the list at once (REG-6), before the downloader has
 *   finished removing it; where its removal fails it shows again.
 * - **Sizes** (KEEP-4) are the tiles' data in whole MiB, rounded half up, read from the tile store
 *   on `Tasks.io` ([refreshSizes]).
 * - **The estimate** (REG-3) of an area is counted once, on `Tasks.io` ([prepare]): it only counts
 *   tiles, and on the compute pool it would queue behind calculations that hold every compute
 *   thread while they wait for elevation tiles (one thread on a device with two cores).
 * - **Clearing** the browsed tiles (REG-7) runs on `Tasks.io`; it is not offered while a region
 *   downloads, and stays offered while the download only waits for the network or for storage.
 *
 * Read and changed on the main thread.
 */
class RegionsState internal constructor(
    private val platform: Platform,
    private val source: RegionSource,
    private val tiles: TileStore,
    private val settings: Settings,
    private val router: Router
) : AppService {
    constructor(platform: Platform, downloader: RegionDownloader, tiles: TileStore, settings: Settings, router: Router) :
        this(platform, DownloaderSource(downloader), tiles, settings, router)

    private val removed = mutableStateOf<Set<Long>>(emptySet())
    private val online = mutableStateOf(platform.connectivity.online())
    private val currentSizes = mutableStateOf<Sizes?>(null)
    private val currentClear = mutableStateOf<Boolean?>(null)
    private val clearing = mutableStateOf(false)
    private val estimates = mutableStateOf<Map<ViewArea, String>>(emptyMap())
    private val counting = HashSet<ViewArea>()
    private var sizesGeneration = 0
    private var closed = false
    private val subscription: Cancellable = platform.connectivity.listen { online.value = platform.connectivity.online() }

    /** The regions of the list, the newest first, without those being removed (REG-6). */
    val regions: List<Region>
        get() {
            val hidden = removed.value
            val all = source.regionList.value
            return if (hidden.isEmpty()) all else all.filter { it.id !in hidden }
        }

    /** A region's name (REG-6): the map centre when `Settings` was opened, in the current `Coordinates` format. */
    fun name(region: Region): String = formatCoords(region.area.center, settings.values.value.coordinates)

    /** The region with this id in the list, or null. */
    fun region(regionId: Long): Region? = regions.firstOrNull { it.id == regionId }

    /** Each region's state as its status line says it, in the list's order. */
    fun statuses(): List<RegionStatus> {
        val list = regions
        val fallback = {
            if (!online.value) {
                Interruption.NETWORK
            } else if (platform.work.storageLow()) {
                Interruption.STORAGE
            } else {
                null
            }
        }
        return statusesOf(list, source.inWork.value, source.interruption.value, fallback)
    }

    /** Each region's status line, from the top of the list (REG-6; step 260 reads it while the list is not on the screen). */
    fun statusLines(): List<String> {
        val zone = platform.clock.zone()
        return statuses().map { statusText(it, zone) }
    }

    /** The status line of [status] (REG-6, KEEP-4), the date in the device's time zone. */
    fun statusText(status: RegionStatus): String = statusText(status, platform.clock.zone())

    /** Whether a region downloads now (REG-7: `Clear browsed tiles` is then not available). */
    val downloading: Boolean get() = statuses().any { it is RegionStatus.Downloading }

    // --- adding (REG-3) ---------------------------------------------------------------------------

    /** The area that `Download visible area` downloads: the map view when `Settings` was opened (VIEW-3, REG-3). */
    val area: ViewArea? get() = router.area.value

    /**
     * The button's state for [area] (REG-3): disabled below map zoom 11 and across the 180°
     * meridian, each with its reason; else enabled with the estimate, `…` while it is counted
     * (STATE-1). [added] after a tap: disabled with `Added to the list below.`.
     */
    fun downloadLine(area: ViewArea?, added: Boolean): DownloadLine = when {
        added -> DownloadLine(false, ADDED)
        area == null -> DownloadLine(false, LOADING)
        area.zoom < REGION_MIN_ZOOM -> DownloadLine(false, ZOOM_IN)
        crossesAntimeridian(area) -> DownloadLine(false, ANTIMERIDIAN)
        else -> DownloadLine(true, estimates.value[area] ?: LOADING)
    }

    /**
     * Counts the estimate of [area] on `Tasks.io`, once (REG-3); an area that cannot be downloaded
     * needs none. Not on the compute pool: a calculation parked there on an elevation tile that is
     * not answered holds its thread, and the estimate, which needs no tile, would wait behind it.
     */
    fun prepare(area: ViewArea?) {
        if (closed || area == null || area.zoom < REGION_MIN_ZOOM || crossesAntimeridian(area)) return
        if (area in estimates.value || !counting.add(area)) return
        platform.tasks.io("regions: estimate", { estimateOf(area) }) { result ->
            counting.remove(area)
            if (closed) return@io
            result.onSuccess { line -> estimates.value = estimates.value + (area to line) }
        }
    }

    /** Adds the region of [area] at the top of the list (REG-3); nothing below map zoom 11 or across the 180° meridian. */
    fun add(area: ViewArea) {
        if (closed || area.zoom < REGION_MIN_ZOOM || crossesAntimeridian(area)) return
        source.add(area)
    }

    // --- removing (REG-6) -------------------------------------------------------------------------

    /** Removes a region: it leaves the list at once, its download stops; where the removal fails it shows again. */
    fun remove(regionId: Long) {
        if (closed || regionId in removed.value) return
        removed.value = removed.value + regionId
        source.remove(regionId) { ok ->
            if (!ok) removed.value = removed.value - regionId
            refreshSizes()
        }
    }

    // --- sizes (REG-2, KEEP-4) --------------------------------------------------------------------

    /** The space that the kept tiles' data take, as last read; null before the first reading. */
    val sizes: State<Sizes?> = currentSizes

    /** Reads the sizes of the kept tiles again, on `Tasks.io`; the latest reading wins. */
    fun refreshSizes() {
        if (closed) return
        val generation = ++sizesGeneration
        platform.tasks.io("regions: sizes", { tiles.sizes() }) { result ->
            if (closed || generation != sizesGeneration) return@io
            result.onSuccess { currentSizes.value = it }
        }
    }

    // --- clearing the browsed tiles (REG-7) -------------------------------------------------------

    /** The result of the last `Clear browsed tiles`: true cleared, false not all could be; null before any. */
    val clearResult: State<Boolean?> = currentClear

    /** Whether `Clear browsed tiles` can be tapped: not while a region downloads (REG-7). */
    val clearAvailable: Boolean get() = !downloading

    /** The line under `Clear browsed tiles`: why it is not available, else the last result; null for none. */
    fun clearMessage(): String? = when {
        !clearAvailable -> NOT_AVAILABLE
        currentClear.value == true -> CLEARED
        currentClear.value == false -> NOT_CLEARED
        else -> null
    }

    /** Removes every browsed tile without asking (REG-7), on `Tasks.io`; a tap while one runs or while not available does nothing. */
    fun clearBrowsed() {
        if (closed || clearing.value || !clearAvailable) return
        clearing.value = true
        platform.tasks.io("regions: clear browsed tiles", { tiles.clearBrowsed() }) { result ->
            clearing.value = false
            if (closed) return@io
            currentClear.value = result.getOrElse { false }
            refreshSizes()
        }
    }

    /** Forgets the last result of `Clear browsed tiles`: the Settings page was left. */
    fun forgetClearResult() {
        currentClear.value = null
    }

    override fun close() {
        closed = true
        subscription.cancel()
    }

    companion object {
        const val ADDED = "Added to the list below."
        const val ZOOM_IN = "Zoom in to map zoom 11 or more to download an area"
        const val ANTIMERIDIAN = "Areas across the 180° meridian cannot be downloaded"
        const val LOADING = "…"
        const val CLEARED = "Browsed tiles cleared"
        const val NOT_CLEARED = "Browsed tiles could not be cleared"
        const val NOT_AVAILABLE = "Not available while a region is downloading"
        const val WAITING = "Waiting"
        private const val MIB = 1024L * 1024L

        /** The estimate line of an area that can be downloaded (REG-3): its size, its tile counts and the minutes. */
        fun estimateOf(area: ViewArea): String {
            val bounds = viewBounds(area)
            return estimateLine(bounds, regionMapTiles(bounds).count(), regionElevationTiles(bounds).count())
        }

        /** A size in whole MiB, rounded half up (KEEP-4): `20 MiB`. */
        fun mibText(bytes: Long): String = "${(bytes.coerceAtLeast(0L) + MIB / 2) / MIB} MiB"

        /** REG-5's progress: tiles done of all, in % rounded down; 100 only when all are done. */
        fun percent(done: Int, total: Int): Int {
            if (total <= 0) return 0
            val p = (done.coerceIn(0, total).toLong() * 100L / total).toInt()
            return if (p >= 100 && done < total) 99 else p
        }

        /**
         * Each region's state (REG-5, REG-6), [regions] the newest first: complete ones by their
         * end; the one in work, [inWork], downloads or waits for [interruption]; the others wait.
         * Where [inWork] names no incomplete region of the list, the oldest incomplete one is next,
         * and [fallback] says what it waits for.
         */
        fun statusesOf(
            regions: List<Region>,
            inWork: Long?,
            interruption: Interruption?,
            fallback: () -> Interruption?
        ): List<RegionStatus> {
            val incomplete = regions.filter { it.completedMs == null }
            val named = incomplete.any { it.id == inWork }
            val active = if (named) inWork else incomplete.lastOrNull()?.id
            val cause = when {
                active == null -> null
                named -> interruption
                else -> fallback()
            }
            return regions.map { r ->
                val completed = r.completedMs
                when {
                    completed != null -> RegionStatus.Complete(completed, r.bytes)

                    r.id == active -> {
                        val p = percent(r.tilesDone, r.tilesTotal)
                        if (cause == null) RegionStatus.Downloading(p) else RegionStatus.Incomplete(p, cause)
                    }

                    else -> RegionStatus.Waiting
                }
            }
        }

        /** The status line of a region (REG-6): `2025-12-21 · 20 MiB`, `Downloading 40 %`, `Waiting`, `Incomplete (40 %) · waiting for network`. */
        fun statusText(status: RegionStatus, zone: ZoneId): String = when (status) {
            is RegionStatus.Complete -> "${Instant.ofEpochMilli(status.completedMs).atZone(zone).toLocalDate()} · ${mibText(status.bytes)}"

            is RegionStatus.Downloading -> "Downloading ${status.percent} %"

            is RegionStatus.Incomplete ->
                "Incomplete (${status.percent} %) · waiting for ${if (status.cause == Interruption.NETWORK) "network" else "storage"}"

            RegionStatus.Waiting -> WAITING
        }
    }
}
