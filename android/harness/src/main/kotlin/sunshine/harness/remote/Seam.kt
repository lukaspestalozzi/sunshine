package sunshine.harness.remote

import android.content.Intent
import android.os.Bundle
import android.view.KeyEvent
import java.io.File
import java.time.ZoneId
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicLong
import sunshine.app.data.Resolution
import sunshine.app.engine.TimedView
import sunshine.app.engine.Work
import sunshine.app.engine.WorkRun
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Clock
import sunshine.app.platform.HttpEngine
import sunshine.app.platform.HttpEvents
import sunshine.app.platform.HttpRequest
import sunshine.app.platform.MonotonicStopwatch
import sunshine.app.platform.Stopwatch
import sunshine.app.testhook.Computation
import sunshine.app.testhook.ComputationKind
import sunshine.app.testhook.DrawnTile
import sunshine.app.testhook.KeptTileKind
import sunshine.app.testhook.PositionRequest
import sunshine.app.testhook.TestHook
import sunshine.core.Camera
import sunshine.core.LatLon
import sunshine.core.TileKey
import sunshine.harness.app.StorageEnd
import sunshine.harness.app.StorageView
import sunshine.harness.geo.TileKeyH
import sunshine.harness.run.AppEnded
import sunshine.harness.run.StoredWord
import sunshine.harness.stub.StubWorld
import sunshine.harness.world.Horizons
import sunshine.harness.world.StorageCondition
import sunshine.harness.world.World
import sunshine.harness.world.WorldStorage

/**
 * The names of the seam's calls (change emulator-driver, design-stages-2-3.md R3, R4, R8): the
 * app's calls into the world (`world.*`, served by [WorldServer]) and the driver's calls of the
 * app's timers and HTTP events (`seam.*`, answered by [AgentSeam] through the agent's core).
 */
object SeamMethods {
    const val SCHEDULE = "world.schedule"
    const val CANCEL = "world.cancel"
    const val ZONE = "world.zone"
    const val REFRESH_ZONE = "world.refreshZone"
    const val HTTP_START = "world.httpStart"
    const val HTTP_CANCEL = "world.httpCancel"
    const val REPORT = "world.report"
    const val REPORTS_REACHED = "world.reportsReached"
    const val STORAGE_FULL = "world.storageFull"
    const val STORAGE_TAKE_END = "world.storageTakeEnd"
    const val STORAGE_CUT = "world.storageCut"
    const val STORAGE_READ = "world.storageRead"
    const val STORAGE_REMOVAL_FAILS = "world.storageRemovalFails"
    const val STORAGE_LOW = "world.storageLow"

    const val ATTACH = "world.attach"
    const val HORIZONS = "world.horizons"
    const val APP_THREW = "world.appThrew"
    const val CREATED = "world.created"
    const val PLATFORM_KEY = "world.platformKey"
    const val PERMISSIONS_ASKED = "world.permissionsAsked"
    const val OPENED = "world.opened"
    const val STUB_PLAN = "world.stubPlan"
    const val STUB_RELEASE = "world.stubRelease"
    const val STUB_KEEP = "world.stubKeep"
    const val STUB_KEPT = "world.stubKept"
    const val ARRIVED = "world.arrived"
    const val WORK = "world.work"

    const val FIRE = "seam.fire"
    const val DIE = "seam.die"
    const val CONNECTIVITY = "seam.connectivity"
    const val STACKS = "seam.stacks"
    const val PROOF_REPORTS = "seam.proofReports"

    /** The kind of the reports that [PROOF_REPORTS] sends; only the driver's proof of the barrier receives them. */
    const val PROOF = "proof"
    const val HTTP_EVENT = "seam.httpEvent"

    /** In every call of the driver into the agent: S as the driver has it (O3, R3.1). */
    const val S = "s"

    const val ID = "id"
    const val DELAY = "delay"
    const val LABEL = "label"
    const val VALUE = "value"

    /** When the app's owed work is due, in S's ms (`world.work`). */
    const val DUE = "due"
    const val URL = "url"
    const val METHOD = "method"
    const val NAMES = "names"
    const val VALUES = "values"
    const val KIND = "kind"
    const val STATUS = "status"
    const val BODY = "body"
    const val REASON = "reason"
    const val PATH = "path"
    const val WHAT = "what"
    const val POWER_LOSS = "powerLoss"
    const val KEY = "key"
    const val AT = "at"
    const val DOUBLES = "doubles"
    const val LONGS = "longs"
    const val FLAGS = "flags"
    const val STRINGS = "strings"
    const val THREAD = "thread"
    const val THREADS = "threads"
    const val EACH = "each"
    const val CLASS = "class"
    const val STACK = "stack"
}

/**
 * The world as the app reaches it across processes (R1, R8): the app's timers in S's one queue
 * (R4), its requests to the servers, the hook's reports and the storage's conditions. Each
 * handler touches only the world's own thread-safe state and calls the agent only from a timer
 * of S, which fires on the driver's step thread (R3.3).
 */
