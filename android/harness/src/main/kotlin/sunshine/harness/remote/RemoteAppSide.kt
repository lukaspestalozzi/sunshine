package sunshine.harness.remote

import android.app.Notification
import android.app.NotificationChannel
import android.content.res.Configuration
import android.graphics.Rect
import android.os.Bundle
import java.util.Locale
import sunshine.app.platform.Cancellable
import sunshine.app.state.Page
import sunshine.core.Camera
import sunshine.core.LatLon
import sunshine.harness.app.SimulatedClock
import sunshine.harness.device.Device
import sunshine.harness.run.StepFailed
import sunshine.harness.side.ActivityState
import sunshine.harness.side.AppProbe
import sunshine.harness.side.AppReading
import sunshine.harness.side.AppSide
import sunshine.harness.side.AppStore
import sunshine.harness.side.AppTime
import sunshine.harness.side.StoreOp
import sunshine.harness.side.UiSource
import sunshine.harness.side.WindowState
import sunshine.harness.ui.Fonts
import sunshine.harness.ui.Timing
import sunshine.harness.world.Horizons
import sunshine.harness.world.World

/** The names of the agent's methods on time, the graph and the files, and of their arguments (R5, R9). */
object SideMethods {
    const val PASS_T = "time.passT"
    const val FRAME = "time.frame"
    const val SETTLE = "time.settle"
    const val COMPOSE_BUSY = "time.composeBusy"
    const val READ = "time.read"
    const val AWAIT_CHANGE = "time.awaitChange"

    const val CAMERA = "probe.camera"
    const val OVERLAY_OPACITY = "probe.overlayOpacityPercent"
    const val PAGE = "probe.page"
    const val GRAPH_ID = "probe.graphId"
    const val REGION_STATUS_LINES = "probe.regionStatusLines"
    const val ACTIVITY = "probe.activity"
    const val KEEPS_SCREEN_ON = "probe.keepsScreenOn"
    const val LOCALE = "probe.locale"
    const val LANDSCAPE = "probe.landscape"
    const val TOUCH_EXPLORATION = "probe.touchExploration"
    const val PACKAGE_NAME = "probe.packageName"
    const val PLACEHOLDERS = "probe.placeholders"
    const val REDUCED_MOTION = "probe.reducedMotion"
    const val WINDOW_INSETS = "probe.windowInsets"
    const val TOUCH_MODE = "probe.inTouchMode"
    const val WINDOW_STATE = "probe.windowState"
    const val FONTS = "probe.fonts"

    /** The prefix of the keys of the font files' bytes in [FONTS]'s answer, followed by the file's index. */
    const val FONT = "font."
    const val DRAIN_MAIN = "probe.drainMain"
    const val PROGRESS_NOTIFICATION = "probe.progressNotification"
    const val NOTIFICATION_CHANNEL = "probe.notificationChannel"
    const val DECLARED_FOREGROUND_TYPES = "probe.declaredForegroundTypes"
    const val LISTEN_ZONE = "probe.listenZone"
    const val ZONE_HEARD = "probe.zoneHeard"

    /** The scheduler of the app's work in the agent's process (`Device.Jobs`): the agent's own, not the app side's. */
    const val JOBS_CONSTRAINTS = "jobs.constraints"
    const val JOBS_RUNNING = "jobs.running"
    const val JOBS_REFUSE_FOREGROUND = "jobs.refuseForeground"

    /** Step 38: the agent listens for the storage monitor's broadcast [ACTION] before the driver forces it, then waits for it. */
    const val JOBS_STORAGE_LISTEN = "jobs.storageListen"
    const val JOBS_STORAGE_HEARD = "jobs.storageHeard"
    const val ACTION = "action"

    const val APPLY_HORIZONS = "probe.applyHorizons"
    const val REBUILD_GRAPH = "probe.rebuildGraph"
    const val END_PROCESS = "probe.endProcess"
    const val WORK_START = "probe.workStart"
    const val WORK_CANCEL = "probe.workCancel"

