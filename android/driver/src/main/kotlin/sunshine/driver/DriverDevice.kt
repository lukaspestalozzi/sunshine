package sunshine.driver

import android.app.Notification
import android.app.NotificationChannel
import android.graphics.Bitmap
import android.hardware.display.DisplayManager
import android.os.IBinder
import android.util.DisplayMetrics
import android.view.Display
import android.view.KeyEvent
import androidx.test.platform.app.InstrumentationRegistry
import java.lang.reflect.Proxy
import java.util.TimeZone
import sunshine.emulator.device.EmuCompass
import sunshine.emulator.device.EmuNotices
import sunshine.emulator.device.EmuPositions
import sunshine.emulator.device.EmuShell
import sunshine.emulator.device.EmuWindow
import sunshine.emulator.device.NoticesApp
import sunshine.harness.device.Device
import sunshine.harness.run.StepFailed
import sunshine.harness.side.AppProbe
import sunshine.harness.world.World

/**
 * The device as the driver drives it (change emulator-driver, step 3b.2): the platform from
 * outside the app's process, through the shell of `UiAutomation`, while the app runs in its own
 * process and its agent answers for it. The launch starts the app as the launcher does; the
 * agent attaches to [WorldProvider] before the app's graph exists.
 *
 * Step 3b.2 holds what scenarios without input need: the launch, the process's state, the
 * screen's size and shots, and the network before the launch (the start state); step 3b.3 adds
 * the keys that only the platform delivers ([injectKey]), the touch mode ([fingerDown]) and the
 * insets of the app's window; the window's size, rotation and settings are the in-process run's
 * [EmuWindow], which reads the app through the agent ([DriverWindowApp]); location and its
 * dialogs are the in-process run's [EmuPositions] over [DriverLocationApp]. The other parts fail
 * with the step that brings them; none of them is answered silently.
 */
class DriverDevice : Device {
    override val kind = Device.Kind.EMULATOR

    /** Shell commands as the shell user. */
    val shell = EmuShell()

    override val process = DriverProcess(this)
    override val screen = DriverScreen { process.running }
    override val radio = DriverRadio(this)
    override val window = EmuWindow(DriverWindowApp(this), shell, InstrumentationRegistry.getInstrumentation())

    /** The app as location's steps reach it: the permissions, the test providers, the app's requests. */
    val location = DriverLocationApp(this)
    override val positions = EmuPositions(location)

    /** The compass of step 203: injected from the driver (`DriverCompassApp`). */
    val compass = EmuCompass(DriverCompassApp(this), shell)
    override val jobs: Device.Jobs = notYet("the job scheduler")
    override val notices = EmuNotices(DriverNoticesApp(this), shell) { positions.notificationDialog }
    override val installed: Device.Installed = notYet("the installed app")
    override val opened = DriverOpened()
    override val files: Device.Files = notYet("the app's files")

    /** The app's private files while no process of the app runs (O6). */
    val store = DriverStore(InstrumentationRegistry.getInstrumentation().context)

    private var zoneBefore: TimeZone? = null

    /** The scenario's world, from [start] to [finish]. */
    var world: World? = null
        private set

    override fun start(world: World) {
        this.world = world
        window.start()
        zoneBefore = TimeZone.getDefault()
        TimeZone.setDefault(TimeZone.getTimeZone(world.clock.deviceZone))
        radio.start()
        // STEPS.md 4.1: the app is not running.
        shell.run("am", "force-stop", WorldProvider.APP)
        location.start()
        positions.start()
        opened.start()
        compass.start()
    }

    /**
     * Before a touch of the app (`Device.fingerDown`), as the in-process run's `EmuDevice` does:
     * the platform's touch mode, which a touch through the platform's input would set, since the
     * agent's touches reach the app's views directly. The app's window learns it on its main
     * thread; the step waits for that briefly, without failing after it.
     */
    override fun fingerDown() {
        val probe = screen.probe ?: return
        val now = probe.inTouchMode()
        if (now == true) return
        InstrumentationRegistry.getInstrumentation().setInTouchMode(true)
        if (now == null) return
        val until = System.nanoTime() + TOUCH_MODE_MS * 1_000_000
        while (System.nanoTime() - until < 0 && probe.inTouchMode() == false) Thread.sleep(POLL_MS)
    }

    /**
     * A key event that only the platform's input delivers (R7): a back, or a key without a text
     * field's focus. The agent has no instrumentation; the driver injects the event as the shell
     * and returns once the platform has delivered it to the window with the input focus.
     */
    fun injectKey(event: KeyEvent) {
        val taken = InstrumentationRegistry.getInstrumentation().uiAutomation.injectInputEvent(event, true)
        if (!taken) throw StepFailed("the platform did not take the key ${KeyEvent.keyCodeToString(event.keyCode)}")
    }