class WorldServer(
    private val world: World,
    private val agent: Rpc.Endpoint,
    /** The driver's record of an exception that escaped the app's code (STEPS.md 4.7). */
    private val uncaught: (thread: String, e: Throwable) -> Unit,
    /** Where the creations of the app's activities go, as the agent reports them (step 3b.2). */
    private val creations: Creations = Creations(),
    /** Where the ends of the timing steps' works go, as the agent reports them (4.8). */
    private val workRuns: WorkRuns = WorkRuns()
) : Rpc.Handler {
    private val timers = ConcurrentHashMap<Long, Cancellable>()
    private val requests = ConcurrentHashMap<Long, Cancellable>()
    private val ends = ConcurrentHashMap<Long, WorldStorage.ArmedEnd>()
    private val endIds = AtomicLong()

    /** The hook's reports received so far: the barrier of idle (R3.4) waits until the agent's count of those sent is reached. */
    val reportsReceived = AtomicLong()

    /**
     * The platform's injection of key events, where the driver has one (R7): the agent has no
     * instrumentation, so a key that the platform must deliver (a back, a key without a text
     * field's focus) comes here and the driver injects it as the shell. Null in the loopback,
     * where no key goes through the platform.
     */
    @Volatile var platformKey: ((KeyEvent) -> Unit)? = null

    /**
     * Where the app's requests of permissions go, where the driver keeps them (step 3b): the agent
     * reports each request before the platform sees it, so the access before it can be read. Null
     * in the loopback, where the harness's own process keeps them.
     */
    @Volatile var permissionsAsked: ((List<String>) -> Unit)? = null

    /**
     * Where the app's background work goes (stage 4, L6): the agent reports each change of the
     * real WorkManager's work, whether work is owed and which runs, and the driver, the platform
     * scheduler's clock, keeps it across the app's processes. Null in the loopback.
     */
    @Volatile var work: ((owed: Boolean, running: List<String>, dueMs: Long) -> Unit)? = null

    /**
     * Where the app's starts of activities outside it go, where the driver keeps them
     * (`Device.Opened`, steps 111 to 113): the agent reports each one instead of starting it. Null
     * in the loopback, where the harness's own process watches the starts.
     */
    @Volatile var opened: ((Intent) -> Unit)? = null

    /**
     * A process of the app has built its core and waits before any code of the app runs (stage 4,
     * L2): the driver holds the call until its step thread takes the process ([number], [pid]).
     * Null in the loopback, where the app's side always exists.
     */
    @Volatile var arrived: ((number: Int, pid: Int) -> Unit)? = null

    /**
     * The app's process ended (stage 4, L3): what it had in the world goes with it, its timers in
     * S's queue (R4: none fires into the next process) and its requests in progress (the servers
     * see them cancelled; the request log keeps them). The world itself stays.
     */
    fun processEnded() {
        timers.values.forEach { it.cancel() }
        timers.clear()
        requests.values.forEach { it.cancel() }
        requests.clear()
        ends.clear()
    }

    override fun handle(method: String, args: Bundle): Bundle {
        val out = Bundle()
        val s = world.clock.s
        when (method) {
            SeamMethods.SCHEDULE -> {
                val id = args.getLong(SeamMethods.ID)
                // The label stays the app's own: the messages of idle and of a runaway timer name it (5.4, 5.5).
                timers[id] = s.schedule(args.getLong(SeamMethods.DELAY), args.getString(SeamMethods.LABEL)!!) {
                    timers.remove(id)
                    agent.call(SeamMethods.FIRE, Bundle().apply { putLong(SeamMethods.ID, id) })
                }
            }

            SeamMethods.CANCEL -> timers.remove(args.getLong(SeamMethods.ID))?.cancel()

            // A new process counts its reports from 0 (R3.4); then the driver holds it until it takes it (L2).
            SeamMethods.ARRIVED -> {
                reportsReceived.set(0)
                arrived?.invoke(args.getInt(SeamMethods.ID), args.getInt(SeamMethods.VALUE))
            }

            // The start state of a process of the app (O7): for now S alone.
            SeamMethods.ATTACH -> out.putLong(SeamMethods.S, s.nowMs())

            // What the world states now: the agent asks before each of the app's activities is created (R8).
            SeamMethods.HORIZONS -> HorizonsWire.write(out, world.horizons)

            // The app's exception on one of its threads, with its class and message as the app had them (R10).
            SeamMethods.APP_THREW -> {
                val thread = args.getString(SeamMethods.THREAD)!!
                uncaught(
                    thread,
                    AppEnded(
                        thread,
                        args.getString(SeamMethods.CLASS)!!,
                        args.getString(SeamMethods.VALUE),
                        Rpc.RemoteStack(args.getString(SeamMethods.STACK)!!)
                    )
                )
            }

            // An activity of the app is about to be created (`AppProbe.watchCreations`); the app waits for the watchers.
            SeamMethods.CREATED -> creations.fire(
                args.getBoolean(SeamMethods.VALUE),
                if (args.containsKey(SeamMethods.ID)) args.getLong(SeamMethods.ID) else null
            )

            SeamMethods.PLATFORM_KEY -> {
                val inject = platformKey ?: throw IllegalStateException("this world has no platform that injects keys")
                @Suppress("DEPRECATION")
                inject(checkNotNull(args.getParcelable<KeyEvent>(SeamMethods.VALUE)) { "a key without its event" })
            }

            SeamMethods.WORK -> {
                val keep = work ?: throw IllegalStateException("this world keeps no background work of the app")
                keep(
                    args.getBoolean(SeamMethods.VALUE),
                    checkNotNull(args.getStringArrayList(SeamMethods.ID)) { "work without what runs" },
                    args.getLong(SeamMethods.DUE, Long.MAX_VALUE)
                )
            }

            SeamMethods.PERMISSIONS_ASKED -> {
                val keep = permissionsAsked ?: throw IllegalStateException("this world keeps no requests of permissions")
                keep(checkNotNull(args.getStringArrayList(SeamMethods.VALUE)) { "a request without its permissions" })
            }

            SeamMethods.OPENED -> {
                val keep = opened ?: throw IllegalStateException("this world keeps no starts of activities outside the app")
                @Suppress("DEPRECATION")
                keep(checkNotNull(args.getParcelable<Intent>(SeamMethods.VALUE)) { "a start without its intent" })
            }

            // The self-test's stub acts on the world (R11), as it does in the harness's own process.
            SeamMethods.STUB_PLAN -> StubWorld.Local(world).plan(
                args.getString(SeamMethods.ID)!!,
                args.getString(SeamMethods.VALUE)!!,
                args.getLong(SeamMethods.DELAY)
            )

            SeamMethods.STUB_RELEASE -> StubWorld.Local(world).release(args.getString(SeamMethods.ID)!!)

            SeamMethods.STUB_KEEP -> StubWorld.Local(world).keep(args.getString(SeamMethods.VALUE)!!)

            SeamMethods.STUB_KEPT -> out.putString(SeamMethods.VALUE, StubWorld.Local(world).kept())

            SeamMethods.ZONE -> out.putString(SeamMethods.VALUE, s.zone().id)

            SeamMethods.REFRESH_ZONE -> {
                s.refreshZone()
                out.putString(SeamMethods.VALUE, s.zone().id)
            }

            SeamMethods.HTTP_START -> {
                val id = args.getLong(SeamMethods.ID)
                val request = HttpRequest(args.getString(SeamMethods.URL)!!, args.getString(SeamMethods.METHOD)!!, HookWire.readMap(args))
                requests[id] = world.servers.start(request, ProxyEvents(id))
            }

            // Kept after the answer, as the app's own cancellation of a finished request reaches the servers too.
            SeamMethods.HTTP_CANCEL -> requests[args.getLong(SeamMethods.ID)]?.cancel()

            // The reports' flow control (R3.4): the agent's sender waits until the world has read up to its window.
            SeamMethods.REPORTS_REACHED -> {
                val count = args.getLong(SeamMethods.VALUE)
                val until = System.nanoTime() + REACHED_MS * 1_000_000
                while (reportsReceived.get() < count && System.nanoTime() - until < 0) Thread.sleep(1)
                out.putLong(SeamMethods.VALUE, reportsReceived.get())
            }

            // One way across processes (R3.4): nothing goes back, so a failure is the world's finding.
            SeamMethods.REPORT -> try {
                when (args.getString(SeamMethods.KIND)) {
                    FRAME_VERDICT -> world.hook.judged(
                        args.getLongArray(SeamMethods.VALUE)!!,
                        args.getInt(SeamMethods.ID),
                        args.getString(SeamMethods.LABEL)
                    )

                    WORK_DONE -> WorkWire.readDone(args).let { (id, result) -> workRuns.done(id, result) }

                    else -> HookWire.deliver(args, world.hook)
                }
            } catch (e: Throwable) {
                world.fault("the harness failed: the hook's report `${args.getString(SeamMethods.KIND)}` could not be read: $e")
            } finally {
                reportsReceived.incrementAndGet()
            }

            SeamMethods.STORAGE_FULL -> out.putBoolean(SeamMethods.VALUE, world.storage.condition == StorageCondition.FULL)

            SeamMethods.STORAGE_LOW -> out.putBoolean(SeamMethods.VALUE, world.storage.condition == StorageCondition.LOW)

            SeamMethods.STORAGE_TAKE_END -> world.storage.takeEnd(File(args.getString(SeamMethods.PATH)!!))?.let { end ->
                val id = endIds.incrementAndGet()
                ends[id] = end
                out.putLong(SeamMethods.ID, id)
                out.putString(SeamMethods.WHAT, end.what)
                out.putBoolean(SeamMethods.POWER_LOSS, end.powerLoss)
            }

            // On the writing thread, as the armed end's action runs in one process (steps 61, 219).
            SeamMethods.STORAGE_CUT -> ends.remove(args.getLong(SeamMethods.ID))!!.onCut()

            SeamMethods.STORAGE_READ -> world.storage.recordRead(
                args.getString(SeamMethods.KIND)!!,
                args.getIntArray(SeamMethods.KEY)!!.let { TileKeyH(it[0], it[1], it[2]) },
                args.getLong(SeamMethods.AT)
            )

            SeamMethods.STORAGE_REMOVAL_FAILS -> out.putBoolean(
                SeamMethods.VALUE,
                world.storage.takeRemovalFailure(StoredWord.valueOf(args.getString(SeamMethods.WHAT)!!))
            )

            else -> throw IllegalArgumentException("the world has no method $method")
        }
        return out
    }

    /** The events of one request of the app: each is a call of the agent, run on its main thread (R8). */
    private inner class ProxyEvents(private val id: Long) : HttpEvents {
        private fun send(kind: String, fill: Bundle.() -> Unit = {}) {
            agent.call(
                SeamMethods.HTTP_EVENT,
                Bundle().apply {
                    putLong(SeamMethods.ID, id)
                    putString(SeamMethods.KIND, kind)
                    fill()
                }
            )
        }

        override fun connected() = send("connected")

        override fun firstByte() = send("firstByte")

        override fun progress() = send("progress")

        override fun done(status: Int, headers: Map<String, String>, body: ByteArray) = send("done") {
            putInt(SeamMethods.STATUS, status)
            HookWire.writeMap(this, headers)
            Rpc.putBytes(this, SeamMethods.BODY, body)
        }

        override fun failed(reason: String) = send("failed") { putString(SeamMethods.REASON, reason) }
    }
}

