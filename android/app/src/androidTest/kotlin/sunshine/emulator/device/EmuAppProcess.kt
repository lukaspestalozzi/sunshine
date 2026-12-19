package sunshine.emulator.device

import android.app.Activity
import android.app.Application
import android.os.Bundle
import android.os.Looper
import android.os.Process
import android.util.Log
import androidx.activity.ComponentActivity
import androidx.test.core.app.ApplicationProvider
import androidx.test.uiautomator.UiDevice
import java.util.Collections
import sunshine.app.ui.MainActivity
import sunshine.harness.app.HarnessApplication
import sunshine.harness.app.HarnessPlatform
import sunshine.harness.device.Device
import sunshine.harness.run.RealEnd
import sunshine.harness.run.StepFailed
import sunshine.harness.stub.StubActivity
import sunshine.harness.stub.StubApp
import sunshine.harness.stub.hostStubScreen

/**
 * The app's process and its activity on the emulator (design D6.2, D9 gap 1): the platform's own
 * activity lifecycle, driven as the user and the platform drive it, inside the one process that
 * the instrumentation runs in. A real end of the process cannot be driven under instrumentation (it
 * would end the harness with it), so the process's end is modelled as a killed process looks to
 * the app ([EmuGhosts]): the app's object graph is dropped (design D3's first rule makes it the whole
 * of the app's memory), and its activity is finished by the platform without any of its lifecycle
 * calls reaching the app; the platform, the world and S stay.
 *
 * - A launch (step 51) is the launcher's start of the app's `MainActivity` (`am start` with the
 *   launcher's intent and flags, from the shell): a new task, or the app's task brought back to
 *   the front with its activity, as the launcher does. After a process end with kept state the new
 *   activity is created with the state that the platform kept ([EmuGhosts.icicle]); after the app
 *   finished its activity itself (Back on the map, ANDROID-3) the start is a launch.
 * - The background (step 55) is the home key; the activity is paused, stopped and its state saved
 *   by the platform. The return (step 56) is the launcher's start again, also where the platform
 *   destroyed the stopped activity meanwhile ([toForeground]).
 * - The platform's end of the process (steps 58, 59, 61): nothing reaches the app; the platform
 *   keeps the state saved at the activity's last stop, and none of an activity in front. It may
 *   come from the main thread (step 61 posts it there from the writing thread), so it waits for
 *   nothing; the next member waits until the platform has destroyed the ended activity.
 * - The close from the recent apps (step 54): the activity goes to the background and is finished
 *   (as the JVM's model: onPause, onStop, the saved state, onDestroy); the graph is dropped.
 * - A force stop (step 254), an update while closed (step 209) and a restart of the device (step
 *   60, D9 gap 1: the platform keeps no state and goes on with the app's background work): the end
 *   of the process without kept state. An update cannot raise the installed version code on the
 *   emulator (installing a build over the instrumented app ends the instrumentation).
 * - The screen off and on (step 57): the platform's own sleep and wake keys; on, the activity is
 *   waited for only when it was in front when the screen went off.
 *
 * Self-test: the stub is not an activity of the app's APK, and the test APK's activities run in
 * another process, so on the emulator the platform starts the app's `MainActivity`, which the
 * runner instantiates as a [StubActivity] (`HarnessRunner.newActivity`): no code of the app's
 * activity runs and its graph is not built, as on the JVM. Should the substitution not happen,
 * the stub's screen ([StubScreen]) is hosted in the app's activity right after its `onCreate`.
 *
 * Every call that waits for the platform runs under [EmuDevice.watch], so that an exception of the
 * app on the main thread ends the step at once as the app's end (STEPS.md 4.7).
 */
class EmuAppProcess(private val device: EmuDevice) : Device.AppProcess {
    override var activityClass: Class<out ComponentActivity> = MainActivity::class.java

    override val app: HarnessApplication get() = ApplicationProvider.getApplicationContext()

    private val ui: UiDevice by lazy { UiDevice.getInstance(device.instrumentation) }

    @Volatile private var processRunning = false

    @Volatile private var current: ComponentActivity? = null

    /** Every activity of the app that exists (created, not destroyed), [current] among them; changed on the main thread. */
    private val live = Collections.synchronizedSet(LinkedHashSet<Activity>())

    @Volatile private var resumed = false

    @Volatile private var stopped = true

    /** The state that the platform holds for the current activity: saved at its last stop, gone at its resume. */
    @Volatile private var saved: Bundle? = null

    /** The activity was in front when the screen turned off (step 57). */
    private var frontAtScreenOff = false

    private val callbacks = Callbacks()

    override val running: Boolean get() = processRunning

