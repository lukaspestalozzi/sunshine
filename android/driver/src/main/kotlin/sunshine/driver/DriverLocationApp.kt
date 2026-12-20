package sunshine.driver

import android.Manifest
import android.app.Instrumentation
import android.content.Context
import android.content.pm.PackageManager
import android.location.Criteria
import android.location.Location
import android.location.LocationManager
import androidx.test.platform.app.InstrumentationRegistry
import java.util.concurrent.CompletableFuture
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.ExecutionException
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException
import sunshine.emulator.device.EmuPositions
import sunshine.emulator.device.EmuShell
import sunshine.emulator.device.LocationApp
import sunshine.harness.run.AppEnded
import sunshine.harness.run.StepFailed
import sunshine.harness.world.World

/**
 * The app as location's steps reach it from the driver (change emulator-driver, step 3b): the
 * platform's permissions and location service read for the app's package; the driver is the test
 * package, so it adds the test providers itself, never the app (the platform makes the package
 * that adds a provider its owner, and grants such a package's request of approximate access
 * without a dialog: steps 29, 256); the app's requests of permissions come from the agent
 * ([Asks]); the driver does not listen for positions itself: the platform throttles a background
 * process's listener to no delivery at all (its `dumpsys location` shows the driver's request
 * active for 0 ms and 0 locations, while the app's has them), so a position's step waits for the
 * app to take it ([listens]).
 */
class DriverLocationApp(private val device: DriverDevice) : LocationApp {
    override val instrumentation: Instrumentation get() = InstrumentationRegistry.getInstrumentation()

    override val context: Context get() = instrumentation.context

    override val packageName: String get() = WorldProvider.APP

    override val shell: EmuShell get() = device.shell

    override val world: World? get() = device.world

    override val inFront: Boolean get() = device.process.inFront

    override val listens: Boolean get() = false

    override fun granted(permission: String): Boolean =
        context.packageManager.checkPermission(permission, WorldProvider.APP) == PackageManager.PERMISSION_GRANTED

    override fun drain() {
        if (device.process.running) device.screen.probe?.drainMain()
    }

    /** Nothing of the driver's needs its main thread. */
    override fun <T> onMain(block: () -> T): T = block()

    /** Runs [block] on a thread of its own and waits for it at most [WATCH_MS], as the in-process run's `EmuDevice.watch`. */
    override fun <T> watch(what: String, block: () -> T): T {
        val result = CompletableFuture<T>()
        Thread({
            try {
                result.complete(block())
            } catch (e: Throwable) {
                result.completeExceptionally(e)
            }
        }, "DriverLocationApp: $what").apply { isDaemon = true }.start()
        try {
            return result.get(WATCH_MS, TimeUnit.MILLISECONDS)
        } catch (e: TimeoutException) {
            throw StepFailed("$what did not end within ${WATCH_MS / 1000} s of real time")
        } catch (e: ExecutionException) {
            val cause = e.cause ?: e
            if (cause is AppEnded || cause is StepFailed) throw cause
            throw StepFailed("$what failed: $cause")
        }
    }

    private val manager: LocationManager get() = context.getSystemService(LocationManager::class.java)

    /** As the in-process run's `PositionFeeder`, in the driver's own process. */
    override val feed: LocationApp.Feed =
        object : LocationApp.Feed {
            @Suppress("DEPRECATION")
            override fun add(name: String) {
                try {
                    manager.removeTestProvider(name)
                } catch (e: IllegalArgumentException) {
                    // None was left by an earlier scenario.
                }
                manager.addTestProvider(
                    name,
                    false,
                    name == LocationManager.GPS_PROVIDER,
                    false,
                    false,
                    true,
                    true,
                    true,
                    Criteria.POWER_LOW,
                    Criteria.ACCURACY_FINE
                )
                manager.setTestProviderEnabled(name, true)
            }

            override fun remove(name: String) = manager.removeTestProvider(name)

            override fun set(name: String, lat: Double, lon: Double, accuracyM: Float, timeMs: Long, elapsedNs: Long) {
                val location = Location(name)
                location.latitude = lat
                location.longitude = lon
                location.accuracy = accuracyM
                location.time = timeMs
                location.elapsedRealtimeNanos = elapsedNs
                manager.setTestProviderLocation(name, location)
            }
        }

    override val asks = Asks()

    override fun heading(degrees: Double): Unit =
        throw UnsupportedOperationException("the compass (`heading`) comes to the driver with a later step of change emulator-driver")

    /** The scenario begins: no request of the app is known. */
    fun start() {
        for (p in listOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)) {
            instrumentation.uiAutomation.grantRuntimePermission(context.packageName, p)
        }
        asks.start()
    }

    /**
     * The app's requests of permissions, as the agent reports them before the platform sees each
     * ([sunshine.harness.remote.WorldServer.permissionsAsked]), and the dialogs' answers. A
     * request is open for a dialog [OPEN_NS] after it, as in the in-process run's `EmuOpened`.
     */
    inner class Asks : LocationApp.Asks {
        private val asked = CopyOnWriteArrayList<List<String>>()

        @Volatile private var locationAsk: LocationApp.LocationAsk? = null

        @Volatile private var lastRequestNs = 0L

        fun start() {
            asked.clear()
            locationAsk = null
            lastRequestNs = System.nanoTime() - OPEN_NS
        }

        /** The agent reports a request of [names], on a thread of the world's server, while the app waits. */
        fun asked(names: List<String>) {
            asked.add(names)
            lastRequestNs = System.nanoTime()
            if (names.any { it in LOCATION }) locationAsk = LocationApp.LocationAsk(names, positions().locationGrants())
        }

        override fun askedPermissions(): List<List<String>> = asked.toList()

        override fun lastLocationAsk(): LocationApp.LocationAsk? = locationAsk

        override fun requestOpen(): Boolean = System.nanoTime() - lastRequestNs < OPEN_NS

        override fun answered() = Unit
    }

    private fun positions(): EmuPositions = device.positions

    private companion object {
        const val WATCH_MS = 60_000L
        const val OPEN_NS = 10_000_000_000L
        val LOCATION = setOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)
    }
}