    const val STORE = "store.run"

    const val CLOSE = "side.close"

    /** In every answer of the agent: the generation of its user interface after the call (R6). */
    const val GENERATION = "generation"

    const val VALUE = "value"
    const val STATE = "state"
    const val MS = "ms"
    const val CHANGES = "changes"
    const val BYTES = "bytes"
    const val BUSY = "busy"
    const val LABELS = "labels"
    const val REPORTS = "reports"
    const val WAITING = "waiting"
    const val COMPOSE = "compose"
    const val LOOPER_IDLE = "looperIdle"
    const val PLATFORM = "platform"
    const val ACTIVITY_CONFIGURATION = "activityConfiguration"
    const val VISIBLE = "visible"
    const val TASK = "task"
    const val MULTI_WINDOW = "multiWindow"
    const val BOUNDS = "bounds"
}

/**
 * The agent's endpoint, which remembers the generation that the agent's last answer carried
 * (R6): the generation changes only inside a call of the agent, so between two calls it is known
 * without a call. A call that failed, or a part that runs outside the agent's calls, leaves it
 * unknown until the next answer.
 */
class Tracked(private val agent: Rpc.Endpoint) : Rpc.Endpoint {
    /** The generation after the last answer, or null when it is not known. */
    @Volatile var generation: Long? = null
        private set

    /** S as the driver has it, sent with every call once the seam crosses (O3), else null. */
    @Volatile var s: (() -> Long)? = null

    override fun call(method: String, args: Bundle): Bundle {
        s?.let { args.putLong(SeamMethods.S, it()) }
        generation = null
        val answer = agent.call(method, args)
        if (answer.containsKey(SideMethods.GENERATION)) generation = answer.getLong(SideMethods.GENERATION)
        return answer
    }

    /** Something ran in the app outside the agent's calls: the next read asks for the generation. */
    fun forget() {
        generation = null
    }
}

/**
 * The [AppSide] across processes (change emulator-driver, design-stages-2-3.md R1): each part
 * calls the agent through [agent]. The members that do not yet cross as data are answered by
 * [staysLocal] until stage 3b: the works; without the seam also S's firing, the
 * horizons' hook and the activities' creations. The driver has no [staysLocal] (step 3b.2): there
 * such a member fails with what it waits for.
 */
