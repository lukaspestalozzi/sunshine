package sunshine.app.data

import androidx.compose.runtime.State
import androidx.compose.runtime.mutableIntStateOf
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.RejectedExecutionException
import java.util.concurrent.TimeUnit
import java.util.concurrent.locks.ReentrantLock
import kotlin.concurrent.withLock
import sunshine.app.platform.Busy
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Platform
import sunshine.core.Cancel
import sunshine.core.TileAnswer
import sunshine.core.TileKey
import sunshine.core.TileLoader
import sunshine.core.decodeDem

/** Where a tile's data came from, for the debug box (CFG-4, step 225; the website's decision 15). */
enum class TileSource { NETWORK, STORAGE, MEMORY, UNAVAILABLE }

/** The decoded elevation tiles held in memory: their bytes and their number ("Memory: x.x MiB in n elevation tiles"). */
data class MemoryUse(val bytes: Long, val tiles: Int)

/**
 * The elevation tiles of every calculation (design D4.7): memory, then the [TileStore], then the
 * [Scheduler].
 *
 * - **Memory**: decoded tiles and "not published", the least recently used out first beyond
 *   [MEMORY_LIMIT_BYTES] (BUDGET-6: 128 tiles of 768 KiB, more than the 57 of the widest horizon).
 *   Each keeps the instant its freshness ends: online, a tile past it whose request has not failed
 *   since its need last changed is decided again as storage would decide it, so revalidated
 *   (NETW-5; review C-R10: memory gave it whatever its age, also one used offline or after a
 *   failure).
 * - **Storage**: a kept tile is used while it is fresh, and whatever its age while offline or after
 *   its request failed (NETW-5, NETW-6). A use marks it as used (REG-7).
 * - **Network**: an expired kept tile is revalidated with its validators (NETW-5); a 200 replaces
 *   it, a 304 makes it fresh again, a 404 is kept as "not published". Any other status, a failure,
 *   or a body that does not decode (TERR-1) is a failure: the kept tile is used, else the tile is
 *   unavailable. One request a tile however many computations wait (NETW-3); a request that no
 *   waiting computation needs any more when its turn comes is dropped unsent.
 * - **Retries** (NETW-8): a tile whose request failed is not requested again until its need
 *   changes ([forgetFailures], called when the camera rests at another location or area) or the
 *   network returns, which also counts up [retries] so that the computations that missed tiles
 *   run again. Until then such a tile with none kept is unavailable: once storage has shown that
 *   none is kept, it is answered so from memory while no tile has been kept since
 *   ([TileStore.puts]), without a look into storage (round 6: a horizon with its far tiles
 *   unavailable looked into storage for 45 tiles a run).
 *
 * [load] runs on a compute thread, never the main thread: it blocks, its task's token paused under
 * the store's lock (not busy, design D5.3), until each key is decided or its [Cancel] says so; the keys left
 * undecided are missing from its answer. Storage and decoding run on `Tasks.io`, requests on the
 * main thread. Thread-safe.
 */
