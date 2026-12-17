package sunshine.app.engine

import androidx.compose.runtime.State
import androidx.compose.runtime.mutableStateOf
import sunshine.app.data.AppService
import sunshine.app.data.Connectivity
import sunshine.app.data.ElevationStore
import sunshine.app.data.Kind
import sunshine.app.data.MapTiles
import sunshine.app.data.Outcome
import sunshine.app.data.Region
import sunshine.app.data.RegionTile
import sunshine.app.data.Regions
import sunshine.app.data.Scheduler
import sunshine.app.data.Server
import sunshine.app.data.TileKind
import sunshine.app.data.TileStore
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Platform
import sunshine.core.TileKey
import sunshine.core.ViewArea

/** Why a region's download waits (REG-5, REG-6). */
enum class Interruption { NETWORK, STORAGE }

/**
 * The platform's background work while it runs the downloads (`work/DownloadWorker`, ANDROID-3):
 * it shows the progress and ends when nothing is left. Called on the main thread.
 */
interface DownloadRun {
    /** The region in work is at [percent] (REG-5): the notification shows it (D8 8). Called at each change. */
    fun show(percent: Int)

    /** Every region is complete or removed: the work has ended. */
    fun finished()
}

/**
 * The download of offline regions (REG-1, REG-3 to REG-5, REG-7, KEEP-2): one region at a time in
 * the order added, requests of the kind `REGION` through the [Scheduler], tiles written whole,
 * pausing and resuming for each cause of REG-5, a region complete only when every tile is kept or
 * "not published", removal releasing its claims. The same code whether the app is in front or the
 * platform started the process for the work (`work/DownloadWorker`).
 *
 * - **The work.** Tiles are only fetched while the platform runs the download work ([workStarted]):
 *   the platform starts it when the network is there and storage is not low, and goes on with it
 *   after the process ended or the device restarted (ANDROID-3, KEEP-3). While a region is not
 *   complete the work is scheduled ([Platform.work]); when none is left the run ends.
 * - **The region in work** ([inWork]) is the oldest region that is not complete; [interruption]
 *   says why it waits: no network (REG-5), or storage that the job scheduler counts as low
 *   (KEEP-3), in that order.
 * - **Tiles.** In the region's order (map tiles first, REG-4), map and elevation tiles side by side,
 *   at most [WINDOW] of each kind at a time. A tile that is already kept, of any age or "not
 *   published", counts without a request (REG-5, NETW-5); otherwise it is requested with the kind
 *   `REGION` (NETW-4: 2 in progress and 5 started in any second per server, the scheduler's) and
 *   kept with the region's claim (REG-7), a 404 as "not published"; a 200 only where its body
 *   decodes ([readable]), else it is a failure (NETW-6). An answer that came is always kept, also
 *   after a pause, so that no tile is fetched twice. A failure is tried again after
 *   [FIRST_RETRY_MS], doubled at each failure up to [LAST_RETRY_MS] (NETW-8: never in a loop); a
 *   request that the device's being offline ended waits for the network.
 * - **Removal** (REG-6): the region leaves the list at once and its download stops; its records go
 *   and its claims are released (`Regions.remove`). A removed region never comes back: a record of
 *   it read before the removal and heard after it is dropped, and a lookup that claims one of its
 *   tiles after the release finds it gone and releases again. The run does not end while a removal
 *   is written: one that fails puts the region back, and its download goes on.
 *
 * Every member is called on the main thread.
 */