/**
 * The timing steps' works in progress on the driver's side (`AppProbe.works` across processes,
 * 4.8): each start keeps its `done` under a number; the agent reports the work's end through the
 * seam, and [done] runs it on the thread that serves the report. A cancelled work's end is dropped.
 */
class WorkRuns {
    private val ids = AtomicLong()
    private val pending = ConcurrentHashMap<Long, (Result<WorkRun>) -> Unit>()

    fun add(done: (Result<WorkRun>) -> Unit): Long = ids.incrementAndGet().also { pending[it] = done }

    /** True when [id] was still in progress. */
    fun remove(id: Long): Boolean = pending.remove(id) != null

    fun done(id: Long, result: Result<WorkRun>) {
        pending.remove(id)?.invoke(result)
    }
}

/** A timing steps' work as data (4.8): its start (the work and the timed view) and its end (the run, or why it failed). */
object WorkWire {
    private const val ID = "work.id"
    private const val WORK = "work.work"
    private const val VIEW = "work.view"
    private const val INSTANT = "work.instant"
    private const val RESOLUTION = "work.resolution"
    private const val NANOS = "work.nanos"
    private const val TILES = "work.tiles"
    private const val FAILURE = "work.failure"

    fun writeStart(bundle: Bundle, id: Long, work: Work, view: TimedView) {
        bundle.putLong(ID, id)
        bundle.putString(WORK, work.name)
        bundle.putDoubleArray(VIEW, doubleArrayOf(view.widthPt, view.heightPt, view.zoom, view.center.lat, view.center.lon))
        bundle.putLong(INSTANT, view.instantMs)
        bundle.putIntArray(RESOLUTION, intArrayOf(view.resolution.cellPt, view.resolution.stepMinutes))
    }

