package sunshine.harness.remote

import android.os.Bundle
import java.util.Locale
import sunshine.app.state.Page
import sunshine.core.Camera
import sunshine.core.LatLon
import sunshine.harness.app.SimulatedClock
import sunshine.harness.side.ActivityState
import sunshine.harness.side.AppProbe
import sunshine.harness.side.AppReading
import sunshine.harness.side.AppSide
import sunshine.harness.side.AppStore
import sunshine.harness.side.AppTime
import sunshine.harness.side.StoreOp
import sunshine.harness.side.UiSource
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

    const val APPLY_HORIZONS = "probe.applyHorizons"
    const val REBUILD_GRAPH = "probe.rebuildGraph"
    const val END_PROCESS = "probe.endProcess"

    const val STORE = "store.run"

    const val CLOSE = "side.close"

    /** In every answer of the agent: the generation of its user interface after the call (R6). */
    const val GENERATION = "generation"

    const val VALUE = "value"
    const val MS = "ms"
    const val CHANGES = "changes"
    const val BYTES = "bytes"
    const val BUSY = "busy"
    const val LABELS = "labels"
    const val WAITING = "waiting"
    const val COMPOSE = "compose"
    const val LOOPER_IDLE = "looperIdle"
    const val PLATFORM = "platform"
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
 * [staysLocal] until stage 3b: the activities' creations, the fonts and the works; without the
 * seam also S's firing and the horizons' hook.
 */
class RemoteAppSide(
    endpoint: Rpc.Endpoint,
    private val staysLocal: AppSide,
    /**
     * With the seam across (step 3a.4, R8): gives the agent the world's endpoint, as the start
     * state of an attach will (O7); null while the platform reaches the world directly.
     */
    private val connectSeam: ((world: Rpc.Endpoint) -> Unit)? = null
) : AppSide {
    private val agent = Tracked(endpoint)

    override val ui: UiSource = RemoteUiSource(agent)
    override val time: AppTime = RemoteAppTime(agent, staysLocal.time, seamCrosses = connectSeam != null)
    override val probe: AppProbe = RemoteAppProbe(agent, staysLocal.probe, seamCrosses = connectSeam != null)
    override val store: AppStore = RemoteAppStore(agent)

    override fun prepare(world: World, uncaught: (thread: String, e: Throwable) -> Unit) {
        connectSeam?.let { connect ->
            agent.s = { world.clock.s.nowMs() }
            connect(Rpc.loopback(WorldServer(world, agent, uncaught)))
        }
        staysLocal.prepare(world, uncaught)
    }

    override fun close() {
        agent.call(SideMethods.CLOSE, Bundle())
    }
}

/** [AppTime] across processes (R5). */
class RemoteAppTime(private val agent: Tracked, private val staysLocal: AppTime, private val seamCrosses: Boolean) : AppTime {
    override fun passT(ms: Long) {
        if (ms <= 0) return
        agent.call(SideMethods.PASS_T, Bundle().apply { putLong(SideMethods.MS, ms) })
    }

    override fun frame() {
        agent.call(SideMethods.FRAME, Bundle())
    }

    override fun settle(): Boolean = agent.call(SideMethods.SETTLE, Bundle()).getBoolean(SideMethods.VALUE)

    override fun composeBusy(): Boolean = agent.call(SideMethods.COMPOSE_BUSY, Bundle()).getBoolean(SideMethods.VALUE)

    override fun read(): AppReading = with(agent.call(SideMethods.READ, Bundle())) {
        AppReading(
            busy = getInt(SideMethods.BUSY),
            labels = getStringArrayList(SideMethods.LABELS)!!,
            waiting = getStringArrayList(SideMethods.WAITING)!!,
            changes = getLong(SideMethods.CHANGES),
            compose = getBoolean(SideMethods.COMPOSE),
            looperIdle = getBoolean(SideMethods.LOOPER_IDLE),
            platform = getString(SideMethods.PLATFORM)
        )
    }

    override fun awaitChange(changes: Long, ms: Long) {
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
            staysLocal.firingS(block)
        } finally {
            agent.forget()
        }
    }
}

/** [AppProbe] across processes (R9): each member that answers data is one call. */
class RemoteAppProbe(private val agent: Tracked, private val staysLocal: AppProbe, private val seamCrosses: Boolean) : AppProbe {
    private fun ask(method: String): Bundle = agent.call(method, Bundle())

    override fun camera(): Camera {
        val v = ask(SideMethods.CAMERA).getDoubleArray(SideMethods.VALUE)!!
        return Camera(LatLon(v[0], v[1]), v[2])
    }

    override fun overlayOpacityPercent(): Int = ask(SideMethods.OVERLAY_OPACITY).getInt(SideMethods.VALUE)

    override fun page(): Page? = ask(SideMethods.PAGE).getString(SideMethods.VALUE)?.let { Page.valueOf(it) }

    override fun graphId(): Long? = ask(SideMethods.GRAPH_ID).let {
        if (it.containsKey(SideMethods.VALUE)) it.getLong(SideMethods.VALUE) else null
    }

    override fun regionStatusLines(): List<String>? = ask(SideMethods.REGION_STATUS_LINES).getStringArrayList(SideMethods.VALUE)

    override fun activity(): ActivityState? =
        ask(SideMethods.ACTIVITY).getBooleanArray(SideMethods.VALUE)?.let { ActivityState(finishing = it[0], isMain = it[1]) }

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

    override fun applyHorizons(horizons: Horizons) {
        agent.call(SideMethods.APPLY_HORIZONS, Bundle().apply { HorizonsWire.write(this, horizons) })
    }

    /**
     * With the seam across, the agent asks the world what it states before each of the app's
     * activities is created (R8), so there is nothing to reach; without it the hook is local.
     */
    override fun reachHorizons(horizons: Horizons, s: SimulatedClock) {
        if (!seamCrosses) local { staysLocal.reachHorizons(horizons, s) }
    }

    override fun rebuildGraph(horizons: Horizons) {
        agent.call(SideMethods.REBUILD_GRAPH, Bundle().apply { HorizonsWire.write(this, horizons) })
    }

    override fun endProcess() {
        agent.call(SideMethods.END_PROCESS, Bundle())
    }

    // Not yet data (3b): a callback, loaders of fonts, the timing steps' works.

    override fun watchCreations(created: (launch: Boolean) -> Unit): () -> Unit = staysLocal.watchCreations(created)

    override fun fonts(): List<Fonts.Bundled> = staysLocal.fonts()

    override fun works(): Timing.Starter = staysLocal.works()

    private fun <T> local(block: () -> T): T = try {
        block()
    } finally {
        agent.forget()
    }
}

/** [AppStore] across processes (R9): the operation and its result as data. */
class RemoteAppStore(private val agent: Tracked) : AppStore {
    override fun <R> run(op: StoreOp<R>): R {
        val args = Bundle()
        Rpc.putBytes(args, SideMethods.BYTES, Wire.bytes { StoreWire.writeOp(it, op) })
        val answer = agent.call(SideMethods.STORE, args)
        return Wire.read(Rpc.getBytes(answer, SideMethods.BYTES)!!) { StoreWire.readResult(it, op) }
    }
}