class RemoteAppSide(
    endpoint: Rpc.Endpoint,
    private val staysLocal: AppSide?,
    /**
     * With the seam across (step 3a.4, R8): serves the world to the agent through the given
     * [WorldServer], as the start state of an attach does (O7): in the loopback directly, in the
     * driver as a Binder; null while the platform reaches the world directly.
     */
    private val connectSeam: ((world: WorldServer) -> Unit)? = null,
    /**
     * Whether a process of the app is attached now. In the driver the app's process may not run
     * (before the launch, after its end); then the app has no part of idle and no T (step 3b.2).
     * In the loopback the app's side always exists.
     */
    private val attached: () -> Boolean = { true },
    /** The app's files while no process of the app is attached (the driver's store, O6); null in the loopback. */
    offlineStore: Rpc.Endpoint? = null,
    /**
     * A motion of the platform that the driver's own process makes and the app's window waits for
     * on real time (STEPS.md 5.2): the compass's next reading, which the driver injects; the agent's
     * reading names the motions it sees itself (the keyboard).
     */
    driverMotion: () -> String? = { null },
    /** The attach number of the app's process that answers now (stage 4, L3); 0 in the loopback. */
    private val epoch: () -> Int = { 0 }
) : AppSide {
    private val agent = Tracked(endpoint)

    /** The loopback keeps a local side and shares the app's process; the driver has none (step 3b). */
    override val appInThisProcess: Boolean get() = staysLocal != null
    private val seamCrosses = connectSeam != null

    /** The activities' creations as the agent reports them through the seam. */
    private val creations = Creations()

    /** The timing steps' works in progress, whose ends the agent reports through the seam. */
    private val workRuns = WorkRuns()

    init {
        require(staysLocal != null || seamCrosses) { "without a side that stays local the seam must cross" }
    }

    override val ui: UiSource = RemoteUiSource(agent, attached, epoch)
    override val time: AppTime = RemoteAppTime(agent, staysLocal?.time, seamCrosses, attached, driverMotion)
    override val probe: AppProbe = RemoteAppProbe(agent, staysLocal?.probe, seamCrosses, creations, attached, workRuns)
    override val store: AppStore = RemoteAppStore(agent, offlineStore, attached)

    override fun prepare(world: World, uncaught: (thread: String, e: Throwable) -> Unit) {
        connectSeam?.let { connect ->
            agent.s = { world.clock.s.nowMs() }
            val server = WorldServer(world, agent, uncaught, creations, workRuns)
            (time as RemoteAppTime).reportsReceived = { server.reportsReceived.get() }
            connect(server)
        }
        // Each request is tagged with the app's process that sends it (step 175); a side that stays local tags its own.
        if (staysLocal == null) world.log.process = epoch
        staysLocal?.prepare(world, uncaught)
    }

    override fun close() {
        if (attached()) agent.call(SideMethods.CLOSE, Bundle())
    }

    /** The app's process ended or another arrived (stage 4, L3): what the last answer told of the old one is no longer known. */
    fun processChanged() {
        agent.forget()
    }

    /**
     * The device's network changed while the app runs (R8): the app's platform takes it on the
     * agent's side, with S, as the platform's callbacks reach the delivered app.
     */
    fun network(online: Boolean, metered: Boolean) {
        if (!attached()) return
        agent.call(
            SeamMethods.CONNECTIVITY,
            Bundle().apply {
                putBoolean(SeamMethods.VALUE, online)
                putBoolean(SeamMethods.FLAGS, metered)
            }
        )
    }
}

/** A member that does not cross yet, where no side stays local (the driver, step 3b.2). */
internal fun <T> notYetAcross(what: String): T =
    throw UnsupportedOperationException("$what does not cross to the driver yet (change emulator-driver, stage 3b)")

