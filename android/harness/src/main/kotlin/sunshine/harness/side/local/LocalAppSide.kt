package sunshine.harness.side.local

import android.os.Handler
import android.os.Looper
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.work.Configuration
import sunshine.app.platform.Busy
import sunshine.app.platform.Platform
import sunshine.app.platform.RealTasks
import sunshine.harness.app.FaultyStorage
import sunshine.harness.app.HarnessApplication
import sunshine.harness.app.HarnessExecutor
import sunshine.harness.app.HarnessPlatform
import sunshine.harness.app.SimulatedHttp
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
    compose: ComposeTestRule,
    /** The roots from the views and the touches by [ViewTouch] (`sunshine.touch=view`, step 3a.5). */
    views: Boolean = false
) : AppSide {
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

    /** The generations of the nodes that [ui] reads (S2-D2). */
    private val generations = Generations()

    override val time: AppTime = LocalAppTime(device, compose, busy, generations)
    override val ui: UiSource = LocalUiSource(device, compose, time, generations, views)
    override val probe: AppProbe = LocalAppProbe(device) { platform }
    override val store: AppStore = LocalAppStore(device)

    override fun prepare(world: World, uncaught: (thread: String, e: Throwable) -> Unit) {
        // Each request is tagged with the app's process that sends it (step 175).
        world.log.process = LocalGraph.processes()
        device.process.app.platformFactory = { build(it, world, uncaught) }
    }

    override fun close() {
        platform?.close()
        executor?.shutdown()
    }

    private fun build(app: HarnessApplication, world: World, uncaught: (String, Throwable) -> Unit): Platform {
        val main = Handler(Looper.getMainLooper())
        val tasks = RealTasks(Runtime.getRuntime().availableProcessors(), main, busy)
        val remote = seam
        // With the seam, the app's exception goes to the world as the agent's handler sends it (R10).
        val work = HarnessExecutor(busy, { thread, e -> if (remote != null) remote.appThrew(thread.name, e) else uncaught(thread.name, e) })
        val configuration = Configuration.Builder().setExecutor(work).setTaskExecutor(work).build()
        remote?.attach()
        if (remote != null && followed !== app) {
            followed = app
            LocalHorizons.follow(app, { remote.horizons() }) { app.platform === platform }
        }
        val built =
            HarnessPlatform(
                app,
                clock = remote?.clock ?: world.clock.s,
                tasks = tasks,
                http = remote?.http ?: SimulatedHttp(world),
                connectivity = device.connectivity(app, tasks),
                storage = FaultyStorage(app, remote?.storage ?: WorldStorageView(world)),
                workConfiguration = configuration,
                hook = remote?.hook ?: world.hook
            )
        platform = built
        executor = work
        return built
    }
}
