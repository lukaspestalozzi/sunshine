package sunshine.app.data

import java.time.ZoneId
import sunshine.app.platform.Ambient
import sunshine.app.platform.BackgroundWork
import sunshine.app.platform.Busy
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Clock
import sunshine.app.platform.ConnectivitySource
import sunshine.app.platform.DeviceState
import sunshine.app.platform.HttpEngine
import sunshine.app.platform.HttpEvents
import sunshine.app.platform.HttpRequest
import sunshine.app.platform.LocationSource
import sunshine.app.platform.MonotonicStopwatch
import sunshine.app.platform.Platform
import sunshine.app.platform.Stopwatch
import sunshine.app.platform.Storage
import sunshine.app.platform.Tasks
import sunshine.app.testhook.KeptTileKind
import sunshine.app.testhook.TestHook
import sunshine.core.Cancel
import sunshine.core.TileDecoder
import sunshine.core.TileKey

/**
 * A clock for the unit tests of the network's services: time moves only by [advance], which fires
 * the due timers in order (by due instant, then by scheduling) on the calling thread, as the
 * harness's simulated clock does on the main thread (STEPS 5.4).
 */
class FakeClock(var now: Long = START) : Clock {
    private class Timer(val due: Long, val seq: Long, val label: String, val action: () -> Unit) {
        var cancelled = false
    }

    private val timers = ArrayList<Timer>()
    private var seq = 0L

    override fun nowMs(): Long = now

    override fun zone(): ZoneId = ZoneId.of("Europe/Zurich")

    override fun refreshZone() {}

    override fun schedule(delayMs: Long, label: String, action: () -> Unit): Cancellable {
        val timer = Timer(now + delayMs.coerceAtLeast(0), seq++, label, action)
        synchronized(timers) { timers.add(timer) }
        return Cancellable {
            timer.cancelled = true
            synchronized(timers) { timers.remove(timer) }
        }
    }

    override fun stopwatch(): Stopwatch = MonotonicStopwatch()

    /** The labels of the timers that wait. */
    fun pending(): List<String> = synchronized(timers) { timers.sortedWith(compareBy({ it.due }, { it.seq })).map { it.label } }

    /** Moves the clock by [ms], firing every timer due on the way at its instant; [between] runs after each. */
    fun advance(ms: Long, between: () -> Unit = {}) {
        val target = now + ms
        while (true) {
            val next = synchronized(timers) { timers.filter { it.due <= target }.minWithOrNull(compareBy({ it.due }, { it.seq })) } ?: break
            synchronized(timers) { timers.remove(next) }
            now = maxOf(now, next.due)
            if (!next.cancelled) next.action()
            between()
        }
        now = target
        between()
    }

    companion object {
        /** 2025-12-21 11:00:00 UTC, the scenarios' default start (STEPS 4.1). */
        const val START = 1_766_314_800_000L
    }
}

/**
 * Tasks that run nothing by themselves: posts and work wait in one queue until [runAll], which the
 * test's thread (its "main thread") calls. Thread-safe: other threads may queue. [waiting] pauses
 * the calling thread's token as the app's tasks do.
 *
 * To order work as the device's io pool can, a test may run the first task of a label before those
 * queued ahead of it ([runFirst]), stop before one ([runUntil]), and hold the results of tasks
 * whose work has run until it delivers them ([hold], [deliverHeld]).
 */
class QueuedTasks : Tasks {
    private class Queued(val label: String, val action: () -> Unit)

    private val queue = ArrayDeque<Queued>()
    private val holding = ArrayList<String>()
    private val held = ArrayList<Queued>()
    override val busy: Busy = Busy()

    override fun <T> compute(label: String, work: (Cancel) -> T, done: (Result<T>) -> Unit): Cancellable = run(label, work = {
        work(Cancel { false })
    }, done)

    override fun <T> io(label: String, work: () -> T, done: (Result<T>) -> Unit): Cancellable = run(label, work, done)

    private fun <T> run(label: String, work: () -> T, done: (Result<T>) -> Unit): Cancellable {
        var cancelled = false
        add(label) {
            if (!cancelled) {
                val result = runCatching(work)
                val hold = synchronized(queue) { holding.any { label.startsWith(it) } }
                if (hold) {
                    synchronized(queue) { held.add(Queued(label) { if (!cancelled) done(result) }) }
                } else {
                    done(result)
                }
            }
        }
        return Cancellable { cancelled = true }
    }

    override fun <T> waiting(label: String, block: () -> T): T {
        val token = busy.current() ?: return block()
        token.pause(label)
        try {
            return block()
        } finally {
            token.resume()
        }
    }

    override fun post(label: String, action: () -> Unit) = add(label, action)

    private fun add(label: String, action: () -> Unit) {
        synchronized(queue) { queue.addLast(Queued(label, action)) }
    }

    /** Runs everything queued, also what that queues, in order. */
    fun runAll() {
        while (true) {
            val next = synchronized(queue) { queue.removeFirstOrNull() } ?: return
            next.action()
        }
    }