/** [AppTime] across processes (R5). */
class RemoteAppTime(
    private val agent: Tracked,
    private val staysLocal: AppTime?,
    private val seamCrosses: Boolean,
    /** Whether a process of the app is attached; without one the app has no T and nothing in progress. */
    private val attached: () -> Boolean = { true },
    /** The motion of the platform that the driver's process makes ([RemoteAppSide]'s `driverMotion`). */
    private val driverMotion: () -> String? = { null }
) : AppTime {
    override fun passT(ms: Long) {
        if (ms <= 0 || !attached()) return
        agent.call(SideMethods.PASS_T, Bundle().apply { putLong(SideMethods.MS, ms) })
    }

    override fun frame() {
        if (!attached()) return
        agent.call(SideMethods.FRAME, Bundle())
    }

    override fun settle(): Boolean = attached() && agent.call(SideMethods.SETTLE, Bundle()).getBoolean(SideMethods.VALUE)

    override fun composeBusy(): Boolean = attached() && agent.call(SideMethods.COMPOSE_BUSY, Bundle()).getBoolean(SideMethods.VALUE)

    /** The world's count of the hook's reports received, with the seam across (R3.4); null while reports are calls. */
    @Volatile var reportsReceived: (() -> Long)? = null

    override fun read(): AppReading {
        if (!attached()) return NO_PROCESS
        return with(agent.call(SideMethods.READ, Bundle())) {
            awaitReports(getLong(SideMethods.REPORTS))
            AppReading(
                busy = getInt(SideMethods.BUSY),
                labels = getStringArrayList(SideMethods.LABELS)!!,
                waiting = getStringArrayList(SideMethods.WAITING)!!,
                changes = getLong(SideMethods.CHANGES),
                compose = getBoolean(SideMethods.COMPOSE),
                looperIdle = getBoolean(SideMethods.LOOPER_IDLE),
                platform = getString(SideMethods.PLATFORM) ?: driverMotion()
            )
        }
    }

    /**
     * The barrier (R3.4): the app is idle only once the world has every report that the agent sent
     * before it answered. One-way reports to one Binder object arrive in order and survive the
     * sender's end, so the count is reached unless the harness lost one.
     */
    private fun awaitReports(sent: Long) {
        val received = reportsReceived ?: return
        if (received() >= sent) return
        val until = System.nanoTime() + REPORTS_MS * 1_000_000
        while (received() < sent) {
            if (System.nanoTime() - until > 0) {
                throw StepFailed(
                    "the harness failed: ${received()} of the app's $sent reports reached the world within ${REPORTS_MS / 1000} s"
                )
            }
            Thread.sleep(1)
        }
    }

    override fun awaitChange(changes: Long, ms: Long) {
        if (!attached()) return
        agent.call(
            SideMethods.AWAIT_CHANGE,
            Bundle().apply {
                putLong(SideMethods.CHANGES, changes)
                putLong(SideMethods.MS, ms)
            }
        )
    }

    /**
     * With the seam across, each action of the app among S's timers is a call of the agent (R4),
     * so [block] runs on the caller's thread; until then S's timers fire where the app runs.
     */
    override fun <T> firingS(block: () -> T): T = if (seamCrosses) {
        block()
    } else {
        try {
            (staysLocal ?: notYetAcross("S's firing without the seam")).firingS(block)
        } finally {
            agent.forget()
        }
    }

    companion object {
        /** How long the barrier waits for reports that the agent sent (R3.4); they take microseconds. */
        private const val REPORTS_MS = 5_000L

        /** The app's part of idle while no process of the app runs: nothing in progress. */
        val NO_PROCESS =
            AppReading(
                busy = 0,
                labels = emptyList(),
                waiting = emptyList(),
                changes = 0,
                compose = false,
                looperIdle = true,
                platform = null
            )
    }
}