    override fun finish() {
        // The rotation first, while the app may still be in front (as EmuDevice.finish, round 11).
        window.leaving()
        process.expectEnd()
        store.end()
        shell.run("am", "force-stop", WorldProvider.APP)
        process.ended()
        positions.finish()
        compass.finish()
        window.finish()
        zoneBefore?.let { TimeZone.setDefault(it) }
        world = null
    }

    companion object {
        private const val POLL_MS = 20L

        /** How long a touch waits for the app's window to be in touch mode, as in the in-process run. */
        private const val TOUCH_MODE_MS = 1_000L

        /** A part of [Device] that comes to the driver with a later step: each member fails with what it waits for. */
        inline fun <reified T> notYet(what: String): T =
            Proxy.newProxyInstance(T::class.java.classLoader, arrayOf(T::class.java)) { _, method, _ ->
                throw UnsupportedOperationException(
                    "$what (`${method.name}`) comes to the driver with a later step of change emulator-driver"
                )
            } as T
    }
}

/**
 * The app's notifications as the driver reads them (`EmuNotices`): the platform gives each caller
 * only its own, so the agent reads them in the app's process (`AppNotices`) and answers through
 * its probe. Without a process of the app the platform shows none of the app's own.
 */
class DriverNoticesApp(private val device: DriverDevice) : NoticesApp {
    override val packageName: String get() = WorldProvider.APP

    private val probe: AppProbe? get() = device.screen.probe.takeIf { device.process.running }

    override fun progress(): Notification? = probe?.progressNotification()

    override fun channel(id: String): NotificationChannel? = probe?.notificationChannel(id)

    override fun declaredForegroundTypes(): String? = probe?.declaredForegroundTypes()
}

/** The app's process as the driver sees it: started by the launcher's intent, attached through the provider. */
class DriverProcess(private val device: DriverDevice) : Device.AppProcess {
    /** The agent of the app's process that runs now; null before the launch and after the end. */
    @Volatile var agent: IBinder? = null
        private set

    /**
     * Where an end of the process that no step asked for goes (R2, R10): the death notice of its
     * agent outside an expected end. Set by the run.
     */
    @Volatile var unexpectedEnd: ((what: String) -> Unit)? = null

    @Volatile private var endExpected = false

    override val running: Boolean get() = agent?.isBinderAlive == true

    override val inFront: Boolean
        get() = running && device.shell.run("dumpsys", "activity", "activities").out.lineSequence()
            .any { it.contains("ResumedActivity") && it.contains("${WorldProvider.APP}/") }

    override fun launch() {
        if (running) throw UnsupportedOperationException("a return to the running app comes to the driver with stage 4")
        // A cold start, with no process of the app beside it (O6).
        device.store.end()
        val out = device.shell.run(
            "am", "start", "-W", "-a", "android.intent.action.MAIN", "-c", "android.intent.category.LAUNCHER",
            "-f", "0x10200000", "-n", "${WorldProvider.APP}/$ACTIVITY",
            timeoutMs = LAUNCH_MS
        )
        WorldProvider.awaitAgent(LAUNCH_MS)
            ?: throw StepFailed("the app's process did not attach to the driver within ${LAUNCH_MS / 1000} s of real time: $out")
        // A rotation made before the launch, or one the platform let go (EmuWindow.returned).
        device.window.returned()
        // Google Play services' own warning that location is off, as in the in-process run's launch.
        device.positions.closeLocationWarning()
    }

    /**
     * A process of the app attached with its [agent], on the provider's thread: before the
     * launch's command returns, since the app's start already calls the world, whose answers may
     * call the agent.
     */
    fun attached(agent: IBinder) {
        endExpected = false
        this.agent = agent
        agent.linkToDeath({
            if (!endExpected && this.agent === agent) unexpectedEnd?.invoke("its process ended without an exception of its code")
        }, 0)
    }

    /** The harness ends the process now (the scenario's end; stage 4's steps): its death is no failure. */
    fun expectEnd() {
        endExpected = true
    }

    /** The scenario ended: the process is gone with its agent. */
    fun ended() {
        agent = null
    }

    override fun log(): List<String> {
        val pid = device.shell.run("pidof", WorldProvider.APP).out.trim()
        if (pid.isEmpty()) return emptyList()
        return device.shell.run("logcat", "-d", "-v", "threadtime", "--pid", pid).out.lines()
    }

    override fun close() = later("closing the app")

