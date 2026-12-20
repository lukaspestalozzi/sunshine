package sunshine.harness.side.local

import android.os.Handler
import android.os.Looper
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.work.Configuration
import androidx.work.RunnableScheduler
import sunshine.app.platform.Busy
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Clock
import sunshine.app.platform.HttpEngine
import sunshine.app.platform.Platform
import sunshine.app.platform.RealTasks
import sunshine.app.testhook.TestHook
import sunshine.harness.app.FaultyStorage
import sunshine.harness.app.HarnessApplication
import sunshine.harness.app.HarnessExecutor
import sunshine.harness.app.HarnessPlatform
import sunshine.harness.app.SimulatedHttp
import sunshine.harness.app.StorageView
import sunshine.harness.app.WorldStorageView
import sunshine.harness.remote.AgentSeam
import sunshine.harness.side.AppProbe
import sunshine.harness.side.AppSide
import sunshine.harness.side.AppStore
import sunshine.harness.side.AppTime
import sunshine.harness.side.UiSource
import sunshine.harness.world.World

/**
 * The [AppSide] of an app that runs in the harness's own process, on a [LocalDevice] under
 * Compose's test rule (S2-D6).
 *
 * The app's platform is built at the process's start from the world: S, the world's servers, the
 * app's real pools counted by [busy], WorkManager in its test mode on the harness's executor, the
 * device's connectivity, the faulty storage and the harness's hook.
 */
class LocalAppSide(
    private val device: LocalDevice,
    /** T as the toolkit's clock has it: Compose's test rule's, or the agent's (step 3b.2). */
    clock: UiClock,
    /** Compose's test rule for its roots and touches; null in the agent, which reads the views. */
    compose: ComposeTestRule?,
    /** The roots from the views and the touches by [ViewTouch] (`sunshine.touch=view`, step 3a.5). */
    views: Boolean = false
) : AppSide {
    /** In the app's own process under Compose's test rule (the JVM, the in-process emulator run). */
    constructor(device: LocalDevice, compose: ComposeTestRule, views: Boolean = false) : this(device, RuleClock(compose), compose, views)

    /** The app's work in progress: the platform's pools and WorkManager's executor count here. */
    private val busy = Busy()

    /** The platform, once the process has built it. */
    private var platform: HarnessPlatform? = null
    private var executor: HarnessExecutor? = null

    /** The application whose activities the horizons' hook of the seam follows, once per side. */
    private var followed: HarnessApplication? = null

    /**
     * The seam across the loopback (step 3a.4, R8): when set, the platform's clock, HTTP, hook and
     * storage reach the world through it instead of directly.
     */
    var seam: AgentSeam? = null

    /**
     * The real WorkManager on the platform's job scheduler instead of its test mode (stage 4, L6):
     * the agent's, whose work the driver starts and stops through the platform's scheduler.
     */
    var realWork = false

    /** The generations of the nodes that [ui] reads (S2-D2). */
    private val generations = Generations()

    override val time: AppTime = LocalAppTime(device, clock, busy, generations)
    override val ui: UiSource = LocalUiSource(device, compose, clock, time, generations, views)
    override val probe: AppProbe = LocalAppProbe(device) { platform }
    override val store: AppStore = LocalAppStore(device)

    override fun prepare(world: World, uncaught: (thread: String, e: Throwable) -> Unit) {
        // Each request is tagged with the app's process that sends it (step 175).
        world.log.process = LocalGraph.processes()
        device.process.app.platformFactory = { build(it, world, uncaught) }
    }

    /**
     * In the agent (step 3b.2): the platform is built over the [seam] alone, which must be set;
     * the world is the driver's. An exception that escapes the app's code goes to the world.
     */
    fun prepareAgent() {
        checkNotNull(seam) { "the agent's side builds its platform over the seam" }
        device.process.app.platformFactory = { build(it, null) { thread, e -> seam!!.appThrew(thread, e) } }
    }

    override fun close() {
        platform?.close()
        executor?.shutdown()
    }

    private fun build(app: HarnessApplication, world: World?, uncaught: (String, Throwable) -> Unit): Platform {
        val main = Handler(Looper.getMainLooper())
        val tasks = RealTasks(Runtime.getRuntime().availableProcessors(), main, busy)
        val remote = seam
        // With the seam, the app's exception goes to the world as the agent's handler sends it (R10).
        val work = HarnessExecutor(busy, { thread, e -> if (remote != null) remote.appThrew(thread.name, e) else uncaught(thread.name, e) })
        remote?.attach()
        if (remote != null && followed !== app) {
            followed = app
            LocalHorizons.follow(app, { remote.horizons() }) { app.platform === platform }
            // The creations go to the world, whose watchers are the driver's (step 3b.2).
            probe.watchCreations { launch, graph -> remote.created(launch, graph) }
        }
        // Over the seam the platform reaches the world through calls; otherwise directly.
        val reach =
            if (remote != null) {
                Reach(remote.clock, remote.http, remote.storage, remote.hook)
            } else {
                val w = checkNotNull(world) { "without the seam the platform is built from the world" }
                Reach(w.clock.s, SimulatedHttp(w), WorldStorageView(w), w.hook)
            }
        // The real WorkManager counts its delays (a backoff, an initial delay) on S, as every wait
        // of the app does (QA-6), and its in-process scheduler's delayed starts are timers of S
        // (5g, N5); its test mode has no clock of its own to count them.
        val configuration =
            Configuration.Builder().setExecutor(work).setTaskExecutor(work)
                .apply {
                    if (realWork) {
                        setClock(androidx.work.Clock { reach.clock.nowMs() })
                        setRunnableScheduler(ClockRunnableScheduler(reach.clock))
                        setMinimumLoggingLevel(android.util.Log.DEBUG) // spike only
                    }
                }
                .build()
        val built =
            HarnessPlatform(
                app,
                clock = reach.clock,
                tasks = tasks,
                http = reach.http,
                connectivity = device.connectivity(app, tasks),
                storage = FaultyStorage(app, reach.storage),
                workConfiguration = configuration,
                realWork = realWork,
                hook = reach.hook
            )
        platform = built
        executor = work
        return built
    }

    /** WorkManager's delayed starts as timers of [clock] (5g, N5): an advance of S fires them, and idle counts them. */
    private class ClockRunnableScheduler(private val clock: Clock) : RunnableScheduler {
        private val timers = HashMap<Runnable, Cancellable>()

        override fun scheduleWithDelay(delayInMillis: Long, runnable: Runnable) {
            val timer =
                clock.schedule(delayInMillis, "WorkManager: a delayed start") {
                    synchronized(timers) { timers.remove(runnable) }
                    runnable.run()
                }
            synchronized(timers) { timers.put(runnable, timer) }?.cancel()
        }

        override fun cancel(runnable: Runnable) {
            synchronized(timers) { timers.remove(runnable) }?.cancel()
        }
    }

    /** How the platform reaches the world. */
    private class Reach(val clock: Clock, val http: HttpEngine, val storage: StorageView, val hook: TestHook)
}