    fun readStart(bundle: Bundle): Triple<Long, Work, TimedView> {
        val v = bundle.getDoubleArray(VIEW)!!
        val resolution = bundle.getIntArray(RESOLUTION)!!.let { Resolution(it[0], it[1]) }
        val view = TimedView(v[0], v[1], v[2], LatLon(v[3], v[4]), bundle.getLong(INSTANT), resolution)
        return Triple(bundle.getLong(ID), Work.valueOf(bundle.getString(WORK)!!), view)
    }

    /** A failure crosses as its message, or as the exception's text where it has none, as step 195 names it. */
    fun writeDone(bundle: Bundle, id: Long, result: Result<WorkRun>) {
        bundle.putLong(ID, id)
        result.fold(
            { run ->
                bundle.putLong(NANOS, run.nanos)
                bundle.putIntArray(TILES, run.tilesRead.flatMap { listOf(it.z, it.x, it.y) }.toIntArray())
            },
            { e -> bundle.putString(FAILURE, e.message ?: e.toString()) }
        )
    }

    fun readDone(bundle: Bundle): Pair<Long, Result<WorkRun>> {
        val id = bundle.getLong(ID)
        bundle.getString(FAILURE)?.let { return id to Result.failure(WorkFailed(it)) }
        val t = bundle.getIntArray(TILES)!!
        val tiles = (0 until t.size / 3).map { TileKey(t[3 * it], t[3 * it + 1], t[3 * it + 2]) }.toSet()
        return id to Result.success(WorkRun(bundle.getLong(NANOS), tiles))
    }

    /** A work that failed in the app's process, with its message as the app's exception had it. */
    class WorkFailed(message: String) : RuntimeException(message)
}

/**
 * The watchers of the app's activities' creations on the driver's side (`AppProbe.watchCreations`
 * across processes, step 3b.2): the agent reports each creation through the seam, and [fire] runs
 * on the thread that serves the report, while the app waits (R3.3).
 */
class Creations {
    private val watchers = java.util.concurrent.CopyOnWriteArrayList<(Boolean, Long?) -> Unit>()

    fun watch(created: (launch: Boolean, graph: Long?) -> Unit): () -> Unit {
        watchers.add(created)
        return { watchers.remove(created) }
    }

    fun fire(launch: Boolean, graph: Long?) {
        for (w in watchers) w(launch, graph)
    }
}

/**
 * The app's side of the seam (R4, R8): the platform's clock, HTTP, hook and storage view over
 * the world's endpoint, and the answers to the driver's `seam.*` calls. [onMain] runs a block on
 * the app's main thread, where the timers' actions and the HTTP events run.
 */