    override fun toBackground() = later("the app's move to the background")

    override fun toForeground() = later("the app's return to the foreground")

    override fun endProcess(keepState: Boolean) = later("the end of the app's process")

    override fun forceStop() = later("a force stop")

    override fun restartDevice() = later("a restart of the device")

    override fun update() = later("an update of the app")

    override fun screenOff() = later("the screen's switching off")

    override fun screenOn() = later("the screen's switching on")

    private fun later(what: String): Nothing =
        throw UnsupportedOperationException("$what comes to the driver with stage 4 of change emulator-driver")

    companion object {
        const val ACTIVITY = "sunshine.app.ui.MainActivity"

        /** How long a launch may take, the process's start and the attach included. */
        const val LAUNCH_MS = 30_000L
    }
}

/**
 * The screen as the platform reports it: the default display and its shots.
 *
 * A shot is of a still screen, as the in-process run's `EmuScreen` takes it (STEPS.md 5.2): the
 * app's main thread is drained first, so that its frame is drawn before the platform composes the
 * screen, and shots are taken until two in a row are equal, for at most [STILL_MS]; then the last
 * one is read. A single shot caught the frame before the app's last change (step 139: the symbol
 * exposed, the pixels still the old one's).
 */
class DriverScreen(private val appRunning: () -> Boolean) : Device.Screen {
    private val instrumentation get() = InstrumentationRegistry.getInstrumentation()

    private val display: Display
        get() = instrumentation.context.getSystemService(DisplayManager::class.java).getDisplay(Display.DEFAULT_DISPLAY)

    @Suppress("DEPRECATION")
    private fun metrics(): DisplayMetrics = DisplayMetrics().also { display.getRealMetrics(it) }

    override fun shot(): Bitmap {
        val until = System.nanoTime() + STILL_MS * 1_000_000
        var last = take()
        while (System.nanoTime() - until < 0) {
            Thread.sleep(GAP_MS)
            val next = take()
            if (next.sameAs(last)) {
                next.recycle()
                return last
            }
            last.recycle()
            last = next
        }
        return last
    }

    /** One shot of the whole display, readable pixel by pixel. */
    private fun take(): Bitmap {
        // The app's frame is drawn before the platform composes the screen.
        if (appRunning()) probe?.drainMain()
        val shot = instrumentation.uiAutomation.takeScreenshot() ?: throw StepFailed("the platform gave no screenshot")
        // A hardware bitmap (Android 12 and newer) cannot be read pixel by pixel: copy it.
        val readable = shot.copy(Bitmap.Config.ARGB_8888, false) ?: throw StepFailed("the screenshot could not be copied for reading")
        if (readable !== shot) shot.recycle()
        return readable
    }

    override val widthPx: Int get() = metrics().widthPixels
    override val heightPx: Int get() = metrics().heightPixels
    override val density: Float get() = metrics().density

    /** The app's side, which reads the insets of the activity's window in the app's process; set by the run. */
    @Volatile var probe: AppProbe? = null

    override val insets: Device.InsetsPx
        get() = checkNotNull(probe) { "the driver's screen reads the app's insets only within a run" }.windowInsets()

    private companion object {
        /** How long a shot waits for the screen to stand still (as `EmuScreen`). */
        const val STILL_MS = 4_000L

        /** The pause between two shots of a still screen's wait. */
        const val GAP_MS = 50L
    }
}

/**
 * The network as the scenario states it, as the in-process run's `EmuRadio` sets it: the app's
 * `SimulatedConnectivity`, since the emulator's radio cannot be made offline or "connected without
 * internet" within the scenario's time. Before the launch it is the start state that the app's
 * platform is built from; while the app runs it goes to the agent with S ([send], R8).
 */
class DriverRadio(private val device: DriverDevice) : Device.Radio {
    /** Sends a change to the app's platform while the app runs; set by the run. */
    @Volatile var send: ((online: Boolean, metered: Boolean) -> Unit)? = null

    @Volatile var online = true
        private set

    @Volatile var metered = false
        private set

    fun start() {
        online = true
        metered = false
    }

    private fun set(online: Boolean, metered: Boolean) {
        this.online = online
        this.metered = metered
        if (device.process.running) checkNotNull(send) { "the driver's radio reaches the app only within a run" }(online, metered)
    }

    override fun online() = set(online = true, metered = false)

    override fun offline() = set(online = false, metered = false)

    override fun noInternet() = set(online = false, metered = false)

    /** On: online through mobile data (step 6); off: online through Wi-Fi again. */
    override fun metered(on: Boolean) = set(online = true, metered = on)
}