class RegionDownloader(
    private val platform: Platform,
    private val regions: Regions,
    private val tiles: TileStore,
    private val scheduler: Scheduler,
    private val connectivity: Connectivity,
    private val readable: (TileKind, TileKey, ByteArray) -> Boolean
) : AppService {
    private val currentList = mutableStateOf<List<Region>>(emptyList())
    private val currentInWork = mutableStateOf<Long?>(null)
    private val currentInterruption = mutableStateOf<Interruption?>(null)

    private var loaded = false
    private var closed = false
    private var loading: Cancellable? = null
    private var run: DownloadRun? = null
    private var active: Active? = null

    /** The percentage last shown to [run]; -1 when it must be shown again. */
    private var shown = -1

    /** Additions that wait for the records' first reading, and those that are being written. */
    private val waitingAdds = ArrayList<ViewArea>()
    private var adding = 0

    /** Regions whose removal is being written or was written: never listed again (ids are never reused). */
    private val removed = HashSet<Long>()

    /** Removals being written. */
    private var removals = 0

    private val subscription: Cancellable = connectivity.listen { refresh() }

    /** The job scheduler's "storage low" changes (KEEP-3): why the region waits follows it. */
    private val storageSubscription: Cancellable = platform.work.onStorageChange { refresh() }

    /** Every region, the newest first (REG-3, REG-6). */
    val regionList: State<List<Region>> = currentList

    /** The id of the region whose download runs or waits now; null when none is in work. */
    val inWork: State<Long?> = currentInWork

    /** Why the region in work waits; null while it downloads. */
    val interruption: State<Interruption?> = currentInterruption

    /**
     * Reads the records once, at the first use: the app's start ([onForeground]), the platform's
     * start of the work ([workStarted]), an addition or a removal. Nothing is opened while the
     * graph is only built.
     */
    private fun load() {
        if (closed || loaded || loading != null) return
        loading = platform.tasks.io("offline regions: the records are read", { regions.all() }) { result ->
            if (closed) return@io
            merge(result.getOrDefault(emptyList()))
            loaded = true
            if (currentList.value.any { !it.complete }) platform.work.ensureDownloadWork()
            val areas = waitingAdds.toList()
            waitingAdds.clear()
            areas.forEach(::add)
            refresh()
        }
    }

    /** Adds a region of this area at the top of the list and starts or queues its download (REG-3, REG-5). */
    fun add(area: ViewArea) {
        if (closed) return
        load()
        if (!loaded) {
            waitingAdds.add(area)
            return
        }
        adding++
        val addedMs = platform.clock.nowMs()
        platform.tasks.io("offline regions: a region is added", { regions.add(area, addedMs) }) { result ->
            adding--
            if (closed) return@io
            result.getOrNull()?.let { merge(listOf(it)) }
            if (run == null) platform.work.queueDownloadWork()
            refresh()
        }
    }

    /** Removes a region (REG-6); [done] runs on the main thread with false when the removal failed (step 41). */
    fun remove(regionId: Long, done: (Boolean) -> Unit) {
        if (closed) return
        load()
        val region = currentList.value.firstOrNull { it.id == regionId }
        removed.add(regionId)
        removals++
        currentList.value = currentList.value.filter { it.id != regionId }
        refresh()
        platform.tasks.io("offline regions: region $regionId is removed", { regions.remove(regionId) }) { result ->
            removals--
            if (closed) return@io
            val ok = result.getOrDefault(false)
            if (!ok) {
                removed.remove(regionId)
                if (region != null) merge(listOf(region))
            }
            refresh()
            done(ok)
        }
    }

    /** Goes on with the regions that are not complete, as far as the network and storage allow (REG-5). */
    fun resume() {
        if (closed) return
        load()
        if (!loaded) return
        if (run == null && currentList.value.any { !it.complete }) platform.work.ensureDownloadWork()
        refresh()
    }

    /**
     * The platform runs the download work now ([run], `work/DownloadWorker`): the regions download
     * while it runs. The answer ends it, as the platform's stop of the work does; it does not end
     * the run ([DownloadRun.finished] is not called).
     */
    fun workStarted(run: DownloadRun): Cancellable {
        if (closed) return Cancellable {}
        this.run = run
        shown = -1
        load()
        refresh()
        return Cancellable {
            if (this.run === run) {
                this.run = null
                refresh()
            }
        }
    }

    override fun onForeground() = resume()

    override fun close() {
        if (closed) return
        closed = true
        subscription.cancel()
        storageSubscription.cancel()
        loading?.cancel()
        active?.stop()
        active = null
        run = null
    }

    // --- the region in work -----------------------------------------------------------------------------------

    /** Decides the region in work, why it waits, and whether its download runs. */
    private fun refresh() {
        if (closed || !loaded) return
        val next = currentList.value.filter { !it.complete && it.id !in removed }.minByOrNull { it.id }
        val why = when {
            next == null -> null
            !connectivity.online.value -> Interruption.NETWORK
            platform.work.storageLow() -> Interruption.STORAGE
            else -> null
        }
        currentInWork.value = next?.id
        currentInterruption.value = why
        val runs = next != null && why == null && run != null
        val current = active
        if (current != null && (!runs || current.regionId != next?.id)) {
            current.stop()
            active = null
        }
        if (runs && active == null) active = Active(next!!.id).also { it.start() }
        if (next == null && adding == 0 && removals == 0 && waitingAdds.isEmpty()) {
            val ended = run
            run = null
            ended?.finished()
        } else {
            report()
        }
    }

    /** Shows the progress of the region in work to the run, at each change of its percentage. */
    private fun report() {
        val r = run ?: return
        val id = currentInWork.value ?: return
        if (currentInterruption.value != null) return
        val percent = currentList.value.firstOrNull { it.id == id }?.percent ?: return
        if (percent == shown) return
        shown = percent
        r.show(percent)
    }

    /** Puts [fresh] records into the list, newest first; a record never goes back in its count. */
    private fun merge(fresh: List<Region>) {
        val byId = LinkedHashMap<Long, Region>()
        for (r in currentList.value) byId[r.id] = r
        for (r in fresh) {
            if (r.id in removed) continue
            val old = byId[r.id]
            byId[r.id] = when {
                old == null || r.complete -> r
                old.complete || old.tilesDone > r.tilesDone -> old
                else -> r
            }
        }
        currentList.value = byId.values.sortedByDescending { it.id }
    }

    private fun updateRegion(id: Long, change: (Region) -> Region) {
        val list = currentList.value
        if (list.none { it.id == id }) return
        currentList.value = list.map { if (it.id == id) change(it) else it }
    }

    /** What the storage said of a tile: kept (then counted, with the region's fresh record), or to be fetched. */
    private class Checked(val kept: Boolean, val record: Region?)

    /** The download of one region while it runs; a stopped one starts nothing more. */
    private inner class Active(val regionId: Long) {
        var stopped = false
        private val queues = mapOf(TileKind.MAP to ArrayDeque<RegionTile>(), TileKind.ELEVATION to ArrayDeque())
        private val inFlight = IntArray(TileKind.entries.size)
        private var remaining = 0
        private val failures = HashMap<Int, Int>()
        private val timers = HashSet<Cancellable>()
        private var reading: Cancellable? = null
        private var readFailures = 0

        fun start() {
            reading = platform.tasks.io("offline regions: the tiles of region $regionId are read", {
                regions.region(regionId) to regions.tiles(regionId)
            }) { result ->
                reading = null
                if (stopped) return@io
                val (record, list) = result.getOrNull() ?: (null to emptyList())
                if (record == null || (list.isEmpty() && record.tilesTotal > 0)) {
                    // The records cannot be read now (or the region is going): try again later.
                    later(delay(++readFailures), "the tiles of region $regionId are read again") { start() }
                    return@io
                }
                merge(listOf(record))
                val left = list.filter { !it.done }
                remaining = left.size
                for (tile in left) queues.getValue(tile.kind).addLast(tile)
                report()
                if (remaining == 0) complete() else pump()
            }
        }

        fun stop() {
            stopped = true
            reading?.cancel()
            reading = null
            timers.forEach { it.cancel() }
            timers.clear()
        }

        private fun pump() {
            for ((kind, queue) in queues) {
                while (!stopped && inFlight[kind.ordinal] < WINDOW && queue.isNotEmpty()) {
                    inFlight[kind.ordinal]++
                    check(queue.removeFirst())
                }
            }
        }

        /**
         * A tile that is kept already counts without a request (REG-5); its claim is taken first, so
         * that it cannot be trimmed meanwhile. A region removed meanwhile keeps no claim (REG-6): its
         * release may have run before this claim.
         */
        private fun check(tile: RegionTile) {
            platform.tasks.io("offline regions: tile ${name(tile)} is looked up", {
                tiles.claim(regionId, tile.kind, tile.key)
                val info = tiles.info(tile.kind, tile.key)
                when {
                    info != null -> Checked(true, counted(tile, info.size))

                    regions.region(regionId) == null -> {
                        tiles.release(regionId)
                        Checked(false, null)
                    }

                    else -> Checked(false, null)
                }
            }) { result ->
                val checked = result.getOrNull()
                when {
                    checked == null -> failed(tile)
                    checked.kept -> done(tile, checked.record)
                    else -> fetch(tile)
                }
            }
        }

        private fun fetch(tile: RegionTile) {
            if (stopped) return
            val server = if (tile.kind == TileKind.MAP) Server.MAP else Server.ELEVATION
            val url = if (tile.kind == TileKind.MAP) MapTiles.url(tile.key) else ElevationStore.url(tile.key)
            scheduler.request(server, Kind.REGION, url, emptyMap(), priority = 0, needed = { !stopped && !closed }) { outcome ->
                answered(tile, outcome)
            }
        }

        private fun answered(tile: RegionTile, outcome: Outcome) {
            if (closed) return
            if (outcome is Outcome.Answer && (outcome.status == OK || outcome.status == NOT_PUBLISHED)) {
                val receivedMs = platform.clock.nowMs()
                platform.tasks.io("offline regions: tile ${name(tile)} is kept", {
                    if (outcome.status == OK && !readable(tile.kind, tile.key, outcome.body)) {
                        // An unreadable answer is a failure (NETW-6): not kept, asked for again.
                        null
                    } else if (!tiles.write(tile.kind, tile.key, outcome, receivedMs, claimBy = regionId)) {
                        null
                    } else {
                        Checked(true, counted(tile, if (outcome.status == OK) outcome.body.size.toLong() else 0L))
                    }
                }) { result ->
                    val kept = result.getOrNull()
                    if (kept == null) failed(tile) else done(tile, kept.record)
                }
                return
            }
            if (stopped) return
            if (outcome is Outcome.Failure && outcome.reason == Scheduler.OFFLINE) {
                // Not sent: it waits for the network, which a refresh brings, without counting as a failure.
                inFlight[tile.kind.ordinal]--
                queues.getValue(tile.kind).addFirst(tile)
                later(FIRST_RETRY_MS, "region tiles are asked for again after the network went") { pump() }
                return
            }
            failed(tile)
        }

        /** The tile is counted in the region's records; the region's fresh record, or null where it is not there any more. */
        private fun counted(tile: RegionTile, bytes: Long): Region? {
            regions.markDone(regionId, tile.position, bytes)
            val record = regions.region(regionId)
            // A region removed meanwhile keeps no claim (REG-6).
            if (record == null) tiles.release(regionId)
            return record
        }

        private fun done(tile: RegionTile, record: Region?) {
            if (closed) return
            if (record != null) merge(listOf(record))
            if (stopped) return
            inFlight[tile.kind.ordinal]--
            remaining--
            report()
            if (remaining <= 0) complete() else pump()
        }

        private fun failed(tile: RegionTile) {
            if (stopped || closed) return
            val n = (failures[tile.position] ?: 0) + 1
            failures[tile.position] = n
            later(delay(n), "region tile ${name(tile)} is asked for again (NETW-8)") { check(tile) }
        }

        private fun complete() {
            stopped = true
            val at = platform.clock.nowMs()
            updateRegion(regionId) { it.copy(completedMs = it.completedMs ?: at) }
            platform.tasks.io("offline regions: region $regionId is complete", { regions.complete(regionId, at) }) {}
            if (active === this) active = null
            refresh()
        }

        private fun later(delayMs: Long, label: String, action: () -> Unit) {
            var timer: Cancellable? = null
            timer = platform.clock.schedule(delayMs, label) {
                timers.remove(timer)
                if (!stopped && !closed) action()
            }
            timers.add(timer)
        }

        private fun name(tile: RegionTile) = "${Regions.kindName(tile.kind)} ${tile.key.z}/${tile.key.x}/${tile.key.y}"
    }

    companion object {
        /** The tiles of each kind in work at a time: enough to keep the scheduler's lane of NETW-4 busy. */
        const val WINDOW = 6

        /** The wait before a failed tile is asked for again (NETW-8), doubled at each failure up to [LAST_RETRY_MS]. */
        const val FIRST_RETRY_MS = 5_000L
        const val LAST_RETRY_MS = 300_000L

        private const val OK = 200
        private const val NOT_PUBLISHED = 404

        /** The wait after the [n]th failure. */
        fun delay(n: Int): Long {
            var wait = FIRST_RETRY_MS
            repeat((n - 1).coerceAtMost(16)) { wait = minOf(LAST_RETRY_MS, wait * 2) }
            return minOf(LAST_RETRY_MS, wait)
        }
    }
}