    override val inFront: Boolean get() = resumed && current != null

    override val activity: ComponentActivity? get() = current

    /** True while the current activity is visible (started, not stopped): a dialog of the platform may cover it. */
    val visible: Boolean get() = current != null && !stopped

    /** The scenario begins: nothing is kept from an earlier one, and the activity lifecycle callbacks are registered. */
    fun start() {
        EmuGhosts.reset()
        app.registerActivityLifecycleCallbacks(callbacks)
    }

    override fun launch() {
        settle()
        awaitMoves()
        val starting = !processRunning
        if (starting) {
            processRunning = true
            // The process starts: its platform is built from the world (HarnessApplication.platformFactory).
            device.main.run { app.platform }
        }
        when {
            current == null -> start("the launch of the app's activity")
            !visible -> start("the app's return to the front")
            else -> Unit // in front: the icon changes nothing
        }
        // The platform starts the activity in the step that starts the process; work that waited
        // for the process (held by a force stop, step 254) runs after it (round 4, group I).
        if (starting) device.jobs.launched()
    }

    /**
     * Waits until the platform has ended the moves of the app's activity that the last step
     * started on real time (STEPS.md 5.2), at most [MOVES_MS]: a finishing activity is destroyed,
     * and one that was paused without a dialog of the platform over it is stopped or resumed
     * again. After the back key the platform finishes the activity or moves its task to the
     * back some seconds later (round 4, group G); the JVM's model does both at once. A back that
     * the platform takes pauses the activity only some 30 to 100 ms after the key (round 8: the
     * wait had ended before, and the launch that followed found the activity still resumed), so
     * with [leaving] the wait first lets that move begin, at most [LEAVE_MS].
     */
    override fun awaitMoves(leaving: Boolean) {
        if (Looper.myLooper() == Looper.getMainLooper()) return
        if (leaving) {
            val a = current
            val begin = System.nanoTime() + LEAVE_MS * 1_000_000
            while (a != null && current === a && resumed && !device.main.run { a.isFinishing } && System.nanoTime() - begin < 0) {
                Thread.sleep(POLL_MS)
            }
        }
        val until = System.nanoTime() + MOVES_MS * 1_000_000
        while (System.nanoTime() - until < 0) {
            val a = current ?: return
            val finishing = device.main.run { a.isFinishing && !a.isDestroyed }
            val between = !finishing && !resumed && !stopped && !device.opened.requestOpen()
            if (!finishing && !between) return
            Thread.sleep(POLL_MS)
        }
    }

    override fun close() {
        settle()
        val a = current
        if (a != null) {
            if (inFront) toBackground()
            device.watch("the end of the app's activity") {
                device.main.run { if (!a.isFinishing) a.finish() }
                waitFor("the app's activity to be destroyed") { a.isDestroyed }
            }
        }
        EmuGhosts.restore = null
        endGraph()
        // A grant once lasts until the platform has seen the app's process end after its close
        // (change `emulator-real-ends`, D2): this phase ends, and with it the process; the host
        // waits until the platform has taken the grant back.
        if (device.positions.locationGrants().any { it.once }) {
            throw RealEnd(RealEnd.Kind.ONCE, rerun = false, returnToFront = false, saved = null) {}
        }
    }

    /** The state that the platform keeps for the app's stopped activity, or null (change `emulator-real-ends`). */
    fun keptState(): Bundle? = if (current != null && stopped) saved else null

    override fun toBackground() {
        settle()
        val a = current ?: return
        if (!inFront) return
        device.watch("the app's move to the background") {
            ui.pressHome()
            waitFor("the app's activity to stop and its state to be saved") { current !== a || (stopped && saved != null) }
        }
    }

    /**
     * The launcher's start, also where the platform destroyed the stopped activity while the process
     * lives (review 5: 2 s after the home key, with no back and no end of the process; most likely
     * Android's release of the stopped activities of a process whose heap is over three quarters
     * full): the start creates it again from the state that the platform kept, as the launcher does.
     */
    override fun toForeground() {
        settle()
        if (visible) return
        start("the app's return to the front")
    }

    override fun endProcess(keepState: Boolean) = end(keepState, forced = false)

    override fun forceStop() = end(keepState = false, forced = true)

    /** D9 gap 1: a restart is the end of the process without kept state; the platform goes on with the work it owes the app. */
    override fun restartDevice() = end(keepState = false, forced = false)

