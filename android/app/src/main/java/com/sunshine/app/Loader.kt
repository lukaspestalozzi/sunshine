package com.sunshine.app

import java.util.concurrent.TimeUnit

/** Why a kind's part of a region can't go on for now (REG-6). */
enum class Trouble {
    /** The server fails. */
    SERVER,

    /** A tile can't be written. */
    STORAGE,
}

/**
 * What the loader of one kind of tile has to do.
 *
 * @property regions all regions
 * @property deleted those whose tiles are to be released
 * @property current the id of the one to load now
 */
class Plan(val regions: List<RegionTiles>, val deleted: List<RegionTiles>, val current: Long?, val mayLoad: Boolean)

/**
 * How far a loader has come.
 *
 * @property counts how many tiles of each region are stored or known to be missing, by its id
 * @property sizes the bytes of each region whose tiles it has all found stored
 * @property released the ids of the deleted regions that are gone
 * @property bytes what all stored tiles take
 */
class Loaded(
    val counts: Map<Long, Int>,
    val sizes: Map<Long, Long>,
    val released: Set<Long>,
    val trouble: Trouble?,
    val bytes: Long,
)

/**
 * Loads the part of the regions that is of one kind of tile, one region at a time and beside everything else (REG-5), and renews old tiles
 * that were shown, of regions and of swisstopo (NETW-5). It belongs to the thread of the server's gate. The iPhone has the
 * same in `Loader.swift`.
 *
 * It goes through the columns of a region and asks for the tiles that aren't stored, until it finds every one of them.
 *
 * @param load asks for a tile. It then says what came, if anything, and whether that is stored.
 */
