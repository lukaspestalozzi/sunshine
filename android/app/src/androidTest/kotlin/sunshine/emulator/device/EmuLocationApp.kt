package sunshine.emulator.device

import android.app.Instrumentation
import android.content.Context
import android.content.pm.PackageManager
import sunshine.harness.run.StepFailed
import sunshine.harness.world.World

/**
 * The app as [EmuPositions] and [EmuDialog] reach it in the in-process run: the harness's own
 * process, its main thread, the test APK's [PositionFeeder] for the test providers, [EmuOpened]
 * for the app's requests and [EmuCompass] for the heading.
 */
class EmuLocationApp(private val device: EmuDevice) : LocationApp {
    override val context: Context get() = device.process.app

    override val packageName: String get() = device.process.app.packageName

    override val instrumentation: Instrumentation get() = device.instrumentation

    override val shell: EmuShell get() = device.shell

    override val world: World? get() = device.world

    /** The harness runs in the app's process, in front: its listener hears what the app hears. */
    override val listens: Boolean get() = true

    override val inFront: Boolean get() = device.process.inFront

    override fun granted(permission: String): Boolean =
        device.process.app.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED

    override fun drain() = device.main.drain()

    override fun <T> onMain(block: () -> T): T = device.main.run(block)

    override fun <T> watch(what: String, block: () -> T): T = device.watch(what, block = block)

    private val feeder = FeederClient { device.process.app }

    override val feed: LocationApp.Feed =
        object : LocationApp.Feed {
            override fun add(name: String) = feeder.add(name)

            override fun remove(name: String) = feeder.remove(name)

            override fun set(name: String, lat: Double, lon: Double, accuracyM: Float, timeMs: Long, elapsedNs: Long) =
                feeder.set(name, lat, lon, accuracyM, timeMs, elapsedNs)
        }

    override val asks: LocationApp.Asks get() = device.opened

    override fun heading(degrees: Double) = device.compass.heading(degrees)

    override fun changeInSettings(withdrawn: List<String>, what: String, change: () -> Unit) {
        if (withdrawn.isNotEmpty()) {
            throw StepFailed(
                "$what withdraws ${withdrawn.joinToString(", ")}, which the app holds: the platform ends the app's process when it " +
                    "revokes a runtime permission, and with it the emulator's run, so the emulator cannot do it while the scenario runs"
            )
        }
        change()
    }
}