    /**
     * An update while the app is closed (change `emulator-real-ends`, D2, D6): this phase ends, and
     * the host installs a build with a higher version code over the app, as the store does, its data
     * kept; the next phase goes on in the updated app.
     */
    override fun update() {
        if (current != null || processRunning) end(keepState = false, forced = false)
        EmuGhosts.restore = null
        throw RealEnd(RealEnd.Kind.UPDATE, rerun = false, returnToFront = false, saved = null) {}
    }

    override fun screenOff() {
        settle()
        frontAtScreenOff = inFront
        device.watch("the screen's turning off") {
            ui.sleep()
            if (visible) waitFor("the app's activity to stop and its state to be saved") { !visible && (current == null || saved != null) }
        }
    }

    override fun screenOn() {
        val back = frontAtScreenOff
        frontAtScreenOff = false
        device.watch("the screen's turning on") {
            ui.wakeUp()
            // No lock screen (STEPS.md 4.1, emulator.sh): the activity that was in front comes back.
            device.shell.run("wm", "dismiss-keyguard")
            if (back && current != null) waitFor("the app's activity to resume") { inFront }
        }
    }

    /** The app's log since the process began: logcat of this process, as the shell reads it. */
    override fun log(): List<String> = try {
        device.shell.run("logcat", "-d", "-v", "threadtime", "--pid=${Process.myPid()}").out.lines().filter { it.isNotEmpty() }
    } catch (e: Throwable) {
        listOf("the log could not be read: $e")
    }

    /** The scenario ends: the activity is finished and the graph dropped; nothing is kept. */
    fun end() {
        try {
            EmuGhosts.awaitGone(END_MS)
            // Every activity of the app, not only the one in front: a start of the platform may have left
            // an older one in the task (round 6: free windows), which it stops later. Each becomes a ghost
            // at once, so that it runs no more of the app's code once the graph is dropped (round 6: a late
            // `onStop` built a new graph on closed pools). The platform's destruction is not waited for:
            // it took some 1.3 s a scenario, and the host's `pm clear` before the next scenario removes
            // the task with the process (change `emulator-overhead`).
            device.main.run {
                val each = synchronized(live) { live.toList() }
                for (a in each) if (!a.isDestroyed && !EmuGhosts.isGhost(a)) EmuGhosts.haunt(a)
            }
        } finally {
            EmuGhosts.restore = null
            try {
                if (processRunning) endGraph()
            } finally {
                app.unregisterActivityLifecycleCallbacks(callbacks)
            }
        }
    }

    /**
     * The end of the process: the activity becomes a ghost ([EmuGhosts]) and the graph is dropped. The
     * platform keeps the state saved at the activity's last stop when [keepState], none of an
     * activity in front. Waits for nothing, so that it may run on the main thread.
     */
    private fun end(keepState: Boolean, forced: Boolean) {
        device.main.run {
            val a = current
            val kept = if (keepState && a != null && stopped) saved else null
            EmuGhosts.restore = kept
            current = null
            resumed = false
            stopped = true
            saved = null
            if (a != null) EmuGhosts.haunt(a)
            frontAtScreenOff = false
            processRunning = false
            app.endProcess()
            device.jobs.processEnded(forced)
        }
    }

    /** Starts the app's activity as the launcher does and waits until it is in front. */
    private fun start(what: String) {
        device.watch(what) {
            val out = device.part("launch.am") { device.shell.run(*LAUNCHER_START, "${app.packageName}/${MainActivity::class.java.name}") }
            if (out.out.contains("Error", ignoreCase = false) || out.err.contains("Error")) {
                throw StepFailed("$what failed: am start answered ${out.toString().trim()}")
            }
            device.part("launch.resume") { waitFor("the app's activity to resume") { inFront } }
            device.part("launch.returned") { device.window.returned() }
            device.part("launch.warning") { device.positions.closeLocationWarning() }
            // The input goes to the focused window: wait a little for the activity's window to have it.
            device.part("launch.focus") {
                val until = System.nanoTime() + FOCUS_MS * 1_000_000
                while (System.nanoTime() - until < 0) {
                    val a = current ?: break
                    if (device.main.run { a.hasWindowFocus() }) break
                    Thread.sleep(POLL_MS)
                }
            }
            device.part("launch.starting") { awaitStartingWindow() }
        }
    }

