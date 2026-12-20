package sunshine.jvm.device

import android.app.Notification
import android.app.NotificationChannel
import android.os.Looper
import java.time.Duration
import java.util.TimeZone
import org.robolectric.Shadows.shadowOf
import org.robolectric.shadows.ShadowApplication
import sunshine.app.platform.ConnectivitySource
import sunshine.app.platform.RealTasks
import sunshine.harness.app.HarnessApplication
import sunshine.harness.device.Device
import sunshine.harness.device.EmulatorOnly
import sunshine.harness.run.AnswerWord
import sunshine.harness.run.Kept
import sunshine.harness.side.local.LocalDevice
import sunshine.harness.world.World

/**
 * The device of the JVM run (design D5.2, D6.2): Robolectric's platform, with a model of what the
 * JVM has no form of. Each part is a file of its own, which a package of wave 3 writes; the
 * notices and the installed app are the platform's own and need the emulator (STEPS.md 4.8).
 *
 * The test runs on the main thread (Robolectric's paused looper): the harness runs the main
 * looper's messages itself ([JvmMainThread]).
 */
class JvmDevice :
    Device,
    LocalDevice {
    override val kind = Device.Kind.JVM

    /** No motion of the platform runs on the JVM (`Device.platformMotion`). */
    override fun platformMotion(): String? = null

    override val main = JvmMainThread { process.settleFinish() }
    override val process = JvmAppProcess(this)
    override val screen = JvmScreen(this)
    override val window = JvmWindow(this)
    override val radio = JvmRadio(this)
    override val positions = JvmPositions(this)
    override val jobs = JvmJobs(this)
    override val notices: Device.Notices = EmulatorNotices
    override val installed: Device.Installed = EmulatorInstalled
    override val opened = JvmOpened(this)
    override val files = JvmFiles(this)

    override fun connectivity(app: HarnessApplication, tasks: RealTasks): ConnectivitySource = radio.connectivity(app, tasks)

    /** The scenario's world, from [start] to [finish]. */
    var world: World? = null
        private set

    private var zoneBefore: TimeZone? = null

    override fun start(world: World) {
        this.world = world
        // The device's zone (STEPS.md 4.1): the platform's default, which nothing of the app reads
        // directly (it reads S's zone), set so that the platform's own formats agree.
        zoneBefore = TimeZone.getDefault()
        TimeZone.setDefault(TimeZone.getTimeZone(world.clock.deviceZone))
        // The app's manifest opts in to the platform's back callbacks (`enableOnBackInvokedCallback`,
        // design D8 4), which Robolectric does not read from it; without it the platform ignores
        // the callbacks that the app registers (step 81).
        ShadowApplication.setEnableOnBackInvokedCallback(true)
    }

    override fun finish() {
        try {
            process.end()
        } finally {
            zoneBefore?.let { TimeZone.setDefault(it) }
            world = null
        }
    }

    /** The notices are the platform's own (steps 30, 181, 182, 244, 245): emulator only. */
    private object EmulatorNotices : Device.Notices {
        override fun progress(): Notification? = throw EmulatorOnly("the download's notification")

        override fun channel(id: String): NotificationChannel? = throw EmulatorOnly("the notification channel $id")

        override fun foregroundJob(): String? = throw EmulatorOnly("the foreground job")

        override val notifyDialog: Device.PermissionDialog = EmulatorDialog("the dialog that asks to allow notifications")
    }

    /** The installed app is the platform's (steps 183, 184, 263, 259): emulator only. */
    private object EmulatorInstalled : Device.Installed {
        override fun identity(): Map<String, String> = throw EmulatorOnly("the installed app's identity")

        override fun permissions(): List<String> = throw EmulatorOnly("the installed app's permissions")

        override fun minSdk(): Int = throw EmulatorOnly("the installed app's minSdkVersion")

        override fun backup(kept: Kept): Boolean = throw EmulatorOnly("the device's backup")
    }

    private class EmulatorDialog(private val what: String) : Device.PermissionDialog {
        override fun shown(): Boolean = throw EmulatorOnly(what)

        override fun text(): String? = throw EmulatorOnly(what)

        override fun choose(answer: AnswerWord): Unit = throw EmulatorOnly(what)

        override fun offersBothPrecisions(): Boolean = throw EmulatorOnly(what)
    }
}

/**
 * The main thread on the JVM: the test's own thread, with Robolectric's paused main looper, whose
 * messages run only when the harness runs them. Its uptime clock moves with T (design D5.3).
 * After each drain it runs [afterDrain]: what the platform would go on with, such as the end of an
 * activity that finished itself.
 */
class JvmMainThread(private val afterDrain: () -> Unit = {}) : LocalDevice.MainThread {
    private val looper get() = shadowOf(Looper.getMainLooper())

    override fun <T> run(block: () -> T): T {
        check(Looper.myLooper() == Looper.getMainLooper()) { "the JVM run drives the app from the main thread" }
        return block()
    }

    override fun drain() {
        looper.idle()
        afterDrain()
    }

    override fun idle(): Boolean = looper.isIdle

    override fun pass(ms: Long) {
        if (ms > 0) looper.idleFor(Duration.ofMillis(ms))
    }
}