class AgentSeam(
    private val world: Rpc.Endpoint,
    /**
     * The hook's reports one way (R3.4), where the world is in another process; null in the
     * loopback, where each report is a call that returns after the world has it.
     */
    private val oneway: ((method: String, args: Bundle) -> Unit)? = null,
    private val onMain: (() -> Unit) -> Unit
) {
    /** S as the driver's last call gave it (O3). */
    @Volatile var s: Long = 0L

    /** The hook's reports sent so far; the app's part of idle carries the count (R3.4). */
    val reportsSent = AtomicLong()

    /** The platform's network, once the platform is built: the driver's radio sets it while the app runs (R8). */
    @Volatile var network: ((online: Boolean, metered: Boolean) -> Unit)? = null

    /**
     * The end of the app's process on the writing thread at step 61's cut and step 219's loss of power (the product owner, 2026-12-21): in the
     * agent it kills the process and never returns, so no code of the app runs after the cut; null
     * in the loopback, where the harness's process is the app's.
     */
    @Volatile var dieAtCut: (() -> Unit)? = null

    /** Step 239's judge in the app's process (O4), told of each frame after its report; null where the scenario has no step 239. */
    @Volatile var onFrame: ((atMs: Long) -> Unit)? = null

    /** The end of the timing steps' work [id] (4.8): a report, so that it reaches the world after the reads of the work's tiles. */
    fun workDone(id: Long, result: Result<WorkRun>) = sendReport(
        Bundle().apply {
            putString(SeamMethods.KIND, WORK_DONE)
            WorkWire.writeDone(this, id, result)
        }
    )

    /** Step 239's verdict on the frames drawn at [frames] (O4): a report, so that it reaches the world after theirs. */
    fun frameVerdict(frames: LongArray, counted: Int, failure: String?) = sendReport(
        Bundle().apply {
            putString(SeamMethods.KIND, FRAME_VERDICT)
            putLongArray(SeamMethods.VALUE, frames)
            putInt(SeamMethods.ID, counted)
            failure?.let { putString(SeamMethods.LABEL, it) }
        }
    )

    val clock = RemoteClock()
    val http = RemoteHttp()
    val hook = RemoteHook()
    val storage = RemoteStorageView()

    /** A process of the app starts: it takes the start state from the world before it builds anything (O7). */
    fun attach() {
        s = world.call(SeamMethods.ATTACH, Bundle()).getLong(SeamMethods.S)
    }

    /** The self-test's stub's actions on the world (R11), as calls to the driver's world. */
    val stubWorld: StubWorld =
        object : StubWorld {
            override fun plan(server: String, outcome: String, delayMs: Long) {
                world.call(
                    SeamMethods.STUB_PLAN,
                    Bundle().apply {
                        putString(SeamMethods.ID, server)
                        putString(SeamMethods.VALUE, outcome)
                        putLong(SeamMethods.DELAY, delayMs)
                    }
                )
            }

            override fun release(id: String) {
                world.call(SeamMethods.STUB_RELEASE, Bundle().apply { putString(SeamMethods.ID, id) })
            }

            override fun keep(state: String) {
                world.call(SeamMethods.STUB_KEEP, Bundle().apply { putString(SeamMethods.VALUE, state) })
            }

            override fun kept(): String? = world.call(SeamMethods.STUB_KEPT, Bundle()).getString(SeamMethods.VALUE)
        }

    /** What the world states about horizons and the sun now (R8). */
    fun horizons(): Horizons = HorizonsWire.read(world.call(SeamMethods.HORIZONS, Bundle()))

    /** Whether the world's storage is low (step 38), as the app's scheduler reads its storage-not-low constraint. */
    fun storageLow(): Boolean = world.call(SeamMethods.STORAGE_LOW, Bundle()).getBoolean(SeamMethods.VALUE)

    /** An exception escaped the app's code on [thread] (R10): the world records it, as the app's process would before it ends. */
    fun appThrew(thread: String, e: Throwable) {
        world.call(
            SeamMethods.APP_THREW,
            Bundle().apply {
                putString(SeamMethods.THREAD, thread)
                putString(SeamMethods.CLASS, e::class.java.name)
                putString(SeamMethods.VALUE, e.message)
                putString(SeamMethods.STACK, e.stackTraceToString())
            }
        )
    }

    /** A key that the platform's input must deliver (R7): the driver injects it and answers once the app's window has taken it. */
    fun platformKey(event: KeyEvent) {
        world.call(SeamMethods.PLATFORM_KEY, Bundle().apply { putParcelable(SeamMethods.VALUE, event) })
    }

    /** The app asks the platform for [permissions], before the platform sees the request (`LocationApp.Asks`). */
    fun permissionsAsked(permissions: List<String>) {
        world.call(SeamMethods.PERMISSIONS_ASKED, Bundle().apply { putStringArrayList(SeamMethods.VALUE, ArrayList(permissions)) })
    }

    /**
     * The real WorkManager's work changed: whether work is [owed] (enqueued), the tags of what
     * [running] runs, and when the owed work is due in S ([dueMs], `WorkInfo.nextScheduleTimeMillis`
     * on WorkManager's clock, which is S; `Long.MAX_VALUE` when none) (L6).
     */
    fun work(owed: Boolean, running: List<String>, dueMs: Long) {
        world.call(
            SeamMethods.WORK,
            Bundle().apply {
                putBoolean(SeamMethods.VALUE, owed)
                putStringArrayList(SeamMethods.ID, ArrayList(running))
                putLong(SeamMethods.DUE, dueMs)
            }
        )
    }

    /** The app starts an activity outside it ([intent]); the agent blocks the start (`Device.Opened`). */
    fun opened(intent: Intent) {
        world.call(SeamMethods.OPENED, Bundle().apply { putParcelable(SeamMethods.VALUE, intent) })
    }

    /**
     * The process's core is built and no code of the app has run (stage 4, L2): the call returns
     * once the driver's step thread has taken the process [number] with its [pid].
     */
    fun arrived(number: Int, pid: Int) {
        world.call(
            SeamMethods.ARRIVED,
            Bundle().apply {
                putInt(SeamMethods.ID, number)
                putInt(SeamMethods.VALUE, pid)
            }
        )
    }

    /** An activity of the app is about to be created, with the graph's id at that moment (`AppProbe.watchCreations`). */
    fun created(launch: Boolean, graph: Long?) {
        world.call(
            SeamMethods.CREATED,
            Bundle().apply {
                putBoolean(SeamMethods.VALUE, launch)
                graph?.let { putLong(SeamMethods.ID, it) }
            }
        )
    }

    /** Answers a `seam.*` call of the driver. */
    fun handle(method: String, args: Bundle): Bundle {
        when (method) {
            SeamMethods.FIRE -> clock.fire(args.getLong(SeamMethods.ID))

            SeamMethods.HTTP_EVENT -> http.event(args)

            SeamMethods.CONNECTIVITY -> checkNotNull(network) { "the app's platform is not built, so it has no network to set" }(
                args.getBoolean(SeamMethods.VALUE),
                args.getBoolean(SeamMethods.FLAGS)
            )

            // The harness's proof of R3.4 (the driver's `SpikeTest`): numbered reports from several threads at once.
            SeamMethods.PROOF_REPORTS -> return Bundle().apply {
                putLong(SeamMethods.VALUE, proofReports(args.getInt(SeamMethods.THREADS), args.getInt(SeamMethods.EACH)))
                putLong(SeamMethods.EACH, Rpc.onewayRetries.get())
            }

            // Steps 58 and 61 (stage 4, L4): the process ends itself by signal 9 on a Binder thread; no code of the app runs.
            SeamMethods.DIE -> android.os.Process.sendSignal(android.os.Process.myPid(), android.os.Process.SIGNAL_KILL)

            // On the Binder thread, never the main thread, which may be the one that hangs (R2's watchdog).
            SeamMethods.STACKS -> return Bundle().apply { putString(SeamMethods.VALUE, mainStack()) }

            else -> throw IllegalArgumentException("the agent's seam has no method $method")
        }
        return Bundle()
    }

    /**
     * Sends one report of the hook (R3.4): one way where the world is in another process, with flow
     * control. The world's process reads one-way calls into a buffer of about 500 KB, which fills
     * when the app reports faster than the world reads (CI run 50587262002: 10 000 reports from four
     * threads), and while it is full every call into the driver's process fails, the platform's own
     * among them (its accessibility connection to `UiAutomation`). So each [REPORT_WINDOW]-th report
     * waits, as a call, until the world has read all but [REPORT_WINDOW] of those sent.
     */
    private fun sendReport(args: Bundle) {
        val n = reportsSent.incrementAndGet()
        val send = oneway
        if (send == null) {
            world.call(SeamMethods.REPORT, args)
            return
        }
        send(SeamMethods.REPORT, args)
        if (n % REPORT_WINDOW == 0L) {
            world.call(SeamMethods.REPORTS_REACHED, Bundle().apply { putLong(SeamMethods.VALUE, n - REPORT_WINDOW) })
        }
    }

    /**
     * Sends [each] numbered reports of the kind [SeamMethods.PROOF] from each of [threads] threads
     * at once, through the hook's way (R3.4); answers the count of reports sent so far.
     */
    private fun proofReports(threads: Int, each: Int): Long {
        val senders = (0 until threads).map { t ->
            Thread({
                for (i in 0 until each) {
                    val args =
                        Bundle().apply {
                            putString(SeamMethods.KIND, SeamMethods.PROOF)
                            putInt(SeamMethods.THREAD, t)
                            putInt(SeamMethods.ID, i)
                        }
                    sendReport(args)
                }
            }, "proof-$t")
        }
        senders.forEach { it.start() }
        senders.forEach { it.join() }
        return reportsSent.get()
    }

    private fun <T> app(block: () -> T): T {
        var result: Result<T>? = null
        onMain { result = runCatching { Rpc.appCode(block) } }
        return result!!.getOrThrow()
    }

    /** S in the app's process (R4): its value is the driver's, its timers are entries of the driver's queue. */
    inner class RemoteClock : Clock {
        private val ids = AtomicLong()
        private val actions = ConcurrentHashMap<Long, () -> Unit>()

        override fun nowMs(): Long = s

        /** The zone that S keeps in the world, which the harness refreshes at a launch as well as the app (CLOCK-1). */
        override fun zone(): ZoneId = ZoneId.of(world.call(SeamMethods.ZONE, Bundle()).getString(SeamMethods.VALUE)!!)

        override fun refreshZone() {
            world.call(SeamMethods.REFRESH_ZONE, Bundle())
        }

        override fun schedule(delayMs: Long, label: String, action: () -> Unit): Cancellable {
            val id = ids.incrementAndGet()
            actions[id] = action
            world.call(
                SeamMethods.SCHEDULE,
                Bundle().apply {
                    putLong(SeamMethods.ID, id)
                    putLong(SeamMethods.DELAY, delayMs.coerceAtLeast(0))
                    putString(SeamMethods.LABEL, label)
                }
            )
            return Cancellable {
                if (actions.remove(id) !=
                    null
                ) {
                    world.call(SeamMethods.CANCEL, Bundle().apply { putLong(SeamMethods.ID, id) })
                }
            }
        }

        override fun stopwatch(): Stopwatch = MonotonicStopwatch()

        /** The driver's queue reached the timer [id]: its action runs on the main thread as the app's code. */
        fun fire(id: Long) {
            val action = actions.remove(id) ?: return
            app(action)
        }
    }

    /** The app's HTTP (R8): each request goes to the world's servers, its events come back as calls. */
    inner class RemoteHttp : HttpEngine {
        private val ids = AtomicLong()
        private val open = ConcurrentHashMap<Long, HttpEvents>()

        override fun start(request: HttpRequest, events: HttpEvents): Cancellable {
            val id = ids.incrementAndGet()
            open[id] = events
            world.call(
                SeamMethods.HTTP_START,
                Bundle().apply {
                    putLong(SeamMethods.ID, id)
                    putString(SeamMethods.URL, request.url)
                    putString(SeamMethods.METHOD, request.method)
                    HookWire.writeMap(this, request.headers)
                }
            )
            return Cancellable {
                open.remove(id)
                world.call(SeamMethods.HTTP_CANCEL, Bundle().apply { putLong(SeamMethods.ID, id) })
            }
        }

        fun event(args: Bundle) {
            val id = args.getLong(SeamMethods.ID)
            val kind = args.getString(SeamMethods.KIND)!!
            val events = (if (kind == "done" || kind == "failed") open.remove(id) else open[id]) ?: return
            app {
                when (kind) {
                    "connected" -> events.connected()
                    "firstByte" -> events.firstByte()
                    "progress" -> events.progress()
                    "done" -> events.done(args.getInt(SeamMethods.STATUS), HookWire.readMap(args), Rpc.getBytes(args, SeamMethods.BODY)!!)
                    "failed" -> events.failed(args.getString(SeamMethods.REASON)!!)
                    else -> throw IllegalArgumentException("no HTTP event $kind")
                }
            }
        }
    }

    /** The app's test hook (R8): every call is a report with the app's values as data. */
    inner class RemoteHook : TestHook {
        private fun report(kind: String, fill: Bundle.() -> Unit) {
            val args =
                Bundle().apply {
                    putString(SeamMethods.KIND, kind)
                    fill()
                }
            sendReport(args)
        }

        override fun frame(atMs: Long, camera: Camera, tiles: List<DrawnTile>) {
            report("frame") {
                putLong(SeamMethods.AT, atMs)
                putDoubleArray(SeamMethods.VALUE, doubleArrayOf(camera.center.lat, camera.center.lon, camera.zoom))
                HookWire.writeTiles(this, tiles)
            }
            onFrame?.invoke(atMs)
        }

        override fun computationStarted(computation: Computation, atMs: Long) = report("computationStarted") {
            putLong(SeamMethods.AT, atMs)
            HookWire.writeComputation(this, computation)
        }

        override fun computationEnded(computation: Computation, atMs: Long, finished: Boolean) = report("computationEnded") {
            putLong(SeamMethods.AT, atMs)
            HookWire.writeComputation(this, computation)
            putBoolean(SeamMethods.VALUE, finished)
        }

        override fun positionsRequested(request: PositionRequest, atMs: Long) = report("positionsRequested") {
            putLong(SeamMethods.AT, atMs)
            putStringArrayList(SeamMethods.STRINGS, ArrayList(request.providers))
            putBoolean(SeamMethods.VALUE, request.highestAccuracy)
            putLong(SeamMethods.DELAY, request.minIntervalMs)
        }

        override fun positionsStopped(atMs: Long) = report("positionsStopped") { putLong(SeamMethods.AT, atMs) }

        override fun positionTaken(latDeg: Double, lonDeg: Double, accuracyM: Double?, atMs: Long) = report("positionTaken") {
            putLong(SeamMethods.AT, atMs)
            putDoubleArray(
                SeamMethods.DOUBLES,
                if (accuracyM ==
                    null
                ) {
                    doubleArrayOf(latDeg, lonDeg)
                } else {
                    doubleArrayOf(latDeg, lonDeg, accuracyM)
                }
            )
        }

        override fun keptTileRead(kind: KeptTileKind, key: TileKey, atMs: Long) = report("keptTileRead") {
            putLong(SeamMethods.AT, atMs)
            putString(SeamMethods.WHAT, kind.name)
            putIntArray(SeamMethods.KEY, intArrayOf(key.z, key.x, key.y))
        }

        override fun measured(label: String, nanos: Long) = report("measured") {
            putString(SeamMethods.LABEL, label)
            putLong(SeamMethods.AT, nanos)
        }
    }

    /** The world's storage conditions as the app's storage reads them (R8). */
    inner class RemoteStorageView : StorageView {
        override fun full(): Boolean = world.call(SeamMethods.STORAGE_FULL, Bundle()).getBoolean(SeamMethods.VALUE)

        override fun takeEnd(target: File): StorageEnd? {
            val answer = world.call(SeamMethods.STORAGE_TAKE_END, Bundle().apply { putString(SeamMethods.PATH, target.path) })
            if (!answer.containsKey(SeamMethods.ID)) return null
            val id = answer.getLong(SeamMethods.ID)
            val powerLoss = answer.getBoolean(SeamMethods.POWER_LOSS)
            return StorageEnd(answer.getString(SeamMethods.WHAT)!!, powerLoss) {
                world.call(SeamMethods.STORAGE_CUT, Bundle().apply { putLong(SeamMethods.ID, id) })
                // Steps 61 and 219: the world opened the end's window; the process ends here, on the writing thread.
                dieAtCut?.invoke()
            }
        }

        override fun recordRead(kind: String, key: TileKeyH) {
            world.call(
                SeamMethods.STORAGE_READ,
                Bundle().apply {
                    putString(SeamMethods.KIND, kind)
                    putIntArray(SeamMethods.KEY, intArrayOf(key.z, key.x, key.y))
                    putLong(SeamMethods.AT, s)
                }
            )
        }

        override fun takeRemovalFailure(what: StoredWord): Boolean = world.call(
            SeamMethods.STORAGE_REMOVAL_FAILS,
            Bundle().apply {
                putString(SeamMethods.WHAT, what.name)
            }
        ).getBoolean(SeamMethods.VALUE)
    }
}