    /** Runs the first thing queued, if any; whether there was one. */
    fun runNext(): Boolean {
        val next = synchronized(queue) { queue.removeFirstOrNull() } ?: return false
        next.action()
        return true
    }

    /** Runs in order what is queued, also what that queues, until the next task's label starts with [labelStart]; whether one is next. */
    fun runUntil(labelStart: String): Boolean {
        while (true) {
            val next = synchronized(queue) {
                val first = queue.firstOrNull() ?: return false
                if (first.label.startsWith(labelStart)) return true
                queue.removeFirst()
            }
            next.action()
        }
    }

    /** Runs the first queued task whose label starts with [labelStart], before those ahead of it; whether there was one. */
    fun runFirst(labelStart: String): Boolean {
        val next = synchronized(queue) {
            val i = queue.indexOfFirst { it.label.startsWith(labelStart) }
            if (i < 0) return false
            queue.removeAt(i)
        }
        next.action()
        return true
    }

    /** From now on, the result of a task whose label starts with [labelStart] waits, after its work, until [deliverHeld]. */
    fun hold(labelStart: String) {
        synchronized(queue) { holding.add(labelStart) }
    }

    /** Queues the held results in the order their work ran, and holds nothing more. */
    fun deliverHeld() {
        synchronized(queue) {
            holding.clear()
            queue.addAll(held)
            held.clear()
        }
    }

    val queued: Int get() = synchronized(queue) { queue.size }
}

/** The network as a test drives it: each request waits until the test answers it. */
class FakeHttp(private val clock: Clock? = null) : HttpEngine {
    inner class Exchange(val request: HttpRequest, val events: HttpEvents) {
        var cancelled = false

        /** The instant of the test's clock at which the request was sent. */
        val sentAt: Long = clock?.nowMs() ?: 0
        val url: String get() = request.url

        fun connect() = events.connected()

        fun answer(status: Int = 200, headers: Map<String, String> = emptyMap(), body: ByteArray = ByteArray(0)) {
            check(!cancelled) { "answering a cancelled request: $url" }
            events.connected()
            events.firstByte()
            events.done(status, headers, body)
        }

        fun fail(reason: String = "network error") {
            check(!cancelled) { "failing a cancelled request: $url" }
            events.failed(reason)
        }
    }

    val sent = ArrayList<Exchange>()

    override fun start(request: HttpRequest, events: HttpEvents): Cancellable {
        val exchange = Exchange(request, events)
        synchronized(sent) { sent.add(exchange) }
        return Cancellable { exchange.cancelled = true }
    }

    /** The requests sent so far and not ended by the test or cancelled. */
    fun open(): List<Exchange> = synchronized(sent) { sent.filter { !it.cancelled } }

    fun urls(): List<String> = synchronized(sent) { sent.map { it.url } }

    fun last(): Exchange = synchronized(sent) { sent.last() }
}

/** A device's network that the test switches. */
class FakeConnectivity(var isOnline: Boolean = true) : ConnectivitySource {
    private val listeners = LinkedHashSet<() -> Unit>()

    override fun online(): Boolean = isOnline

    override fun metered(): Boolean = false

    override fun listen(onChange: () -> Unit): Cancellable {
        listeners.add(onChange)
        return Cancellable { listeners.remove(onChange) }
    }

    /** Switches the network and tells the listeners at once (the caller is the main thread). */
    fun set(online: Boolean) {
        isOnline = online
        listeners.toList().forEach { it() }
    }
}

/**
 * An elevation tile's body as the tests write it: one byte, the height in m of every pixel; any
 * other body does not decode (TERR-1).
 */
val heightDecoder = TileDecoder { bytes ->
    if (bytes.size != 1) {
        null
    } else {
        val raw = (32768 + bytes[0]) * 256
        IntArray(512 * 512) { 0xFF000000.toInt() or raw }
    }
}

/** The body of an elevation tile of [heightM] m everywhere, for [heightDecoder]. */
fun demBody(heightM: Int): ByteArray = byteArrayOf(heightM.toByte())

/** What the app reported of kept tiles' reads (step 248). */
class ReadsHook : TestHook {
    val reads = java.util.Collections.synchronizedList(ArrayList<Pair<KeptTileKind, TileKey>>())

    override fun keptTileRead(kind: KeptTileKind, key: TileKey, atMs: Long) {
        reads.add(kind to key)
    }
}

/** A platform of the parts that the network's services use; every other part fails the test when touched. */
class NetPlatform(
    override val clock: Clock = FakeClock(),
    override val tasks: Tasks = QueuedTasks(),
    override val http: HttpEngine = FakeHttp(),
    override val connectivity: ConnectivitySource = FakeConnectivity(),
    private val storageOrNull: Storage? = null,
    override val decoder: TileDecoder = TileDecoder { null },
    override val hook: TestHook? = ReadsHook()
) : Platform {
    override val storage: Storage get() = storageOrNull ?: error("no storage in this test")
    override val ambient: Ambient get() = error("no ambient in this test")
    override val location: LocationSource get() = error("no location in this test")
    override val work: BackgroundWork get() = error("no background work in this test")
    override val device: DeviceState get() = error("no device state in this test")
    override val cores: Int = 2
}
