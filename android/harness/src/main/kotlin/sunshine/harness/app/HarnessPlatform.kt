package sunshine.harness.app

import android.annotation.SuppressLint
import android.content.Context
import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.work.Configuration
import androidx.work.WorkManager
import androidx.work.impl.WorkManagerImpl
import androidx.work.testing.SynchronousExecutor
import androidx.work.testing.WorkManagerTestInitHelper
import sunshine.app.platform.Ambient
import sunshine.app.platform.AndroidConnectivity
import sunshine.app.platform.AndroidDeviceState
import sunshine.app.platform.AndroidLocation
import sunshine.app.platform.AndroidStorage
import sunshine.app.platform.BackgroundWork
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Clock
import sunshine.app.platform.ConnectivitySource
import sunshine.app.platform.DeviceState
import sunshine.app.platform.HttpEngine
import sunshine.app.platform.HttpEvents
import sunshine.app.platform.HttpRequest
import sunshine.app.platform.LocationSource
import sunshine.app.platform.Platform
import sunshine.app.platform.PlatformDecoder
import sunshine.app.platform.RealTasks
import sunshine.app.platform.Storage
import sunshine.app.platform.WorkManagerWork
import sunshine.app.testhook.TestHook
import sunshine.core.TileDecoder

/**
 * The platform of a scenario run (design D5.2): S instead of the device's clock, the harness's
 * ambient, and the world's servers instead of the network; everything else is the app's real part
 * over the platform (Robolectric's on the JVM, the emulator's), with WorkManager in its test mode.
 * Each part can be replaced: package 02 passes the world's servers ([http]), the faulty storage and
 * the harness's hook; on the emulator, the simulated connectivity (D9 gap 2).
 */
class HarnessPlatform(
    context: Context,
    override val clock: Clock = SimulatedClock(SimulatedClock.DEFAULT_START_MS),
    override val cores: Int = Runtime.getRuntime().availableProcessors(),
    override val tasks: RealTasks = RealTasks(cores, Handler(Looper.getMainLooper())),
    override val ambient: HarnessAmbient = HarnessAmbient(),
    override val http: HttpEngine = NoServers(tasks),
    override val connectivity: ConnectivitySource = AndroidConnectivity(context.applicationContext, tasks),
    override val storage: Storage = AndroidStorage(context.applicationContext),
    override val location: LocationSource = AndroidLocation(context.applicationContext, tasks),
    workConfiguration: Configuration = synchronousWork(),
    /** The real WorkManager on the platform's job scheduler, not its test mode (the agent's, change emulator-driver L6). */
    realWork: Boolean = false,
    override val device: DeviceState = AndroidDeviceState(context.applicationContext),
    override val decoder: TileDecoder = PlatformDecoder(),
    override val hook: TestHook = object : TestHook {}
) : Platform {
    /** The real `WorkManagerWork`, over WorkManager in its test mode (or the real one), started first (design D5.2). */
    override val work: BackgroundWork

    init {
        if (realWork) {
            // Once per process: the platform's job service may have started WorkManager already.
            if (!WorkManager.isInitialized()) {
                WorkManager.initialize(context.applicationContext, workConfiguration)
                stampForceStopCheck(context.applicationContext)
            }
        } else {
            WorkManagerTestInitHelper.initializeTestWorkManager(context.applicationContext, workConfiguration)
        }
        work = WorkManagerWork(context.applicationContext)
    }

    /** Ends the pools' threads at the end of a scenario. */
    fun close() {
        tasks.shutdown()
    }

    companion object {
        /**
         * The real time of this start's check for a force stop (change emulator-driver 5g, N6).
         * WorkManager's `ForceStopRunnable` compares the app's `USER_REQUESTED` exit records (real
         * time) with the stamp of its last detection, which it writes with the configuration's
         * clock: S here, a time before every record, so each start would count every earlier force
         * stop again. This task runs on WorkManager's serial executor after `ForceStopRunnable`
         * (posted in WorkManagerImpl's constructor) and writes the real time, as a device's check
         * that found nothing would leave it. Before API 30 WorkManager uses an alarm instead.
         * Restricted members of WorkManager 2.12.0, pinned in the catalog.
         */
        @SuppressLint("RestrictedApi")
        private fun stampForceStopCheck(context: Context) {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return
            val impl = WorkManagerImpl.getInstance(context)
            impl.workTaskExecutor.serialTaskExecutor.execute {
                impl.preferenceUtils.setLastForceStopEventMillis(System.currentTimeMillis())
            }
        }

        /** WorkManager's test mode with work run at once on the caller's thread; package 02 passes the harness's executor. */
        fun synchronousWork(): Configuration = Configuration
            .Builder()
            .setExecutor(SynchronousExecutor())
            .setTaskExecutor(SynchronousExecutor())
            .build()
    }
}

/**
 * The ambient of a scenario run: frames come only when the harness calls [tick], so that the
 * location button's pulse never holds up "idle" (STEPS 5.2) and never moves by itself.
 */
class HarnessAmbient : Ambient {
    private val listeners = LinkedHashMap<Any, Pair<String, (Long) -> Unit>>()

    override fun frames(label: String, onFrame: (frameTimeNanos: Long) -> Unit): Cancellable {
        val key = Any()
        synchronized(listeners) { listeners[key] = label to onFrame }
        return Cancellable { synchronized(listeners) { listeners.remove(key) } }
    }

    /** The labels of the motions that wait for frames. */
    fun running(): List<String> = synchronized(listeners) { listeners.values.map { it.first } }

    /** Gives one frame at [frameTimeNanos] to every motion. Call on the main thread. */
    fun tick(frameTimeNanos: Long) {
        val now = synchronized(listeners) { listeners.values.map { it.second } }
        for (onFrame in now) onFrame(frameTimeNanos)
    }
}

/** A network without servers: every request fails at once. Package 02 passes the world's servers instead. */
class NoServers(private val tasks: RealTasks) : HttpEngine {
    override fun start(request: HttpRequest, events: HttpEvents): Cancellable {
        var cancelled = false
        tasks.post("no server for ${request.url}") { if (!cancelled) events.failed("no simulated server answers ${request.url}") }
        return Cancellable { cancelled = true }
    }
}