/** The hook's values and the headers as data (R8): each a writer and a reader. */
object HookWire {
    fun writeMap(bundle: Bundle, map: Map<String, String>) {
        bundle.putStringArrayList(SeamMethods.NAMES, ArrayList(map.keys))
        bundle.putStringArrayList(SeamMethods.VALUES, ArrayList(map.values))
    }

    /** The map in the order written (headers keep their order). */
    fun readMap(bundle: Bundle): Map<String, String> {
        val names = bundle.getStringArrayList(SeamMethods.NAMES)!!
        val values = bundle.getStringArrayList(SeamMethods.VALUES)!!
        return LinkedHashMap<String, String>().apply { names.indices.forEach { put(names[it], values[it]) } }
    }

    fun writeTiles(bundle: Bundle, tiles: List<DrawnTile>) {
        bundle.putIntArray(SeamMethods.KEY, tiles.flatMap { listOf(it.key.z, it.key.x, it.key.y) }.toIntArray())
        bundle.putDoubleArray(SeamMethods.DOUBLES, tiles.flatMap { listOf(it.leftPt, it.topPt, it.rightPt, it.bottomPt) }.toDoubleArray())
    }

    fun readTiles(bundle: Bundle): List<DrawnTile> {
        val keys = bundle.getIntArray(SeamMethods.KEY)!!
        val boxes = bundle.getDoubleArray(SeamMethods.DOUBLES)!!
        return List(keys.size / 3) { i ->
            DrawnTile(
                TileKey(keys[3 * i], keys[3 * i + 1], keys[3 * i + 2]),
                boxes[4 * i],
                boxes[4 * i + 1],
                boxes[4 * i + 2],
                boxes[
                    4 * i +
                        3
                ]
            )
        }
    }