class ElevationStore(
    private val platform: Platform,
    private val scheduler: Scheduler,
    private val tiles: TileStore,
    private val connectivity: Connectivity,
    /** The bound of the decoded tiles in memory (BUDGET-6); a test makes it smaller. */
    private val memoryLimitBytes: Long = MEMORY_LIMIT_BYTES
) : TileLoader,
    AppService {
    private val lock = ReentrantLock()
    private val changed = lock.newCondition()
    private val memory = LinkedHashMap<TileKey, Held>(MEMORY_ENTRIES, LOAD_FACTOR, true)
    private var memoryBytes = 0L
    private var memoryTiles = 0
    private val pending = HashMap<TileKey, Pending>()
    private val failed = HashSet<TileKey>()

    /** The tiles decided from the network whose write to storage has not ended ([finishThenKeep]). */
    private val keeping = HashMap<TileKey, TileAnswer>()

    /** The answers still to be written to storage, in their order, and whether [keepAll] runs. */
    private val toKeep = ArrayDeque<ToKeep>()
    private var keeper = false

    /** Of [failed], the tiles that storage did not keep, with [TileStore.puts] as it stood before storage was asked. */
    private val unkept = HashMap<TileKey, Long>()

    @Volatile private var online = connectivity.online.value

    @Volatile private var closed = false
    private val retryCount = mutableIntStateOf(0)
    private val subscription: Cancellable = connectivity.listen { networkChanged() }

    /** Counts up each time the network returns: tiles that failed or were missing offline may be had now (NETW-8, STATE-2). Main thread. */
    val retries: State<Int> = retryCount

    /** Blocks the calling compute thread (not busy while it waits) until each key has its answer, or [cancel] says so. */
    override fun load(keys: Collection<TileKey>, cancel: Cancel): Map<TileKey, TileAnswer> = load(keys, cancel, DEFAULT_PRIORITY, null)

    /**
     * A loader for one calculation, whose requests have [priority] within the elevation tiles (higher
     * first, NETW-4), and which records where each of its tiles came from (the debug box, CFG-4).
     */
    fun loader(priority: Int = DEFAULT_PRIORITY): Recording = Recording(priority)

    /** A loader that records the source of each tile it decided. */
    inner class Recording internal constructor(private val priority: Int) : TileLoader {
        private val sources = ConcurrentHashMap<TileKey, TileSource>()

        override fun load(keys: Collection<TileKey>, cancel: Cancel): Map<TileKey, TileAnswer> =
            this@ElevationStore.load(keys, cancel, priority) { key, source -> sources.putIfAbsent(key, source) }

        /** The source of each tile this loader decided, as first decided. */
        fun sources(): Map<TileKey, TileSource> = HashMap(sources)

        /**
         * How many of [keys] (all it decided when null) came from each source; a key it did not
         * decide counts as [TileSource.MEMORY] where [memoryForOthers].
         */
        fun counts(keys: Collection<TileKey>? = null, memoryForOthers: Boolean = false): Map<TileSource, Int> {
            val counts = TileSource.entries.associateWithTo(LinkedHashMap()) { 0 }
            for (key in keys ?: sources.keys) {
                val source = sources[key] ?: if (memoryForOthers) TileSource.MEMORY else continue
                counts[source] = counts.getValue(source) + 1
            }
            return counts
        }
    }

    /** The decoded tiles held in memory now (CFG-4). */
    fun memory(): MemoryUse = lock.withLock { MemoryUse(memoryBytes, memoryTiles) }

    /** The tile in memory, or null; it does not wait and does not touch storage or the network. */
    fun inMemory(key: TileKey): TileAnswer? = lock.withLock { memory[key]?.answer }

    /** The need changed (the camera rests at another location or area): tiles that failed may be requested again (NETW-8). */
    fun forgetFailures() {
        lock.withLock {
            failed.clear()
            unkept.clear()
        }
    }

    override fun close() {
        subscription.cancel()
        lock.withLock {
            // Closed and every open tile answered in one step under the lock: a waiting calculation
            // that sees [closed] finds its tiles answered too (review A-R2).
            closed = true
            for (p in pending.values) release(p, TileAnswer.Unavailable, TileSource.UNAVAILABLE)
            pending.clear()
            toKeep.clear()
            keeping.clear()
            memory.clear()
            memoryBytes = 0
            memoryTiles = 0
            changed.signalAll()
        }
    }

    // --- loading -----------------------------------------------------------------------------------------------

    /** A tile held in memory, with the first instant at which it is no longer fresh (NETW-5). */
    private class Held(val answer: TileAnswer, val freshUntilMs: Long)

    /** A tile being decided: by storage on `Tasks.io`, then perhaps by a request. Under [lock]. */
    private class Pending(val key: TileKey, val priority: Int) {
        val waiters = ArrayList<Waiter>()
        var answer: TileAnswer? = null
        var source: TileSource? = null
    }

    /** An answer of the network that [keepAll] writes to storage. */
    private class ToKeep(val key: TileKey, val outcome: Outcome.Answer, val receivedMs: Long)

    /** A calculation that waits; its token is resumed by whoever releases it (`Busy`). Under [lock]. */
    private class Waiter(val cancel: Cancel, val token: Busy.Token?) {
        var paused = false
    }

    private fun load(
        keys: Collection<TileKey>,
        cancel: Cancel,
        priority: Int,
        record: ((TileKey, TileSource) -> Unit)?
    ): Map<TileKey, TileAnswer> {
        val answers = LinkedHashMap<TileKey, TileAnswer>()
        if (closed) {
            for (key in keys) {
                answers[key] = TileAnswer.Unavailable
                record?.invoke(key, TileSource.UNAVAILABLE)
            }
            return answers
        }
        val waiter = Waiter(cancel, platform.tasks.busy.current())
        val owned = ArrayList<Pending>()
        val waits = ArrayList<Pending>()
        val puts = tiles.puts(TileKind.ELEVATION)
        val nowMs = platform.clock.nowMs()
        val online = this.online
        lock.withLock {
            for (key in LinkedHashSet(keys)) {
                if (closed) {
                    // Closed since the check above: no tile opens after close(), which answered the open ones.
                    answers[key] = TileAnswer.Unavailable
                    record?.invoke(key, TileSource.UNAVAILABLE)
                    continue
                }
                // Offline, or after a failure until the need changes (NETW-8), a tile held is used whatever its age.
                val held = memory[key]?.takeIf { !online || key in failed || nowMs < it.freshUntilMs }?.answer ?: keeping[key]
                if (held != null) {
                    answers[key] = held
                    record?.invoke(key, TileSource.MEMORY)
                    continue
                }
                if (unkept[key] == puts && key in failed && pending[key] == null) {
                    // Its request failed and none is kept (NETW-6, NETW-8), as [resolve] would find.
                    answers[key] = TileAnswer.Unavailable
                    record?.invoke(key, TileSource.UNAVAILABLE)
                    continue
                }
                val p = pending[key] ?: Pending(key, priority).also {
                    pending[key] = it
                    owned.add(it)
                }
                p.waiters.add(waiter)
                waits.add(p)
            }
        }
        for (p in owned) {
            platform.tasks.io("elevation tile ${name(p.key)} from storage", { resolve(p) }) { result ->
                result.exceptionOrNull()?.let {
                    finish(p, TileAnswer.Unavailable, TileSource.UNAVAILABLE, failure = true)
                    throw it
                }
            }
        }
        if (waits.isEmpty()) return answers
        // The calculation waits under the store's lock, as `Tasks.waiting` would make it wait, but
        // its token is paused only here, while a tile is still open, and [release] resumes it under
        // the same lock: "idle" never shows while an answered calculation is about to go on (a
        // pause before the lock left such a moment between an answer and the wait).
        lock.withLock {
            try {
                while (true) {
                    var open = 0
                    for (p in waits) {
                        val answer = p.answer
                        if (answer == null) {
                            open++
                        } else if (p.key !in answers) {
                            answers[p.key] = answer
                            record?.invoke(p.key, p.source ?: TileSource.UNAVAILABLE)
                        }
                    }
                    if (open == 0 || cancel.cancelled() || closed) break
                    if (!waiter.paused && waiter.token != null) {
                        // It waits for the rest, not busy (Busy).
                        waiter.token.pause("elevation tiles")
                        waiter.paused = true
                    }
                    changed.await(POLL_MS, TimeUnit.MILLISECONDS)
                }
            } finally {
                for (p in waits) p.waiters.remove(waiter)
                if (waiter.paused) {
                    waiter.paused = false
                    waiter.token?.resume()
                }
            }
        }
        return answers
    }

    /** On `Tasks.io`: decides a tile from storage, or asks the network. */
    private fun resolve(p: Pending) {
        val key = p.key
        if (closed) return finish(p, TileAnswer.Unavailable, TileSource.UNAVAILABLE, failure = false)
        val online = this.online
        val failedBefore = lock.withLock { key in failed }
        val puts = tiles.puts(TileKind.ELEVATION)
        val info = tiles.info(TileKind.ELEVATION, key)
        if (failedBefore && info == null) {
            lock.withLock { if (key in failed) unkept[key] = puts }
            return finish(p, TileAnswer.Unavailable, TileSource.UNAVAILABLE, failure = false)
        }
        var usable = info != null
        if (info != null && (!online || failedBefore || info.freshAt(platform.clock.nowMs()))) {
            val stored = fromStore(key)
            if (stored != null) return finish(p, stored.answer, TileSource.STORAGE, failure = false, stored.freshUntilMs)
            usable = false
        }
        if (!online || failedBefore) return finish(p, TileAnswer.Unavailable, TileSource.UNAVAILABLE, failure = false)
        val headers = if (info != null && usable) info.validators() else emptyMap()
        // What a 304 makes fresh again: the kept answer whose validators these are.
        val sent = headers.takeIf { info != null && usable }
        platform.tasks.post("request elevation tile ${name(key)}") {
            if (closed) return@post
            scheduler.request(Server.ELEVATION, Kind.ELEVATION, url(key), headers, p.priority, needed = { stillNeeded(p) }) { outcome ->
                val now = platform.clock.nowMs()
                platform.tasks.io("elevation tile ${name(key)} answered", { answered(p, outcome, now, sent) }) { result ->
                    result.exceptionOrNull()?.let {
                        finish(p, TileAnswer.Unavailable, TileSource.UNAVAILABLE, failure = true)
                        throw it
                    }
                }
            }
        }
    }

    /** Main thread, when the request's turn comes: whether a calculation still waits for it; if none does, the tile is left undecided. */
    private fun stillNeeded(p: Pending): Boolean = lock.withLock {
        if (p.waiters.any { !it.cancel.cancelled() }) return@withLock true
        if (pending[p.key] === p) pending.remove(p.key)
        false
    }

    /** On `Tasks.io`: what an answer gives (NETW-5, NETW-6, TERR-1, TERR-2). */
    private fun answered(p: Pending, outcome: Outcome, now: Long, sent: Map<String, String>?) {
        val key = p.key
        if (closed) return finish(p, TileAnswer.Unavailable, TileSource.UNAVAILABLE, failure = false)
        if (outcome is Outcome.Answer) {
            when (outcome.status) {
                OK -> {
                    val answer = decodeDem(key, outcome.body, platform.decoder)
                    if (answer is TileAnswer.Data) return finishThenKeep(p, answer, outcome, now)
                }

                NOT_FOUND -> return finishThenKeep(p, TileAnswer.NotPublished, outcome, now)

                NOT_MODIFIED -> if (sent != null) {
                    tiles.refresh(TileKind.ELEVATION, key, sent, outcome.headers, now)
                    val stored = fromStore(key)
                    if (stored != null) return finish(p, stored.answer, TileSource.STORAGE, failure = false, stored.freshUntilMs)
                }
            }
        }
        // A failure (NETW-6): the kept tile whatever its age, else unavailable.
        val stored = fromStore(key)
        if (stored != null) {
            finish(p, stored.answer, TileSource.STORAGE, failure = true, stored.freshUntilMs)
        } else {
            finish(p, TileAnswer.Unavailable, TileSource.UNAVAILABLE, failure = true)
        }
    }

    /**
     * On `Tasks.io`: an answer from the network (200 or 404) decides the tile at once; it is kept
     * after that, by [keepAll]. The waiting calculations go on while tiles are written (round 13: a
     * horizon at 85° S waited about 730 times for a batch of its 3216 tiles, each time also for
     * their files' sync and the index's commit, and the next batch's io queued behind those
     * writes). Until its write ends a tile stays at hand in [keeping], also if memory gives it up
     * meanwhile, so that it is never requested twice (NETW-3).
     */
    private fun finishThenKeep(p: Pending, answer: TileAnswer, outcome: Outcome.Answer, receivedMs: Long) {
        val start = lock.withLock {
            if (closed) return@withLock false
            keeping[p.key] = answer
            toKeep.addLast(ToKeep(p.key, outcome, receivedMs))
            val idle = !keeper
            keeper = true
            idle
        }
        finish(p, answer, TileSource.NETWORK, failure = false, freshUntilMs(outcome.headers, receivedMs))
        if (start) {
            try {
                platform.tasks.io("keeping elevation tiles", { keepAll() }) { result -> result.exceptionOrNull()?.let { throw it } }
            } catch (e: RejectedExecutionException) {
                // The pools are shut down (a harness ends its scenario): the calculation has its
                // tile, and nothing is kept any more (CI, 17 December, a unit test's end).
                lock.withLock {
                    keeper = false
                    toKeep.clear()
                    keeping.clear()
                }
            }
        }
    }

    /**
     * On `Tasks.io`, one task at a time: writes the tiles of [toKeep] to storage in their order
     * until none is left. One io thread writes, the others stay free for the calculations' tiles;
     * the task, and with it `Busy`, lasts until every tile is kept.
     */
    private fun keepAll() {
        try {
            while (true) {
                val next = lock.withLock {
                    val first = toKeep.removeFirstOrNull()
                    if (first == null) keeper = false
                    first
                } ?: return
                try {
                    if (!closed) tiles.write(TileKind.ELEVATION, next.key, next.outcome, next.receivedMs)
                } finally {
                    lock.withLock { keeping.remove(next.key) }
                }
            }
        } catch (t: Throwable) {
            lock.withLock { keeper = false }
            throw t
        }
    }

    /** Whether a 200's body is a tile that decodes (NETW-6, TERR-1): a region download keeps only such a tile. On `Tasks.io`. */
    fun readable(key: TileKey, bytes: ByteArray): Boolean = decodeDem(key, bytes, platform.decoder) is TileAnswer.Data

    /** The kept tile decoded, with the instant its freshness ends, marked as used; null where none is kept or it does not decode. */
    private fun fromStore(key: TileKey): Held? {
        val stored = tiles.read(TileKind.ELEVATION, key) ?: return null
        val answer = if (stored.notPublished) TileAnswer.NotPublished else decodeDem(key, stored.body!!, platform.decoder)
        if (answer is TileAnswer.Unavailable) return null
        tiles.touch(TileKind.ELEVATION, key)
        return Held(answer, stored.freshUntilMs)
    }

    /**
     * Decides a tile: held in memory unless unavailable, fresh until [freshUntilMs], remembered as
     * failed where its request failed, and its waiters released.
     */
    private fun finish(p: Pending, answer: TileAnswer, source: TileSource, failure: Boolean, freshUntilMs: Long = Long.MIN_VALUE) {
        lock.withLock {
            if (p.answer != null) return
            if (pending[p.key] === p) pending.remove(p.key)
            if (failure) failed.add(p.key)
            if (!closed && answer !is TileAnswer.Unavailable) remember(p.key, Held(answer, freshUntilMs))
            release(p, answer, source)
            changed.signalAll()
        }
    }

    /** Under [lock]: gives the answer and resumes the waiters' tokens before they wake (Busy). */
    private fun release(p: Pending, answer: TileAnswer, source: TileSource) {
        if (p.answer != null) return
        p.answer = answer
        p.source = source
        for (w in p.waiters) {
            if (w.paused) {
                w.paused = false
                w.token?.resume()
            }
        }
    }

    /** Under [lock]: holds a tile in memory, the least recently used out first beyond the bound (BUDGET-6). */
    private fun remember(key: TileKey, held: Held) {
        memory.remove(key)?.let { forget(it) }
        memory[key] = held
        val answer = held.answer
        if (answer is TileAnswer.Data) {
            memoryBytes += answer.tile.bytes
            memoryTiles++
        }
        val eldest = memory.entries.iterator()
        while ((memoryBytes > memoryLimitBytes || memory.size > MEMORY_ENTRIES) && memory.size > 1 && eldest.hasNext()) {
            val entry = eldest.next()
            if (entry.key == key) continue
            forget(entry.value)
            eldest.remove()
        }
    }

    private fun forget(held: Held) {
        val answer = held.answer
        if (answer is TileAnswer.Data) {
            memoryBytes -= answer.tile.bytes
            memoryTiles--
        }
    }

    /** Main thread: when the network returns, tiles that failed or were missing may be had (NETW-8, STATE-2). */
    private fun networkChanged() {
        if (closed) return
        val now = connectivity.online.value
        online = now
        if (!now) return
        lock.withLock {
            failed.clear()
            unkept.clear()
        }
        retryCount.intValue++
    }

    companion object {
        /** 128 decoded tiles of 768 KiB (BUDGET-6; the website keeps 128 in each worker, its decision 24). */
        const val MEMORY_LIMIT_BYTES: Long = 128L * 768 * 1024

        /** "Not published" takes no room, but there are not more entries than this. */
        const val MEMORY_ENTRIES = 4096

        const val DEFAULT_PRIORITY = 0

        private const val LOAD_FACTOR = 0.75f

        /** How often a waiting calculation asks its [Cancel] (real time; nothing of S waits on it). */
        private const val POLL_MS = 10L
        private const val OK = 200
        private const val NOT_MODIFIED = 304
        private const val NOT_FOUND = 404

        /** The request of SRC-1 for an elevation tile. */
        fun url(key: TileKey): String = "https://${Server.ELEVATION.host}/${key.z}/${key.x}/${key.y}.webp"

        private fun name(key: TileKey): String = "${key.z}/${key.x}/${key.y}"
    }
}
