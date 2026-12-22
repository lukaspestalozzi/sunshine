package sunshine.driver

import android.app.Notification
import android.app.NotificationChannel
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.ServiceConnection
import android.graphics.Bitmap
import android.hardware.display.DisplayManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Build
import android.os.Bundle
import android.os.IBinder
import android.os.PowerManager
import android.os.SystemClock
import android.util.DisplayMetrics
import android.util.Log
import android.view.Display
import android.view.KeyEvent
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import java.util.TimeZone
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CountDownLatch
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread
import sunshine.app.platform.Cancellable
import sunshine.emulator.OnDevice
import sunshine.emulator.device.EmuCompass
import sunshine.emulator.device.EmuInstalled
import sunshine.emulator.device.EmuNotices
import sunshine.emulator.device.EmuPositions
import sunshine.emulator.device.EmuShell
import sunshine.emulator.device.EmuWindow
import sunshine.emulator.device.NoticesApp
import sunshine.harness.device.Device
import sunshine.harness.device.KillLog
import sunshine.harness.device.SystemUi
import sunshine.harness.remote.Rpc
import sunshine.harness.remote.SeamMethods
import sunshine.harness.run.DeviceRestarts
import sunshine.harness.run.StepFailed
import sunshine.harness.side.AppProbe
import sunshine.harness.side.AppStore
import sunshine.harness.world.World