class Loader(
    private val gate: Gate,
    private val store: TileStore,
    private val isOnline: () -> Boolean,
    private val load: (TileId, (KeptTile?, Boolean) -> Unit) -> Gate.Request,
) {
    /** @property isRetry whether it asks a server in trouble whether it goes again */
    private class Load(val request: Gate.Request, val isRenewal: Boolean, val isRetry: Boolean) {
        /** Who else needs the tile. */
        val waiting = mutableListOf<(KeptTile?) -> Unit>()
    }

    /** Hears what has changed. */
    var changed: (Loaded) -> Unit = {}

    private val loads = mutableMapOf<TileId, Load>()
    private val renewals = linkedSetOf<TileId>()
    private var mayLoad = false
    private val sizes = mutableMapOf<Long, Long>()
    private val marked = mutableSetOf<Long>()
    private val releasing = mutableSetOf<Long>()
    private val released = mutableSetOf<Long>()
    private var trouble: Trouble? = null
    private var failures = 0
    private var hasFollowed = false

    /** The region that is loaded now, and where the search for its missing tiles is. */
    private var region: RegionTiles? = null
    private var columns = emptySequence<TileRange>().iterator()
    private val missing = ArrayDeque<TileId>()
    private var size = 0L
    private var isComplete = true
    private var hasAsked = false

    init {
        gate.beginDownload += ::begin
    }

    fun follow(plan: Plan) =
        gate.execute {
            store.need(plan.regions)
            sizes.keys.retainAll(store.counts.keys)
            // After a pause, the server gets a new chance at once.
            if (plan.mayLoad && !mayLoad) recover()
            mayLoad = plan.mayLoad
            if (region?.id != plan.current) {
                // Those of a region that was deleted.
                for ((id, one) in loads.toMap()) if (!one.isRenewal && one.waiting.isEmpty()) loads.remove(id)!!.request.drop()
                region = plan.regions.find { it.id == plan.current }
                recover()
                search()
            }
            if (!hasFollowed) releaseStrays()
            hasFollowed = true
            for (one in plan.regions) if (marked.add(one.id)) mark(one.id, one.allColumns())
            for (one in plan.deleted) if (releasing.add(one.id)) release(one.id, one.allColumns())
            report()
            gate.download()
        }

    /** Looks whether it can go on. While the phone sleeps, nothing wakes it up by itself. */
    fun wake() = gate.execute(gate::download)

    /** Asks for a stored tile again, beside everything else. */
    fun renew(id: TileId) {
        if (id !in loads) renewals += id
        gate.download()
    }

    /** Waits for a tile that is just loaded. [answer] gets what came. Says whether it is. */
    fun join(id: TileId, answer: (KeptTile?) -> Unit): Boolean = loads[id]?.waiting?.add(answer) ?: false

    /** Other tiles than before can be stored now. */
    fun storeOpened() {
        sizes.clear()
        search()
        report()
        gate.download()
    }

    /** In steps, so that tiles can be had in between. */
    fun shrink() {
        if (store.shrink() == Step.MORE) gate.execute(::shrink) else report()
    }

    fun report() = changed(Loaded(store.counts.toMap(), sizes.toMap(), released.toSet(), trouble, store.bytes))

    /** Begins the next request, if there is one now. */
    private fun begin(): Boolean {
        // A server in trouble gets one request after the other (NETW-8).
        if (trouble != null && loads.isNotEmpty()) return false
        val renewal = if (isOnline()) renewals.firstOrNull()?.also { renewals -= it } else null
        val id = renewal ?: nextMissing() ?: return false
        loads[id] = Load(load(id) { tile, isStored -> loaded(id, tile, isStored) }, renewal != null, isRetry = trouble != null)
        return true
    }

    private fun loaded(id: TileId, tile: KeptTile?, isStored: Boolean) {
        // It was dropped before.
        val load = loads.remove(id) ?: return
        if (trouble != null && !load.isRetry) {
            // It was on its way when another one failed. Whether that is over, the next one says.
        } else if (isStored) {
            recover()
        } else if (tile != null) {
            fail(Trouble.STORAGE)
        } else if (isOnline()) {
            fail(Trouble.SERVER)
        }
        load.waiting.forEach { it(tile) }
        report()
        gate.download()
    }

    /** NETW-8 */
    private fun fail(why: Trouble) {
        trouble = why
        gate.holdDownloads(minOf(FIRST_WAIT_NANOS shl minOf(failures++, 10), LONGEST_WAIT_NANOS))
    }

    private fun recover() {
        if (trouble == null) return
        trouble = null
        failures = 0
        gate.holdDownloads(0)
    }

    /** Begins to look for the missing tiles of the region. */
    private fun search() {
        columns = region?.allColumns() ?: emptySequence<TileRange>().iterator()
        missing.clear()
        size = 0
        isComplete = true
        hasAsked = false
    }

    private fun nextMissing(): TileId? {
        val region = region
        if (region == null || !mayLoad || region.id in sizes) return null
        repeat(COLUMNS_AT_ONCE) {
            while (missing.isNotEmpty()) {
                val id = missing.removeFirst()
                // The map may have loaded it meanwhile, or do so just now. The next search looks again.
                if (id in loads || gate.isAskedFor(id) || store.has(id)) continue
                hasAsked = true
                return id
            }
            if (columns.hasNext()) {
                val column = store.claim(columns.next())
                if (column == null) {
                    fail(Trouble.STORAGE)
                    search()
                    report()
                    wake()
                    return null
                }
                missing += column.missing
                size += column.bytes
                if (column.missing.isNotEmpty()) isComplete = false
            } else if (isComplete) {
                sizes[region.id] = size
                report()
                return null
            } else if (loads.isNotEmpty()) {
                return null
            } else {
                val isMapLoading = !hasAsked
                search()
                if (isMapLoading) return later(WAIT_FOR_MAP_NANOS)
            }
        }
        return later()
    }

    /** Goes on after so long, and after what the map has asked for meanwhile. */
    private fun later(nanos: Long = 0): TileId? {
        gate.holdDownloads(nanos)
        wake()
        return null
    }

    /**
     * What is stored of a region stays from now on, although its turn may come much later. Each start does it again, in case the
     * phone has lost its power before it was written.
     */
    private fun mark(id: Long, columns: Iterator<TileRange>) {
        repeat(COLUMNS_AT_ONCE) {
            if (!columns.hasNext()) return
            if (!store.mark(id, columns.next())) {
                marked -= id
                return
            }
        }
        gate.execute { mark(id, columns) }
    }

    /** The tiles of a deleted region are like all others from now on, but those that another region needs. */
    private fun release(id: Long, columns: Iterator<TileRange>) {
        repeat(COLUMNS_AT_ONCE) {
            if (!columns.hasNext()) {
                // First this: once the region has left the list, nobody would release them again.
                store.settle()
                released += id
                shrink()
                return
            }
            // It is tried again when the app starts next.
            if (!store.release(columns.next())) return
        }
        gate.execute { release(id, columns) }
    }

    /** Once at each start, in steps. A failure is tried again at the next one. */
    private fun releaseStrays() {
        when (store.releaseStrays()) {
            Step.MORE -> gate.execute(::releaseStrays)
            Step.DONE -> shrink()
            Step.FAILED -> {}
        }
    }

    private companion object {
        /** So many are looked at in one go. */
        const val COLUMNS_AT_ONCE = 8

        val FIRST_WAIT_NANOS = TimeUnit.SECONDS.toNanos(5)
        val LONGEST_WAIT_NANOS = TimeUnit.MINUTES.toNanos(5)
        val WAIT_FOR_MAP_NANOS = TimeUnit.SECONDS.toNanos(1)
    }
}