    fun writeComputation(bundle: Bundle, computation: Computation) {
        bundle.putString(SeamMethods.WHAT, computation.kind.name)
        bundle.putString(SeamMethods.LABEL, computation.day)
        computation.stepMs?.let { bundle.putLong(SeamMethods.LONGS, it) }
        bundle.putBoolean(SeamMethods.FLAGS, computation.unknownCells)
    }

    fun readComputation(bundle: Bundle): Computation = Computation(
        ComputationKind.valueOf(bundle.getString(SeamMethods.WHAT)!!),
        bundle.getString(SeamMethods.LABEL),
        if (bundle.containsKey(SeamMethods.LONGS)) bundle.getLong(SeamMethods.LONGS) else null,
        bundle.getBoolean(SeamMethods.FLAGS)
    )

    /** Gives one report of the app to the driver's [hook], as the app's call would have. */
    fun deliver(args: Bundle, hook: TestHook) {
        val at = args.getLong(SeamMethods.AT)
        when (val kind = args.getString(SeamMethods.KIND)!!) {
            "frame" -> args.getDoubleArray(SeamMethods.VALUE)!!.let { c ->
                hook.frame(at, Camera(LatLon(c[0], c[1]), c[2]), readTiles(args))
            }

            "computationStarted" -> hook.computationStarted(readComputation(args), at)

            "computationEnded" -> hook.computationEnded(readComputation(args), at, args.getBoolean(SeamMethods.VALUE))

            "positionsRequested" -> hook.positionsRequested(
                PositionRequest(
                    args.getStringArrayList(SeamMethods.STRINGS)!!.toList(),
                    args.getBoolean(SeamMethods.VALUE),
                    args.getLong(SeamMethods.DELAY)
                ),
                at
            )

            "positionsStopped" -> hook.positionsStopped(at)

            "positionTaken" -> args.getDoubleArray(SeamMethods.DOUBLES)!!.let { d -> hook.positionTaken(d[0], d[1], d.getOrNull(2), at) }

            "keptTileRead" -> hook.keptTileRead(
                KeptTileKind.valueOf(args.getString(SeamMethods.WHAT)!!),
                args.getIntArray(SeamMethods.KEY)!!.let { TileKey(it[0], it[1], it[2]) },
                at
            )

            "measured" -> hook.measured(args.getString(SeamMethods.LABEL)!!, at)

            else -> throw IllegalArgumentException("no report $kind")
        }
    }
}

/** The app's main thread as it is now: its state and its stack, for the watchdog's message (R2). */
internal fun mainStack(): String {
    val main = android.os.Looper.getMainLooper().thread
    return "the main thread is ${main.state}" +
        main.stackTrace.take(MAIN_STACK_FRAMES).joinToString("") { "\n    at $it" }
}

private const val MAIN_STACK_FRAMES = 25

/** The report of step 239's verdict from the app's process (O4), which the driver's hook takes beside the app's own reports. */
private const val FRAME_VERDICT = "frameVerdict"

/** The report of the end of a timing steps' work from the app's process (4.8). */
private const val WORK_DONE = "workDone"

/** The reports that may be on their way to the world at once (R3.4): about 40 KB of the world's buffer. */
private const val REPORT_WINDOW = 128L

/** How long the world waits for the reports of a window before the sender goes on (R3.4); the barrier then names what is missing. */
private const val REACHED_MS = 5_000L