/**
 * The device as the driver drives it (change emulator-driver, step 3b.2): the platform from
 * outside the app's process, through the shell of `UiAutomation`, while the app runs in its own
 * process and its agent answers for it. The launch starts the app as the launcher does; the
 * agent attaches to [WorldProvider] before the app's graph exists.
 *
 * Step 3b.2 holds what scenarios without input need: the launch, the process's state, the
 * screen's size and shots, and the network before the launch (the start state); step 3b.3 adds
 * the keys that only the platform delivers ([injectKey], [pressKey]), the touch mode ([fingerDown]) and the
 * insets of the app's window; the window's size, rotation and settings are [EmuWindow], which
 * reads the app through the agent ([DriverWindowApp]); location and its dialogs are
 * [EmuPositions] over [DriverLocationApp]; the installed app is [EmuInstalled] over [DriverInstalledApp], and the app's files and the storage's
 * conditions are [DriverFiles].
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
    override val jobs = DriverJobs(this)
    override val notices = EmuNotices(DriverNoticesApp(this), shell) { positions.notificationDialog }
    override val installed = EmuInstalled(DriverInstalledApp { appStore }, shell)
    override val opened = DriverOpened()
    override val files = DriverFiles(this) { appStore }

    /** The app's files as the scenario's side reaches them: the app's process while it runs, else [store] (`DriverScenario` sets it). */
    lateinit var appStore: AppStore

    /**
     * The app's private files while no process of the app runs (O6). L9: `:store` runs under the
     * app's uid, so a grant "only this time" would not end while it runs; it starts only once the
     * platform has taken such a grant back.
     */
    val store =
        DriverStore(
            InstrumentationRegistry.getInstrumentation().context,
            beforeStart = { positions.awaitOnceTakenBack() },
            stopped = { shell.run("dumpsys", "package", WorldProvider.APP).out.contains("stopped=true") },
            stopAgain = { shell.run("am", "force-stop", WorldProvider.APP) }
        )

    private var zoneBefore: TimeZone? = null

    /** The scenario's world, from [start] to [finish]. */
    var world: World? = null
        private set

    override fun start(world: World) {
        this.world = world
        // A fresh install's components (L6): WorkManager's receivers that an earlier scenario's work
        // enabled would let this setup's broadcasts start the app; `pm clear` keeps their state.
        store.resetComponents().takeIf { it.isNotEmpty() }?.let { Log.i(TAG, "components set back to the manifest's state: $it") }
        mirror(online = true)
        process.awake()
        window.start()
        zoneBefore = TimeZone.getDefault()
        TimeZone.setDefault(TimeZone.getTimeZone(world.clock.deviceZone))
        radio.start()
        // STEPS.md 4.1: the app is not running. After the world's settings: the platform may start the
        // app's process for their broadcasts (the time zone's, to WorkManager's RescheduleReceiver while
        // work is owed); that process is the setup's and goes, with any arrival of it.
        shell.run("am", "force-stop", WorldProvider.APP)
        process.ended()
        location.start()
        positions.start()
        opened.start()
        compass.start()
    }

    /** The device part's own of a checkpoint (stage 5, L12): the radio's state, which the mirror follows. */
    override fun carry(): Map<String, Any?> = linkedMapOf("online" to radio.online, "metered" to radio.metered, "workOwed" to jobs.owesWork)

    /**
     * A phase after a restart of the device (stage 5, L12): as [start], without its resets and
     * without its force stop, since the app's process that the platform started for the boot (its
     * work's rescheduling, `broadcast`) is, with work owed, the expected arrival; the mirror and the radio as the
     * checkpoint says, the zone as the world's clock says. That start is taken first; the network and
     * the device's boot are awaited after it: the platform ends a process that has not completed its
     * startup after 15 s, and gives the broadcast up after the second one. Until [mirror] the device
     * is in airplane mode, as the host restarted it, so none of the app's owed work runs before.
     */
    override fun resume(world: World, carried: Map<String, Any?>) {
        this.world = world
        val online = carried["online"] as Boolean
        window.start()
        zoneBefore = TimeZone.getDefault()
        TimeZone.setDefault(TimeZone.getTimeZone(world.clock.deviceZone))
        radio.restore(online, carried["metered"] as Boolean)
        val workOwed = carried["workOwed"] == true
        // Only owed work has the platform start the app's process for the boot: WorkManager's RescheduleReceiver is
        // enabled while work is unfinished. Without it no start comes, and any start of the boot is unexpected.
        if (workOwed) process.expectStart(DriverProcess.BOOT_START)
        location.start()
        positions.start()
        opened.start()
        compass.start()
        // With work owed the platform starts the app's process for the boot (WorkManager's
        // RescheduleReceiver), in its own time: spike run 50742873541 saw BOOT_COMPLETED reach the
        // app 34 s after the boot, after the driver had resumed. The next step waits for it.
        if (workOwed) process.awaitBootStart(BOOT_START_MS)
        mirror(online)
        process.awaitSystemUi()
        process.awake()
    }

    /**
     * The phase ended with a restart of the device (L12): the app's process is left to the restart,
     * which the host makes next (`emulator-run.mjs`), and so are the network, the components and
     * the app's files; the positions' and the compass's providers go, as at [finish].
     */
    override fun endPhase() {
        if (process.restartPending) process.awaitEnd("the loss of power")
        positions.finish()
        compass.finish()
        files.finish()
        window.finish()
        zoneBefore?.let { TimeZone.setDefault(it) }
        world = null
    }

    /** The device's own network as [mirror] last set it; null before the first setting. */
    @Volatile private var mirrored: Boolean? = null

    /**
     * The device's own network follows the world's (change emulator-driver 5g, N1): on while the
     * world is online (the default of STEPS.md 4.1, so from the scenario's start to its end), airplane
     * mode while it is offline or without internet (step 7 on the device is "no default network").
     * The platform's job scheduler and WorkManager read it for the work's network constraint; the
     * app's own view of the network stays the seam's (`SimulatedConnectivity`), and its requests go
     * to the world's servers. The network validates by a setting and reaches nothing (the host's
     * setup, `emulator-run.mjs`, N2). The call returns once the platform has the state: a validated
     * default network with internet, or none, at most [NETWORK_MS]; else the step fails by name.
     * API 29 has no `cmd connectivity airplane-mode`: its radios are switched one by one.
     */
    fun mirror(online: Boolean) {
        if (mirrored == online) return
        if (mirrored != null || !hasState(online)) {
            shell.run("settings", "put", "global", "airplane_mode_on", if (online) "0" else "1")
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                shell.run("cmd", "connectivity", "airplane-mode", if (online) "disable" else "enable")
            } else {
                shell.run("svc", "wifi", if (online) "enable" else "disable")
                shell.run("svc", "data", if (online) "enable" else "disable")
            }
        }
        val until = System.nanoTime() + NETWORK_MS * 1_000_000
        while (!hasState(online)) {
            if (System.nanoTime() - until > 0) {
                mirrored = null
                throw StepFailed(
                    if (online) {
                        "the device's network was not validated within $NETWORK_MS ms of airplane mode's end"
                    } else {
                        "the device still had a default network $NETWORK_MS ms after airplane mode began"
                    }
                )
            }
            Thread.sleep(POLL_MS)
        }
        mirrored = online
    }

    private fun hasState(online: Boolean): Boolean = if (online) hasValidatedInternet() else connectivity.activeNetwork == null

    private val connectivity: ConnectivityManager by lazy { OnDevice.appContext.getSystemService(ConnectivityManager::class.java) }

    private fun hasValidatedInternet(): Boolean {
        val network = connectivity.activeNetwork ?: return false
        val caps = connectivity.getNetworkCapabilities(network) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
            caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
    }

    /**
     * Before a touch of the app (`Device.fingerDown`): the platform's touch mode, which a touch through the platform's input would set, since the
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

    /**
     * A key of the platform's own (Home, sleep, wake), pressed as the shell does (`input keyevent`);
     * the step then waits for its effect. Not [injectKey]: the platform's policy takes Home before
     * any window, and the injection answers false (API 31 and 37); on API 37 the sleep key injected
     * so did not turn the screen off.
     */
    fun pressKey(code: Int) {
        val name = KeyEvent.keyCodeToString(code)
        val out = shell.run("input", "keyevent", name)
        if (out.err.isNotBlank()) throw StepFailed("the platform did not take the key $name: ${out.toString().trim()}")
    }

    override fun finish() {
        // The rotation first, while the app may still be in front (round 11).
        window.leaving()
        process.expectEnd()
        store.end()
        shell.run("am", "force-stop", WorldProvider.APP)
        process.ended()
        positions.finish()
        compass.finish()
        jobs.finish()
        mirror(online = true)
        files.finish()
        window.finish()
        zoneBefore?.let { TimeZone.setDefault(it) }
        world = null
    }

    companion object {
        private const val TAG = "DriverDevice"
        private const val POLL_MS = 20L

        /** How long the platform may take after the resume to start the app's process for its owed work (L12), in real ms. */
        private const val BOOT_START_MS = 120_000L

        /** How long the device's own network may take to reach the world's state ([mirror]), in real ms: the first switch after a boot takes up to 21 s. */
        private const val NETWORK_MS = 60_000L

        /** How long a touch waits for the app's window to be in touch mode. */
        private const val TOUCH_MODE_MS = 1_000L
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

/**
 * The app's process as the driver sees it (change emulator-driver, stage 4, L2 to L4): started by
 * the launcher's intent or by the platform, attached through the provider, and taken by the step
 * thread before any code of the app runs; ended by the platform within a step's window.
 */
class DriverProcess(private val device: DriverDevice) : Device.AppProcess {
    /** The agent of the app's process that runs now; null before the first arrival. */
    @Volatile var agent: IBinder? = null
        private set

    /** The attach number of the process that runs now (its identity, L3); 0 before the first. */
    @Volatile var number: Int = 0
        private set

    /** The platform's id of the process that runs now (`am_proc_start`, exit-info's `pid=`); 0 before the first. */
    @Volatile private var pid: Int = 0

    /**
     * The thread that runs the scenario's steps (set by the run). An end that the app's own write
     * asks for (steps 61 and 219, on a Binder thread of the world) opens its window without waiting.
     */
    @Volatile var stepThread: Thread? = null

    /**
     * Where an end of the process that no step asked for goes (R2, R10): the death notice of its
     * agent outside an expected end. Set by the run.
     */
    @Volatile var unexpectedEnd: ((what: String) -> Unit)? = null

    /** Where a start of the app's process that no step expected goes (L2); set by the run. */
    @Volatile var unexpectedStart: ((what: String) -> Unit)? = null

    /** What goes with a process that ended, before the step thread does anything else (L3); set by the run. */
    @Volatile var ended: (() -> Unit)? = null

    /** The agents that attached and have not yet arrived, by attach number. */
    private val attaching = ConcurrentHashMap<Int, IBinder>()

    /** The processes that arrived and wait for the step thread (L2). */
    private val arrivals = LinkedBlockingQueue<Arrival>()

    /** The starts that a step expects, by the platform's hosting type (L2): `activity`, `service`, `broadcast`. */
    private val expects = ConcurrentHashMap.newKeySet<String>()

    @Volatile private var endExpected = false

    @Volatile private var endReason: EndReason? = null

    /** The platform's newest record of an end of the app before the end that [expectEnd] opened (API 30 and later). */
    @Volatile private var recordBefore: String? = null

    @Volatile private var endSeen = CountDownLatch(1)

    private class Arrival(val number: Int, val pid: Int, val agent: IBinder) {
        val taken = CountDownLatch(1)
    }

    override val running: Boolean get() = agent?.isBinderAlive == true

    /** The activity's lifecycle state as the agent reads it, or null without a process or an activity. */
    private fun state(): String? = if (running) device.screen.probe?.activity()?.state else null

    override val inFront: Boolean get() = state() == "RESUMED"

    /**
     * Steps 51 and 52, and 56 through [toForeground]: the launcher's intent. Without a process a
     * process is expected and taken; with one in the background its task comes to the front; in
     * front the platform delivers nothing and the step changes nothing (L4).
     */
    override fun launch() {
        if (running) {
            if (!inFront) bringToFront("the app's return to the front")
            return
        }
        // A cold start, with no process of the app beside it (O6).
        device.store.end()
        start("the launch of the app's activity")
    }

    /**
     * The timing steps' cold start (4.8): the app's process without an activity. The driver binds
     * the agent's [HOST] service, which starts the process; it is taken when it arrives. The binding
     * keeps the process out of the cached state until the scenario ends or the process does. A
     * process without an activity is cached (adj 905), and the platform freezes a cached process
     * about 10 s after it became cached; the seam's calls of a measurement keep it from freezing,
     * and the platform then ends it ("excessive binder traffic during cached", exit reason 9,
     * subreason 7, seen on API 37 in spike run 50733542918).
     */
    override fun startWithoutActivity() {
        if (running) return
        beforeStart()
        expects.add(SERVICE_START)
        val before = number
        val connection =
            object : ServiceConnection {
                override fun onServiceConnected(name: ComponentName?, service: IBinder?) = Unit

                override fun onServiceDisconnected(name: ComponentName?) = Unit
            }
        val intent = Intent().setComponent(ComponentName(WorldProvider.APP, HOST))
        if (!driverContext.bindService(intent, connection, Context.BIND_AUTO_CREATE)) {
            expects.remove(SERVICE_START)
            driverContext.unbindService(connection)
            throw StepFailed("the platform refused the driver's binding to $HOST, which starts the app's process without an activity")
        }
        host = connection
        val until = System.nanoTime() + LAUNCH_MS * 1_000_000
        while (number == before) {
            takeArrivals(POLL_MS)
            if (System.nanoTime() - until > 0) {
                expects.remove(SERVICE_START)
                releaseHost()
                throw StepFailed(
                    "the app's process did not arrive at the driver within ${LAUNCH_MS / 1000} s of real time after the binding to $HOST"
                )
            }
        }
    }

    /** The driver's binding to the agent's [HOST] while a process started without an activity runs. */
    @Volatile private var host: ServiceConnection? = null

    private val driverContext: Context get() = InstrumentationRegistry.getInstrumentation().context

    /** Lets the process go: the binding ends (the scenario's end, or the process's). */
    private fun releaseHost() {
        val connection = host ?: return
        host = null
        runCatching { driverContext.unbindService(connection) }
    }

    /** Starts the app's process with the launcher's intent and takes it when it arrives; waits until the activity is resumed. */
    private fun start(what: String) {
        beforeStart()
        expects.add(ACTIVITY_START)
        var out: EmuShell.Output? = null
        // `am start -W` returns only once the activity is displayed, which waits for the arrival that this thread takes.
        val shell = thread(name = "driver-launch") { out = launcherIntent() }
        val until = System.nanoTime() + LAUNCH_MS * 1_000_000
        val before = number
        while (number == before) {
            takeArrivals(POLL_MS)
            if (System.nanoTime() - until > 0) {
                shell.join(1_000)
                throw StepFailed(
                    "the app's process did not arrive at the driver within ${LAUNCH_MS / 1000} s of real time: ${out?.out ?: "the launch's command did not return"}"
                )
            }
        }
        expects.remove(ACTIVITY_START)
        shell.join(LAUNCH_MS)
        // Google Play services' own warning that location is off.
        // It comes over the app's new activity and pauses it, so it is closed before the wait for
        // RESUMED (4.8's comparison: the activity stayed STARTED behind it for the step's 10 s).
        device.positions.closeLocationWarning()
        awaitState(what, "RESUMED")
        // A rotation made before the start, or one the platform let go (EmuWindow.returned).
        device.window.returned()
    }

    /** A process that lives in the background: its task comes to the front by the launcher's intent, with no arrival. */
    private fun bringToFront(what: String) {
        launcherIntent()
        awaitState(what, "RESUMED")
        cancelOnce()
        // A rotation made in the background reaches the app with its return, as in the in-process
        // run's start (4.8's comparison: step 45's self-test in the background kept portrait).
        device.window.returned()
    }

    private fun launcherIntent(): EmuShell.Output = device.shell.run(
        "am", "start", "-W", "-a", "android.intent.action.MAIN", "-c", "android.intent.category.LAUNCHER",
        "-f", "0x10200000", "-n", "${WorldProvider.APP}/$ACTIVITY",
        timeoutMs = LAUNCH_MS
    )

    /** Waits, on real time, until the app's activity has the lifecycle [state]; fails the step with [what] after [MOVE_MS]. */
    private fun awaitState(what: String, state: String) {
        val until = System.nanoTime() + MOVE_MS * 1_000_000
        while (state() != state) {
            // The app ended meanwhile: the run reports its end (4.7), not this wait.
            if (!running) return
            if (System.nanoTime() - until >
                0
            ) {
                throw StepFailed("$what did not end within ${MOVE_MS / 1000} s of real time: the activity is ${state() ?: "not there"}")
            }
            takeArrivals()
            Thread.sleep(POLL_MS)
        }
    }

    /**
     * A process of the app attached with its [agent], on the provider's thread: it builds its core
     * next, then arrives ([arrive]). The app's own calls of the world are served meanwhile.
     */
    fun attached(agent: IBinder, number: Int) {
        attaching[number] = agent
    }

    /**
     * A process arrived (`world.arrived`, on a Binder thread): held until the step thread takes it
     * ([takeArrivals]), at most [HOLD_MS]; after that the harness failed, and the app's process
     * goes on without the driver, which the next step finds. A process that ended meanwhile (the
     * force stop at the scenario's start) is no failure.
     */
    fun arrive(number: Int, pid: Int) {
        val agent = attaching.remove(number) ?: throw IllegalStateException("the app's process $number arrived without its attach")
        val arrival = Arrival(number, pid, agent)
        arrivals.put(arrival)
        if (!arrival.taken.await(HOLD_MS, TimeUnit.MILLISECONDS) && agent.isBinderAlive) {
            unexpectedStart?.invoke(
                "the harness failed: the driver did not take the app's process $number within ${HOLD_MS / 1000} s of real time"
            )
        }
    }

    override fun takeArrivals(): Boolean = takeArrivals(0)

    /**
     * Stage 5 (L12): after a restart with work owed, the platform's start of the app's process for
     * the boot, awaited at most [waitMs] and taken as an expected arrival.
     */
    fun awaitBootStart(waitMs: Long) {
        if (!takeArrivals(waitMs)) {
            throw StepFailed(
                "the platform did not start the app's process for its owed work within ${waitMs / 1000} s " +
                    "of the resume after the restart of the device"
            )
        }
    }

    /**
     * After a restart of the device: waits until SystemUI has run [SystemUi.SETTLE_S] without a
     * restart, so that no keyguard comes back over the app that the next step launches. The app's
     * starts meanwhile are taken as in any wait.
     */
    fun awaitSystemUi() {
        val from = SystemClock.elapsedRealtime()
        while (true) {
            val pid = device.shell.run("pidof", SystemUi.PROCESS).out.trim()
            val age = if (pid.isEmpty()) {
                null
            } else {
                SystemUi.ageS(
                    device.shell.run("cat", "/proc/$pid/stat").out,
                    SystemClock.elapsedRealtime()
                )
            }
            val waited = SystemClock.elapsedRealtime() - from
            if (age != null && age >= SystemUi.SETTLE_S) {
                Log.i(TAG, "SystemUI ran ${age.toInt()} s, waited $waited ms")
                return
            }
            if (waited > SYSTEM_UI_MS) {
                throw StepFailed(
                    "SystemUI did not run ${SystemUi.SETTLE_S} s without a restart within ${SYSTEM_UI_MS / 1000} s " +
                        "of the resume after the restart of the device (its age: ${age ?: "unread"} s)"
                )
            }
            takeArrivals(SYSTEM_UI_POLL_MS)
        }
    }

    override fun scheduleRound(): String? {
        if (onceDue) onceSessionEnds()
        return device.jobs.round()
    }

    /**
     * L7, the second end of a grant "only this time": while the app's process lives below the
     * foreground, the platform takes the grant back, and ends the process, 60 s of real time after
     * the app left the front. A timer of S at that time ([onceLeft]) stands for it; when an advance
     * of S reaches it, the platform's end is awaited on real time, as an expected end.
     */
    @Volatile private var onceTimer: Cancellable? = null

    /** The timer of [onceTimer] fired; the next round of idle awaits the platform's end. */
    @Volatile private var onceDue = false

    /** When the app left the front with a grant once held: S's time and real time (`SystemClock.elapsedRealtime`). */
    @Volatile private var onceLeftS = 0L

    @Volatile private var onceLeftReal = 0L

    /** Steps 55 and 57: the app left the front; with a grant once held, the platform's session timer starts (L7). */
    private fun onceLeft() {
        cancelOnce()
        if (!running || !device.positions.onceHeld()) return
        val clock = (device.world ?: return).clock.s
        onceLeftS = clock.nowMs()
        onceLeftReal = SystemClock.elapsedRealtime()
        onceTimer = clock.schedule(ONCE_SESSION_MS, "the platform takes back the access granted only this time") { onceDue = true }
    }

    /** The app is in front again, or its process ended: the session timer of L7 is off. */
    private fun cancelOnce() {
        onceTimer?.cancel()
        onceTimer = null
        onceDue = false
    }

    /** S reached the end of the grant once's session: the platform takes the grant back and ends the process (L7). */
    private fun onceSessionEnds() {
        onceDue = false
        onceTimer = null
        if (!running) return
        Log.i("DriverProcess", "S reached the end of the session of the access granted only this time: the platform's end is awaited")
        expectEnd(EndReason.ONE_TIME)
        awaitEnd("the end of the session of the access granted only this time", ONCE_END_MS)
        device.positions.awaitOnceTakenBack()
    }

    /**
     * Before an action that starts the app's main process (a launch, a return, the soft run of a
     * job): `:store` ends, so that no second process of the app runs beside it (L9), and a grant
     * "only this time" is gone, which the platform takes back 5 s after the app's last process
     * (L7): a start before that would find it held. `:store` ends first, since it is such a process.
     */
    fun beforeStart() {
        device.store.end()
        device.positions.awaitOnceTakenBack()
    }

    /** A start of the app's process for [type] (`am_proc_start`'s hosting type) that the platform will make for a step or the scheduler (L2). */
    fun expectStart(type: String) {
        expects.add(type)
    }

    private fun takeArrivals(waitMs: Long): Boolean {
        val arrival = (if (waitMs > 0) arrivals.poll(waitMs, TimeUnit.MILLISECONDS) else arrivals.poll()) ?: return false
        if (!arrival.agent.isBinderAlive) {
            // Ended while held, before any code of the app ran: the setup's force stop (DriverDevice.start).
            arrival.taken.countDown()
            return false
        }
        val (type, name) = hosting(arrival.pid)
        if (running) {
            unexpectedStart?.invoke("the harness failed: the app's process ${arrival.number} arrived while process $number runs")
        } else if (!expects.remove(type)) {
            unexpectedStart?.invoke("the platform started the app's process for $type $name, which no step expected")
        }
        endExpected = false
        endReason = null
        endSeen = CountDownLatch(1)
        val agent = arrival.agent
        this.agent = agent
        number = arrival.number
        pid = arrival.pid
        agent.linkToDeath({ died(agent) }, 0)
        arrival.taken.countDown()
        return true
    }

    /** The death notice of [agent]'s process, on a Binder thread: what it had in the world goes (L3). */
    private fun died(agent: IBinder) {
        if (this.agent !== agent) return
        endedPid = pid
        // A binding to a process that ended would start it again (4.8).
        releaseHost()
        // N7: the platform may end an empty process (no activity, service or provider in use) at any
        // time; without work running that end is the platform's own, not the app's failure.
        if (!endExpected && !device.jobs.workRuns && KillLog.trimOfEmpty(killReason(pid))) {
            Log.i("DriverProcess", "the platform trimmed the app's empty process $number (N7)")
            endExpected = true
        }
        val onceRunning = onceTimer != null && !endExpected
        cancelOnce()
        device.jobs.processEnded()
        ended?.invoke()
        if (onceRunning) {
            // L7: 60 s of real time passed before S reached the session's end; the platform ended the process first.
            unexpectedEnd?.invoke(
                "the harness failed: the platform took back the access granted only this time after " +
                    "${(SystemClock.elapsedRealtime() - onceLeftReal) / 1000} s of real time in the background, while S had moved only " +
                    "${((device.world?.clock?.s?.nowMs() ?: onceLeftS) - onceLeftS) / 1000} s (L7)"
            )
        } else if (!endExpected) {
            unexpectedEnd?.invoke("its process ended without an exception of its code")
        }
        endSeen.countDown()
    }

    /**
     * Why the platform ended the process [pid] (`am_kill`'s reason in the event log), or null when
     * it logged no kill of it: the kill is logged before the signal, so it precedes the death notice.
     */
    private fun killReason(pid: Int): String? = KillLog.reason(device.shell.run("logcat", "-b", "events", "-d", "-s", "am_kill").out, pid)

    /**
     * Who started the process [pid], from the platform's event log (`am_proc_start`): the hosting
     * type (`activity`, `service`, `broadcast`, `content provider`) and the component.
     */
    private fun hosting(pid: Int): Pair<String, String> {
        val line = device.shell.run("logcat", "-b", "events", "-d", "-s", "am_proc_start").out.lineSequence()
            .lastOrNull { it.contains("[") && it.substringAfter("[").split(",").getOrNull(1)?.trim() == "$pid" }
            ?: return "unknown" to "(no am_proc_start for pid $pid)"
        val fields = line.substringAfter("[").substringBeforeLast("]").split(",", limit = 6)
        val raw = fields.getOrNull(4)?.trim() ?: ""
        val type = when {
            raw.contains("activity") -> ACTIVITY_START
            raw.contains("service") -> "service"
            raw.contains("broadcast") -> "broadcast"
            raw.contains("provider") -> "content provider"
            else -> raw
        }
        return type to (fields.getOrNull(5)?.trim() ?: "")
    }

    /**
     * The harness or a step makes the platform end the process now (L3): its death is no failure.
     * With [reason], [awaitEnd] checks the platform's record of the end (`dumpsys activity
     * exit-info`, API 30 and later) for it.
     */
    fun expectEnd(reason: EndReason? = null) {
        recordBefore = if (reason != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) newestRecord() else null
        endExpected = true
        endReason = reason
    }

    /** Whether the process that ran last ended, or is to end, as a step asked (L3): a call that finds it gone is no failure. */
    val endIsExpected: Boolean get() = endExpected

    /**
     * Waits for the death notice of the process whose end [expectEnd] opened, at most [END_MS], and
     * checks the platform's record of the end: the newest record that came after the window opened,
     * of this process where the record names its pid, must have the reason (P1, P2: each API level
     * writes it its own way; the record may come a little after the death notice).
     */
    fun awaitEnd(action: String, waitMs: Long = END_MS) {
        if (agent == null) return
        if (!endSeen.await(waitMs, TimeUnit.MILLISECONDS)) {
            throw StepFailed("the platform did not end the app's process within ${waitMs / 1000} s of $action")
        }
        val reason = endReason ?: return
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return
        // API 31 writes the record when the death is noted, with reason UNKNOWN, and completes it
        // when the signal's report comes: the check waits for the record that says the reason.
        fun fits(flat: String): Boolean {
            val named = Regex("\\bpid=(\\d+)").find(flat)?.groupValues?.get(1)?.toIntOrNull()
            return (named == null || named == endedPid) && reason.matches(flat)
        }
        var record = newestRecord()
        val until = System.nanoTime() + RECORD_MS * 1_000_000
        while ((record == null || record == recordBefore || !fits(record.replace(Regex("\\s+"), " "))) && System.nanoTime() - until < 0) {
            Thread.sleep(POLL_MS * 5)
            record = newestRecord()
        }
        if (record == null || record == recordBefore) {
            throw StepFailed(
                "the platform kept no record of the app's end after $action within ${RECORD_MS / 1000} s (expected ${reason.label})"
            )
        }
        val flat = record.replace(Regex("\\s+"), " ")
        val named = Regex("\\bpid=(\\d+)").find(flat)?.groupValues?.get(1)?.toIntOrNull()
        if (!fits(flat)) {
            throw StepFailed(
                "the platform ended the app's process after $action otherwise than the step says: its record is `$flat`, " +
                    "expected ${reason.label}${if (named != null && named != endedPid) " of process $endedPid" else ""}"
            )
        }
    }

    /** The platform's id of the process whose death notice came last. */
    @Volatile private var endedPid: Int = 0

    /**
     * The newest of the platform's records of the app's ends (`dumpsys activity exit-info`, newest
     * first), as its lines from one `timestamp=` to the next, or null without one.
     */
    private fun newestRecord(): String? {
        val lines = device.shell.run("dumpsys", "activity", "exit-info", WorldProvider.APP).out.lines()
        val first = lines.indexOfFirst { it.contains("timestamp=") }
        if (first < 0) return null
        val next = (first + 1 until lines.size).firstOrNull { lines[it].contains("timestamp=") } ?: lines.size
        return lines.subList(first, next).joinToString("\n") { it.trim() }.takeIf { it.contains("reason=") }
    }

    /**
     * Step 54 (L4): the user leaves the app for the recent apps (the Home key), then removes its
     * card: `am stack remove`, the `removeTask` that the launcher's swipe calls (P1), with the task's
     * id (API 30 and later) or, on API 29, the id of the stack that holds it. The process ends with
     * the task, unless it holds a foreground service (a download), which lives on.
     */
    override fun close() {
        toBackground()
        val target = liveStack() ?: throw StepFailed("the app has no task in the recent apps, so it cannot be removed from them")
        val foreground = running && holdsForegroundService()
        if (running && !foreground) expectEnd(EndReason.REMOVE_TASK)
        val out = device.shell.run("am", "stack", "remove", "$target")
        if (running && !foreground) awaitEnd("the removal of the app's task (`am stack remove $target`)")
        if (!taskGone()) {
            throw StepFailed("the app still has a live task after `am stack remove $target`: ${out.toString().trim()}")
        }
    }

    /**
     * Step 58, and step 61 through [endAtCut] (L4): the process ends itself by signal 9 on a Binder
     * thread (`seam.die`); no code of the app runs. The platform keeps what it keeps (P2): in front
     * the activity goes, in the background the task and its saved state stay. [keepState] is the
     * platform's to decide here, as on a device.
     */
    override fun endProcess(keepState: Boolean) {
        val agent = agent?.takeIf { it.isBinderAlive } ?: throw StepFailed("the app is not running, so its process cannot end")
        expectEnd(EndReason.SIGNALED)
        try {
            Rpc.oneway(agent, SeamMethods.DIE, Bundle())
        } catch (e: Rpc.Ended) {
            // It ended already: the death notice closes the window.
        }
        if (Thread.currentThread() === stepThread) awaitEnd("the end of the app's process by signal 9")
    }

    /**
     * Step 59 (L4): the platform ends the app's process in the background, as it ends a cached
     * process (`am kill`, P2). The task and its saved state stay.
     */
    override fun endInBackground() {
        if (!running) throw StepFailed("the app is not running, so the platform cannot end it")
        if (inFront) throw StepFailed("the app is in front; the platform ends it in the background")
        expectEnd(EndReason.KILL_BACKGROUND)
        // `am kill` ends only a process that nothing holds: the binding of a start without an activity goes first.
        releaseHost()
        device.shell.run("am", "kill", WorldProvider.APP)
        awaitEnd("the platform's end of the app in the background (`am kill`)")
        if (liveStack() == null) throw StepFailed("the platform removed the app's task when it ended the app in the background")
    }

    /**
     * Steps 61 and 219 (R8): the app's write reached the armed cut, on its writing thread, which
     * waits for the world's answer. The end comes now, before that thread or any other of the app
     * runs again: the window opens and the process ends itself on the world's Binder thread.
     */
    override fun endAtCut(end: () -> Unit) = end()

    /**
     * Step 254 (L4): the user force-stops the app in the system settings (the step put it in the
     * background first): `am force-stop`, which the settings' button calls. The process ends, the
     * task and the saved state go, the platform cancels the app's jobs and marks it stopped.
     */
    override fun forceStop() {
        val live = running
        if (live) expectEnd(EndReason.FORCE_STOP)
        device.shell.run("am", "force-stop", WorldProvider.APP)
        if (live) awaitEnd("the force stop (`am force-stop`)")
        if (!taskGone()) throw StepFailed("the app still has a live task after its force stop")
        val stopped = device.shell.run("dumpsys", "package", WorldProvider.APP).out.lineSequence().any { it.contains("stopped=true") }
        if (!stopped) throw StepFailed("the platform did not mark the app as stopped after its force stop")
    }

    /**
     * The id of the stack (API 29) or root task (API 30 and later, where an app's task is its own
     * root task) that holds a live task of the app, from `am stack list`, or null without one. The
     * recent apps are no guide: they keep an emptied task after an end in front and after a force
     * stop, and `pm clear` keeps them across scenarios.
     */
    private fun liveStack(): Int? {
        var stack: Int? = null
        for (line in device.shell.run("am", "stack", "list").out.lineSequence()) {
            STACK.find(line)?.let { stack = it.groupValues[1].toInt() }
            if (line.contains(APP_TASK)) return stack ?: throw StepFailed("`am stack list` shows the app's task in no stack:\n$line")
        }
        return null
    }

    /**
     * Whether the app's live task is gone, within [TASK_MS]: the platform takes the task out of
     * the hierarchy when its last activity is removed, a little after the process's death notice.
     */
    private fun taskGone(): Boolean {
        val until = System.nanoTime() + TASK_MS * 1_000_000
        while (liveStack() != null) {
            if (System.nanoTime() - until >= 0) return false
            Thread.sleep(POLL_MS * 5)
        }
        return true
    }

    /** Whether the app's process holds a foreground service (`dumpsys activity services`). */
    private fun holdsForegroundService(): Boolean =
        device.shell.run("dumpsys", "activity", "services", WorldProvider.APP).out.contains("isForeground=true")

    /**
     * What the platform's record of an end must say (L3, P1, P2): each API level writes the reason
     * its own way (one line with the subreason on 37, the reason alone with a description on 31),
     * so a record matches when it has one of [anyOf] and none of [noneOf], case ignored.
     */
    class EndReason(val label: String, private val anyOf: List<String>, private val noneOf: List<String> = emptyList()) {
        fun matches(record: String): Boolean =
            anyOf.any { record.contains(it, ignoreCase = true) } && noneOf.none { record.contains(it, ignoreCase = true) }

        companion object {
            val REMOVE_TASK = EndReason("USER REQUESTED, remove task", listOf("remove task"))
            val SIGNALED = EndReason("SIGNALED, signal 9", listOf("(SIGNALED)"))
            val KILL_BACKGROUND =
                EndReason(
                    "USER REQUESTED (kill background)",
                    listOf("(USER REQUESTED)"),
                    listOf("remove task", "force stop", "stop ${WorldProvider.APP}")
                )
            val FORCE_STOP = EndReason("USER REQUESTED, force stop", listOf("force stop", "stop ${WorldProvider.APP}"))
            val PERMISSION_CHANGE = EndReason("PERMISSION CHANGE", listOf("PERMISSION CHANGE", "permission change"))
            val ONE_TIME =
                EndReason("one-time permission revoked", listOf("one-time permission", "one time permission", "PERMISSION CHANGE"))
        }
    }

    /** The scenario ended: the process is gone with its agent; the attach numbers go on in the next run. */
    fun ended() {
        releaseHost()
        agent = null
        number = 0
        attaching.clear()
        arrivals.clear()
        expects.clear()
    }

    override fun log(): List<String> {
        val pid = device.shell.run("pidof", WorldProvider.APP).out.trim()
        if (pid.isEmpty()) return emptyList()
        return device.shell.run("logcat", "-d", "-v", "threadtime", "--pid", pid).out.lines()
    }

    /**
     * Step 26 after the launch (L4): a change that the user makes in the system settings. While
     * the app runs in front, it goes to the background first (the user is in the settings) and
     * comes back after the change; its return is no launch, and the app reads its access there as
     * on a device. A change that [ends] the process (a withdrawal of a permission the app holds)
     * is an end with the reason PERMISSION CHANGE; the task and the saved state stay.
     */
    fun changeInSettings(what: String, ends: Boolean, change: () -> Unit) {
        val front = inFront
        if (front) toBackground()
        val live = ends && running
        if (live) expectEnd(EndReason.PERMISSION_CHANGE)
        change()
        if (live) awaitEnd(what)
        if (front) toForeground()
    }

    /** Step 55: the Home key, as the user presses it; the activity stops and its state is saved. */
    override fun toBackground() {
        if (!inFront) return
        device.pressKey(KeyEvent.KEYCODE_HOME)
        awaitState("the app's move to the background", "CREATED")
        // The state is saved right after the stop (API 28 and later), in the same round of the main thread.
        device.screen.probe?.drainMain()
        onceLeft()
    }

    /** Step 56: the launcher's intent while the app is in the background. */
    override fun toForeground() {
        if (inFront) throw StepFailed("the app is not in the background: its activity is in front")
        if (!running) {
            if (!hasTask()) throw StepFailed("the app is not in the background: it has no task")
            start("the app's return to the front")
            return
        }
        bringToFront("the app's return to the front")
    }

    /** Whether the platform keeps a task of the app (`dumpsys activity recents`). */
    private fun hasTask(): Boolean = device.shell.run("dumpsys", "activity", "recents").out.lineSequence()
        .any { (it.contains("A=") && it.contains(WorldProvider.APP)) || it.contains("cmp=${WorldProvider.APP}/") }

    /**
     * Steps 60 and 219 (L12): the device restarts after the step. On the step thread (step 60) the
     * step's phase ends there ([DeviceRestarts]); from the world's thread (step 219's cut, through
     * [endAtCut]) the power is gone at once: the process ends by signal 9, as at step 61's cut, and
     * the step's end restarts the device.
     */
    override fun restartDevice() {
        if (Thread.currentThread() === stepThread) throw DeviceRestarts()
        pending = true
        endProcess(keepState = false)
    }

    @Volatile private var pending = false

    override val restartPending: Boolean get() = pending

    /**
     * Step 209 (L10): the app is updated while it is closed. The driver's shell installs the
     * update APK (the agent build with the version code 101, which the host pushed beside the test
     * data) over it, as a store's update does: the platform checks the signature and keeps the
     * data and the grants. `:store` ends first (L9), so no process of the app runs during the
     * install; the step has checked that the app's process does not run. After the scenario the
     * host installs version 100 again (emulator-run.mjs).
     */
    override fun update() {
        device.store.end()
        val apk = File(OnDevice.root, UPDATE_APK).path
        val r = device.shell.run("pm", "install", "-r", "-t", apk)
        if (!r.out.contains(
                "Success"
            )
        ) {
            throw StepFailed("the update could not be installed (`pm install -r $apk`): ${(r.out + r.err).trim()}")
        }
        val code = device.shell.run("pm", "list", "packages", "--show-versioncode", WorldProvider.APP).out
        val installed = Regex(
            "^package:${Regex.escape(WorldProvider.APP)} versionCode:(\\d+)",
            RegexOption.MULTILINE
        ).find(code)?.groupValues?.get(1)
        if (installed !=
            UPDATE_VERSION_CODE
        ) {
            throw StepFailed("after the update the platform names the app's version code $installed, expected $UPDATE_VERSION_CODE")
        }
    }

    /** Step 57: the sleep key; the activity that was in front stops. */
    override fun screenOff() {
        val front = inFront
        frontAtScreenOff = front
        device.pressKey(KeyEvent.KEYCODE_SLEEP)
        awaitPower(awake = false)
        if (front) awaitState("the screen's turning off", "CREATED")
        if (front) onceLeft()
    }

    /** Step 57's return: the wake key, no lock screen (STEPS.md 4.1); the activity that was in front resumes. */
    override fun screenOn() {
        val back = frontAtScreenOff
        frontAtScreenOff = false
        device.pressKey(KeyEvent.KEYCODE_WAKEUP)
        awaitPower(awake = true)
        device.shell.run("wm", "dismiss-keyguard")
        if (back && running) awaitState("the screen's turning on", "RESUMED")
        if (back) cancelOnce()
    }

    @Volatile private var frontAtScreenOff = false

    /**
     * STEPS.md 4.1 at a scenario's start: the screen on and no lock screen, whatever the scenario
     * before left (a scenario may end with step 57's screen off, and a launch then stops at CREATED).
     */
    fun awake() {
        frontAtScreenOff = false
        if (!power.isInteractive) {
            device.pressKey(KeyEvent.KEYCODE_WAKEUP)
            awaitPower(awake = true)
        }
        device.shell.run("wm", "dismiss-keyguard")
    }

    private val power: PowerManager by lazy { OnDevice.appContext.getSystemService(PowerManager::class.java) }

    /**
     * Waits until the platform's power state is interactive or not (`PowerManager.isInteractive`),
     * at most [MOVE_MS]. Not `dumpsys power`: its whole output is read into the driver's heap, which
     * is 16 MB on the android-10 profile.
     */
    private fun awaitPower(awake: Boolean) {
        val until = System.nanoTime() + MOVE_MS * 1_000_000
        while (power.isInteractive != awake) {
            if (System.nanoTime() - until > 0) {
                throw StepFailed("the screen did not turn ${if (awake) "on" else "off"} within ${MOVE_MS / 1000} s of real time")
            }
            Thread.sleep(POLL_MS)
        }
    }

    companion object {
        const val ACTIVITY = "sunshine.app.ui.MainActivity"

        /** The update APK in the device's folder (L10; emulator-run.mjs pushes it) and its version code. */
        const val UPDATE_APK = "app-agent-update.apk"
        const val UPDATE_VERSION_CODE = "101"

        /** How long a launch may take, the process's start and the arrival included. */
        const val LAUNCH_MS = 30_000L

        /** How long the activity's move to the front, the background or the screen's state may take. */
        const val MOVE_MS = 10_000L

        /** How long an arrival is held for the step thread at most (L2). */
        const val HOLD_MS = 30_000L

        /** How long SystemUI may take after the resume to have run [SystemUi.SETTLE_S], in real ms. */
        const val SYSTEM_UI_MS = 120_000L
        private const val TAG = "DriverProcess"
        private const val SYSTEM_UI_POLL_MS = 500L

        /** How long the platform may take to end the process in a step's window (L3). */
        const val END_MS = 10_000L

        /** The platform's session of a grant once in the background (L7, `OneTimePermissionUserManager`'s default timeout). */
        const val ONCE_SESSION_MS = 60_000L

        /** How long the platform may take, on real time, to end that session once S reached it (measured 60 to 67 s after the app left the front). */
        const val ONCE_END_MS = 90_000L

        /** How long the platform's record of an end may come after its death notice. */
        const val RECORD_MS = 3_000L

        /** How long the platform may take to remove an ended task from the hierarchy. */
        const val TASK_MS = 2_000L

        /** A stack's or root task's header in `am stack list` (`Stack id=3`, `RootTask id=12`). */
        private val STACK = Regex("(?:Stack|Task) id=(\\d+)")

        /** A task of the app in `am stack list` (`  taskId=12: com.sunshine.app/…`). */
        private val APP_TASK = Regex("taskId=\\d+: ${Regex.escape(WorldProvider.APP)}/")

        private const val POLL_MS = 20L
        private const val ACTIVITY_START = "activity"

        /** The start of the app's process after the boot: WorkManager's RescheduleReceiver (P6). */
        const val BOOT_START = "broadcast"
        private const val SERVICE_START = DriverJobs.SERVICE_START

        /** The agent's service that a start without an activity binds (4.8). */
        private const val HOST = "sunshine.agent.AgentHost"
    }
}

/**
 * The screen as the platform reports it: the default display and its shots.
 *
 * A shot is of a still screen (STEPS.md 5.2): the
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
        /** How long a shot waits for the screen to stand still. */
        const val STILL_MS = 4_000L

        /** The pause between two shots of a still screen's wait. */
        const val GAP_MS = 50L
    }
}

/**
 * The network as the scenario states it, for the app's own view of it: the app's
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

    /** A resumed phase (stage 5): the radio as the checkpoint says; the mirror follows it already. */
    fun restore(online: Boolean, metered: Boolean) {
        this.online = online
        this.metered = metered
    }

    private fun set(online: Boolean, metered: Boolean) {
        device.mirror(online)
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
