package sunshine.app.engine

import androidx.compose.runtime.State
import androidx.compose.runtime.mutableStateOf
import java.util.concurrent.CopyOnWriteArrayList
import sunshine.app.data.FakeClock
import sunshine.app.data.FakeConnectivity
import sunshine.app.data.FakeHttp
import sunshine.app.platform.Ambient
import sunshine.app.platform.BackgroundWork
import sunshine.app.platform.Busy
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Clock
import sunshine.app.platform.ConnectivitySource
import sunshine.app.platform.DeviceState
import sunshine.app.platform.HttpEngine
import sunshine.app.platform.LocationSource
import sunshine.app.platform.Platform
import sunshine.app.platform.Storage
import sunshine.app.platform.Tasks
import sunshine.app.testhook.Computation
import sunshine.app.testhook.KeptTileKind
import sunshine.app.testhook.TestHook
import sunshine.core.Camera
import sunshine.core.Cancel
import sunshine.core.LatLon
import sunshine.core.TileDecoder
import sunshine.core.TileKey
import sunshine.core.ViewArea

/** A platform of the parts that the engine uses, with [cores] processors; every other part fails the test when touched. */
class EnginePlatform(
    override val tasks: Tasks,
    override val cores: Int = 4,
    override val clock: Clock = FakeClock(),
    override val http: HttpEngine = FakeHttp(),
    override val connectivity: ConnectivitySource = FakeConnectivity(),
    private val storageOrNull: Storage? = null,
    override val decoder: TileDecoder = TileDecoder { null },
    override val hook: TestHook? = EngineHook()
) : Platform {
    override val storage: Storage get() = storageOrNull ?: error("no storage in this test")
    override val ambient: Ambient get() = error("no ambient in this test")
    override val location: LocationSource get() = error("no location in this test")
    override val work: BackgroundWork get() = error("no background work in this test")
    override val device: DeviceState get() = error("no device state in this test")
}

/** What the engine reported: computations with their instants, kept tiles read, measured durations. */
class EngineHook : TestHook {
    data class Event(val computation: Computation, val atMs: Long, val started: Boolean, val finished: Boolean?, val thread: String)

    // Copy-on-write: the tests read these lists while compute threads add to them; a synchronized
    // list's iterator is not safe without holding its lock (ConcurrentModificationException).
    val events: MutableList<Event> = CopyOnWriteArrayList()
    val measured: MutableList<Pair<String, Long>> = CopyOnWriteArrayList()
    val keptReads: MutableList<TileKey> = CopyOnWriteArrayList()

    override fun computationStarted(computation: Computation, atMs: Long) {
        events.add(Event(computation, atMs, true, null, Thread.currentThread().name))
    }

    override fun computationEnded(computation: Computation, atMs: Long, finished: Boolean) {
        events.add(Event(computation, atMs, false, finished, Thread.currentThread().name))
    }

    override fun measured(label: String, nanos: Long) {
        measured.add(label to nanos)
    }

    override fun keptTileRead(kind: KeptTileKind, key: TileKey, atMs: Long) {
        if (kind == KeptTileKind.ELEVATION) keptReads.add(key)
    }
}

/**
 * Tasks whose compute jobs run only when the test says so ([Handed.run]), on the test's thread,
 * which stands for the main thread too: posts wait in a queue until [runPosts]. Counts busy as
 * `RealTasks` does: a compute job from its handing over until its result has been delivered.
 */
class ManualTasks : Tasks {
    override val busy: Busy = Busy()

    /** A compute job handed over by the app. */
    inner class Handed<T>(val label: String, private val work: (Cancel) -> T, private val done: (Result<T>) -> Unit) {
        val token: Busy.Token = busy.begin(label)
        var ran = false
            private set

        /** Runs the work as a pool thread would, then delivers its result as the main thread would. */
        fun run() {
            check(!ran) { "$label ran already" }
            ran = true
            val result = runCatching { busy.within(token) { work(Cancel { false }) } }
            try {
                done(result)
            } finally {
                token.end()
            }
        }
    }

    val handed: MutableList<Handed<*>> = ArrayList()
    private val posts = ArrayDeque<() -> Unit>()

    override fun <T> compute(label: String, work: (Cancel) -> T, done: (Result<T>) -> Unit): Cancellable {
        handed.add(Handed(label, work, done))
        return Cancellable { error("Compute never cancels a job through the pool's handle") }
    }

    override fun <T> io(label: String, work: () -> T, done: (Result<T>) -> Unit): Cancellable = error("no io in this test")

    override fun <T> waiting(label: String, block: () -> T): T {
        val token = busy.current() ?: return block()
        token.pause(label)
        try {
            return block()
        } finally {
            token.resume()
        }
    }

    override fun post(label: String, action: () -> Unit) {
        posts.addLast(action)
    }

    /** Runs every post, also those that posts make. */
    fun runPosts() {
        while (true) (posts.removeFirstOrNull() ?: return)()
    }

    /** The labels handed over so far, in order. */
    fun labels(): List<String> = handed.map { it.label }

    /** The first handed job of [label] that has not run. */
    fun job(label: String): Handed<*> = handed.first { it.label == label && !it.ran }
}

/** A camera that the test moves: [move] while moving, [rest] at rest; each change tells the listeners at once. */
class FakeCamera(start: LatLon, zoom: Double = 12.0, atRest: Boolean = true) : CameraInput {
    private val currentCamera = mutableStateOf(Camera(start, zoom))
    private val currentRest = mutableStateOf(atRest)
    private val currentArea = mutableStateOf(ViewArea(start, zoom, 400.0, 850.0))
    private val listeners = LinkedHashMap<Any, () -> Unit>()

    override val camera: State<Camera> = currentCamera
    override val atRest: State<Boolean> = currentRest
    override val area: State<ViewArea> = currentArea

    override fun listen(listener: () -> Unit): Cancellable {
        val key = Any()
        listeners[key] = listener
        return Cancellable { listeners.remove(key) }
    }

    /** One frame of a move: the camera there, not at rest. */
    fun move(to: LatLon, zoom: Double = currentCamera.value.zoom) = set(to, zoom, false)

    /** The camera there, at rest. */
    fun rest(at: LatLon = currentCamera.value.center, zoom: Double = currentCamera.value.zoom) = set(at, zoom, true)

    private fun set(p: LatLon, zoom: Double, rest: Boolean) {
        currentCamera.value = Camera(p, zoom)
        currentArea.value = ViewArea(p, zoom, 400.0, 850.0)
        currentRest.value = rest
        listeners.values.toList().forEach { it() }
    }

    val listening: Int get() = listeners.size
}