    /**
     * Waits until the platform has taken away its starting window (the splash screen of a cold
     * start, the task's snapshot of a return): it covers the app's window until the app's first
     * frame has reached the screen, and on a busy emulator that took 5 s after the activity had
     * resumed (round 9, group S: step 145's shot read the splash screen's Fog, `#E1E6EB`, all
     * over the map). The window manager lists the window while it exists (`dumpsys window windows`);
     * after [STARTING_MS] the start goes on, logged, and a step that reads the screen says what it saw.
     */
    private fun awaitStartingWindow() {
        val task = current?.let { a -> device.main.run { a.taskId } }
        val names = listOfNotNull("Splash Screen ${app.packageName}", task?.let { "SnapshotStartingWindow for taskId=$it" })
        val until = System.nanoTime() + STARTING_MS * 1_000_000
        var shown: String? = null
        while (System.nanoTime() - until < 0) {
            val windows = device.shell.run("dumpsys", "window", "windows").out
            shown = names.firstOrNull { windows.contains(it) } ?: return
            Thread.sleep(STARTING_POLL_MS)
        }
        Log.w(TAG, "the platform's starting window `$shown` still shows ${STARTING_MS / 1000} s after the app's activity resumed")
    }

    /** Before a move of the user or the platform: the activity of an ended process is gone (on the harness's thread only). */
    private fun settle() {
        if (Looper.myLooper() == Looper.getMainLooper()) return
        EmuGhosts.awaitGone()
    }

    private fun endGraph() {
        device.main.run {
            processRunning = false
            app.endProcess()
        }
    }

    /** Waits until [condition] holds, polling; [EmuDevice.watch] bounds the time. */
    private fun waitFor(what: String, condition: () -> Boolean) {
        while (!condition()) {
            Thread.sleep(POLL_MS)
            if (Thread.currentThread().isInterrupted) throw StepFailed("the wait for $what was interrupted")
        }
    }

    /** The app's activities as the platform moves them (only the app's own run in this process). */
    private inner class Callbacks : Application.ActivityLifecycleCallbacks {
        override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) {
            if (activity is ComponentActivity && !EmuGhosts.isGhost(activity)) {
                live.add(activity)
                current = activity
                resumed = false
                stopped = true
                saved = null
            }
        }

        override fun onActivityPostCreated(activity: Activity, savedInstanceState: Bundle?) {
            // The runner makes the app's activity a StubActivity in the self-test (HarnessRunner.newActivity),
            // which shows the stub itself; else the stub is hosted in the app's activity.
            if (activityClass == StubActivity::class.java && activity is ComponentActivity && activity !is StubActivity) hostStub(activity)
        }

        override fun onActivityStarted(activity: Activity) {
            if (activity === current) stopped = false
        }

        override fun onActivityResumed(activity: Activity) {
            if (activity === current) {
                resumed = true
                saved = null
            }
        }

        override fun onActivityPaused(activity: Activity) {
            if (activity === current) resumed = false
        }

        override fun onActivityStopped(activity: Activity) {
            if (activity === current) stopped = true
        }

        override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) = Unit

        override fun onActivityPostSaveInstanceState(activity: Activity, outState: Bundle) {
            if (activity === current) saved = EmuGhosts.parcelled(outState, app.classLoader)
        }

        override fun onActivityDestroyed(activity: Activity) {
            live.remove(activity)
            if (activity === current) {
                current = null
                resumed = false
                stopped = true
                saved = null
            }
        }
    }

    /** The self-test's stub in the app's activity (see the class's comment), as `StubActivity.onCreate` does it. */
    private fun hostStub(activity: ComponentActivity) {
        val stub = StubApp.current ?: throw IllegalStateException("the stub runs only in the self-test, which sets StubApp.current")
        stub.launched(app.platform as HarnessPlatform)
        hostStubScreen(activity, stub)
    }

    private companion object {
        const val TAG = "EmuAppProcess"
        const val POLL_MS = 10L

        /** How long [awaitMoves] waits for the platform's moves of the activity (no failure after it). */
        const val MOVES_MS = 5_000L

        /** How long [awaitMoves] waits for a back that the platform takes to begin its move (round 8: about 30 to 100 ms). */
        const val LEAVE_MS = 2_000L

        /** How long a start waits for the activity's window to have the focus (no failure after it). */
        const val FOCUS_MS = 3_000L

        /** How long a start waits for the platform's starting window to go (no failure after it). */
        const val STARTING_MS = 10_000L

        /** The pause between two lists of the windows while the starting window shows. */
        const val STARTING_POLL_MS = 100L

        /** How long the scenario's end waits for the activity's end. */
        const val END_MS = 10_000L

        /**
         * The launcher's start: the main action and the launcher category, a new task or the
         * app's task brought to the front (`FLAG_ACTIVITY_NEW_TASK | FLAG_ACTIVITY_RESET_TASK_IF_NEEDED`).
         */
        val LAUNCHER_START = arrayOf(
            "am",
            "start",
            "-a",
            "android.intent.action.MAIN",
            "-c",
            "android.intent.category.LAUNCHER",
            "-f",
            "0x10200000",
            "-n"
        )
    }
}