/** [AppProbe] across processes (R9): each member that answers data is one call. */
class RemoteAppProbe(
    private val agent: Tracked,
    private val staysLocal: AppProbe?,
    private val seamCrosses: Boolean,
    /** The creations that the agent reports through the seam. */
    private val creations: Creations,
    /** Whether a process of the app is attached; without one it has no graph, page or activity. */
    private val attached: () -> Boolean = { true },
    /** The timing steps' works in progress, whose ends the agent reports through the seam. */
    private val workRuns: WorkRuns = WorkRuns()
) : AppProbe {
    private fun ask(method: String): Bundle = agent.call(method, Bundle())

    override fun camera(): Camera {
        val v = ask(SideMethods.CAMERA).getDoubleArray(SideMethods.VALUE)!!
        return Camera(LatLon(v[0], v[1]), v[2])
    }

    override fun overlayOpacityPercent(): Int = ask(SideMethods.OVERLAY_OPACITY).getInt(SideMethods.VALUE)

    override fun page(): Page? = if (!attached()) null else ask(SideMethods.PAGE).getString(SideMethods.VALUE)?.let { Page.valueOf(it) }

    override fun graphId(): Long? = if (!attached()) {
        null
    } else {
        ask(SideMethods.GRAPH_ID).let {
            if (it.containsKey(SideMethods.VALUE)) it.getLong(SideMethods.VALUE) else null
        }
    }

    override fun regionStatusLines(): List<String>? = ask(SideMethods.REGION_STATUS_LINES).getStringArrayList(SideMethods.VALUE)

    override fun activity(): ActivityState? = if (!attached()) {
        null
    } else {
        val out = ask(SideMethods.ACTIVITY)
        out.getBooleanArray(SideMethods.VALUE)?.let {
            ActivityState(finishing = it[0], isMain = it[1], state = out.getString(SideMethods.STATE) ?: "")
        }
    }

    override fun keepsScreenOn(): Boolean = ask(SideMethods.KEEPS_SCREEN_ON).getBoolean(SideMethods.VALUE)

    override fun locale(): Locale? = ask(SideMethods.LOCALE).getString(SideMethods.VALUE)?.let { Locale.forLanguageTag(it) }

    override fun landscape(): Boolean = ask(SideMethods.LANDSCAPE).getBoolean(SideMethods.VALUE)

    override fun touchExploration(): Boolean = ask(SideMethods.TOUCH_EXPLORATION).getBoolean(SideMethods.VALUE)

    override fun packageName(): String = ask(SideMethods.PACKAGE_NAME).getString(SideMethods.VALUE)!!

    override fun placeholders(): Map<String, String> {
        val answer = ask(SideMethods.PLACEHOLDERS)
        val keys = answer.getStringArrayList(SideMethods.LABELS)!!
        val values = answer.getStringArrayList(SideMethods.VALUE)!!
        return keys.zip(values).toMap()
    }

    override fun reducedMotion(): Boolean = ask(SideMethods.REDUCED_MOTION).getBoolean(SideMethods.VALUE)

    override fun inTouchMode(): Boolean? {
        if (!attached()) return null
        val out = ask(SideMethods.TOUCH_MODE)
        return if (out.containsKey(SideMethods.VALUE)) out.getBoolean(SideMethods.VALUE) else null
    }

    override fun windowInsets(): Device.InsetsPx {
        if (!attached()) return Device.InsetsPx(0, 0, 0, 0)
        val v = ask(SideMethods.WINDOW_INSETS).getIntArray(SideMethods.VALUE)!!
        return Device.InsetsPx(v[0], v[1], v[2], v[3])
    }

    @Suppress("DEPRECATION") // getParcelable(key, class) needs API 33; Configuration is the platform's own class.
    override fun windowState(): WindowState {
        val out = ask(SideMethods.WINDOW_STATE)
        return WindowState(
            app = checkNotNull(out.getParcelable<Configuration>(SideMethods.VALUE)) { "a window's state without the app's configuration" },
            activity = out.getParcelable<Configuration>(SideMethods.ACTIVITY_CONFIGURATION),
            visible = out.getBoolean(SideMethods.VISIBLE),
            taskId = if (out.containsKey(SideMethods.TASK)) out.getInt(SideMethods.TASK) else null,
            multiWindow = out.getBoolean(SideMethods.MULTI_WINDOW),
            bounds = out.getIntArray(SideMethods.BOUNDS)?.let { Rect(it[0], it[1], it[2], it[3]) }
        )
    }

    override fun drainMain() {
        ask(SideMethods.DRAIN_MAIN)
    }

    @Suppress("DEPRECATION") // getParcelable(key, class) needs API 33; Notification is the platform's own class.
    override fun progressNotification(): Notification? = ask(SideMethods.PROGRESS_NOTIFICATION).getParcelable(SideMethods.VALUE)

    @Suppress("DEPRECATION") // as above
    override fun notificationChannel(id: String): NotificationChannel? =
        agent.call(SideMethods.NOTIFICATION_CHANNEL, Bundle().apply { putString(SideMethods.VALUE, id) }).getParcelable(SideMethods.VALUE)

    override fun declaredForegroundTypes(): String? = ask(SideMethods.DECLARED_FOREGROUND_TYPES).getString(SideMethods.VALUE)

    override fun listenZone(id: String?) {
        agent.call(SideMethods.LISTEN_ZONE, Bundle().apply { putString(SideMethods.VALUE, id) })
    }

    override fun zoneHeard(ms: Long): Boolean =
        agent.call(SideMethods.ZONE_HEARD, Bundle().apply { putLong(SideMethods.MS, ms) }).getBoolean(SideMethods.VALUE)

    override fun applyHorizons(horizons: Horizons) {
        agent.call(SideMethods.APPLY_HORIZONS, Bundle().apply { HorizonsWire.write(this, horizons) })
    }

    /**
     * With the seam across, the agent asks the world what it states before each of the app's
     * activities is created (R8), so there is nothing to reach; without it the hook is local.
     */
    override fun reachHorizons(horizons: Horizons, s: SimulatedClock) {
        if (!seamCrosses) local { (staysLocal ?: notYetAcross("the horizons' hook without the seam")).reachHorizons(horizons, s) }
    }

    override fun rebuildGraph(horizons: Horizons) {
        agent.call(SideMethods.REBUILD_GRAPH, Bundle().apply { HorizonsWire.write(this, horizons) })
    }

    override fun endProcess() {
        agent.call(SideMethods.END_PROCESS, Bundle())
    }

    /** With the seam across, the agent reports each creation to the world (step 3b.2); without it the watch is local. */
    override fun watchCreations(created: (launch: Boolean, graph: Long?) -> Unit): () -> Unit = if (seamCrosses) {
        creations.watch(
            created
        )
    } else {
        (staysLocal ?: notYetAcross("the creations without the seam")).watchCreations(created)
    }

    /** The bundled font files, as they crossed once in this run: the app's files do not change while it runs. */
    @Volatile private var fonts: List<Fonts.Bundled>? = null

    /** The files cross as names and bytes (step 3b); the app's side renders with them by name (`UiSource.renderText`). */
    override fun fonts(): List<Fonts.Bundled> = fonts ?: ask(SideMethods.FONTS).let { out ->
        val names = checkNotNull(out.getStringArrayList(SideMethods.VALUE)) { "the bundled fonts without their names" }
        names.mapIndexed { i, name ->
            Fonts.Bundled.across(name, checkNotNull(Rpc.getBytes(out, SideMethods.FONT + i)) { "the bundled font $name without its bytes" })
        }
    }.also { fonts = it }

    /**
     * With the seam across (change emulator-driver, 4.8): each work starts in the agent, which runs
     * and measures it with the app's own stopwatch in the app's process, and only its end crosses
     * back, as a report of the hook ([WorkRuns]); a measurement over Binder would measure the
     * transport. Without the seam the works stay local.
     */
    override fun works(): Timing.Starter {
        if (!seamCrosses) return (staysLocal ?: notYetAcross("the timing steps' works without the seam")).works()
        return Timing.Starter { work, view, done ->
            val id = workRuns.add(done)
            try {
                agent.call(SideMethods.WORK_START, Bundle().apply { WorkWire.writeStart(this, id, work, view) })
            } catch (e: Throwable) {
                workRuns.remove(id)
                throw e
            }
            Cancellable {
                if (workRuns.remove(id) &&
                    attached()
                ) {
                    agent.call(SideMethods.WORK_CANCEL, Bundle().apply { putLong(SideMethods.VALUE, id) })
                }
            }
        }
    }

    private fun <T> local(block: () -> T): T = try {
        block()
    } finally {
        agent.forget()
    }
}

/**
 * [AppStore] across processes (R9): the operation and its result as data. While the app's main
 * process runs, its agent applies it; while it does not, [offline] does (the driver's store in the
 * process `:store`, O6). Without [offline] every operation goes to the agent (the loopback).
 */
class RemoteAppStore(
    private val agent: Tracked,
    private val offline: Rpc.Endpoint? = null,
    private val attached: () -> Boolean = { true }
) : AppStore {
    override fun <R> run(op: StoreOp<R>): R {
        val args = Bundle()
        StoreWire.putOp(args, op)
        val answer = if (offline != null && !attached()) offline.call(StoreMethods.RUN, args) else agent.call(SideMethods.STORE, args)
        return Wire.read(Rpc.getBytes(answer, SideMethods.BYTES)!!) { StoreWire.readResult(it, op) }
    }
}
