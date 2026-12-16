package sunshine.app.platform

import android.content.Context
import android.os.Handler
import android.os.Looper
import sunshine.app.testhook.TestHook
import sunshine.core.TileDecoder

/**
 * The seam (design D5.1): every effect that a test must control goes through this one object.
 * `SunshineApplication.createPlatform()` builds it once per process and `AppGraph` holds it; in
 * use it is [RealPlatform], in a scenario run the harness's own (`HarnessApplication`). No other
 * code of the app reaches time, timers, threads, the network, storage, positions, background work
 * or the device's state: `android/scripts/check-boundaries.mjs` holds it to that (D5.6).
 */
interface Platform {
    /** The time S and every timer of the app (STEPS 5.1). */
    val clock: Clock

    /** The app's work off the main thread, counted for "idle" (STEPS 5.2). */
    val tasks: Tasks

    /** The frame ticker of the motions that never end (the location button's pulse, LOOK-4). */
    val ambient: Ambient

    val http: HttpEngine
    val connectivity: ConnectivitySource
    val storage: Storage
    val location: LocationSource
    val work: BackgroundWork
    val device: DeviceState

    /** Decodes elevation tiles (TERR-1). */
    val decoder: TileDecoder

    /** The processors that the app's computations may use. */
    val cores: Int

    /** What the app reports to a harness; null in use. */
    val hook: TestHook?
}

/** Something started that can be cancelled. Cancelling twice, or after the end, does nothing. */
fun interface Cancellable {
    fun cancel()
}

/** The platform in use: the device's own clock, threads, network, storage and services. */
class RealPlatform(context: Context) : Platform {
    private val app: Context = context.applicationContext ?: context
    private val main = Handler(Looper.getMainLooper())

    override val cores: Int = Runtime.getRuntime().availableProcessors()
    override val clock: Clock = RealClock(main)
    override val tasks: Tasks = RealTasks(cores, main)
    override val ambient: Ambient = RealAmbient()
    override val http: HttpEngine = OkHttpEngine(tasks)
    override val connectivity: ConnectivitySource = AndroidConnectivity(app, tasks)
    override val storage: Storage = AndroidStorage(app)
    override val location: LocationSource = AndroidLocation(app, tasks)
    override val work: BackgroundWork = WorkManagerWork(app)
    override val device: DeviceState = AndroidDeviceState(app)
    override val decoder: TileDecoder = PlatformDecoder()
    override val hook: TestHook? = null
}
