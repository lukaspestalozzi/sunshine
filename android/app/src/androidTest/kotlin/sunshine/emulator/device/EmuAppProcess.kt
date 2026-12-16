package sunshine.emulator.device

import android.app.Activity
import android.app.Application
import android.content.Intent
import android.os.Bundle
import android.os.Process
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.lifecycle.Lifecycle
import androidx.test.core.app.ActivityScenario
import androidx.test.core.app.ApplicationProvider
import androidx.test.uiautomator.UiDevice
import sunshine.app.ui.MainActivity
import sunshine.harness.app.HarnessApplication
import sunshine.harness.app.HarnessPlatform
import sunshine.harness.device.Device
import sunshine.harness.device.NotYet
import sunshine.harness.run.StepFailed
import sunshine.harness.stub.StubActivity
import sunshine.harness.stub.StubApp
import sunshine.harness.stub.StubScreen

/**
 * The app's process and its activity on the emulator (design D6.2, D9 gap 1): the platform's own
 * activity lifecycle through AndroidX Test's `ActivityScenario`, inside the one process that the
 * instrumentation runs in. A real end of the process cannot be driven under instrumentation (it
 * would end the harness with it), so the process's end is modelled as on the JVM: the app's object
 * graph is dropped and built again (design D3's first rule makes it the whole of the app's memory),
 * while the platform, the world and S stay.
 *
 * - A launch (step 51) starts the app's `MainActivity` with the launcher's intent and waits until
 *   it is resumed; on an app in the background it brings the activity back; after a process end
 *   with kept state it recreates the activity (below) and brings it back.
 * - The background (step 55) and the return (step 56): `ActivityScenario.moveToState`, which puts
 *   an empty activity of the test APK, in a task of its own, over the app's task: the app's
 *   activity is paused, stopped and its state saved by the platform, as after the home key, and
 *   comes back when the empty activity finishes. (The home key itself would leave the activity
 *   where `ActivityScenario` cannot bring it back.)
 * - The platform's end of the process (steps 58, 59): the app goes to the background first; with
 *   [Device.AppProcess.endProcess]`(keepState = true)` its stopped activity stays, with the state
 *   that the platform saved, and the next launch has the platform recreate it from that state
 *   (`Activity.recreate`): the old activity is destroyed, the graph is dropped again between that
 *   destroy and the new activity's creation (an activity lifecycle callback of the application),
 *   and the new activity is created with the platform's own saved state. Without kept state the
 *   activity is finished (`ActivityScenario.close`) and the next launch is a fresh one. Unlike a
 *   real end, the destroyed activity gets its `onDestroy`.
 * - The close from the recent apps (step 54), a force stop (step 254) and an update while closed
 *   (step 209): the activity is finished and the graph dropped; nothing is kept.
 * - The screen off and on (step 57): the platform's own sleep and wake keys.
 * - A restart of the device (step 60): package 32, by D9 gap 1.
 *
 * Self-test: the stub is not an activity of the app's APK, and the test APK's activities run in
 * another process, so on the emulator the stub's screen ([StubScreen]) is hosted in the app's
 * `MainActivity`: right after its `onCreate` the activity's content is replaced by the stub's,
 * before its first composition. The app's `onCreate` and `onStart` still run, and with them the
 * building of the app's graph (reported with the package).
 *
 * Every call that waits for the platform runs under [EmuDevice.watch], so that an exception of the
 * app on the main thread ends the step at once as the app's end (STEPS.md 4.7).
 */
class EmuAppProcess(private val device: EmuDevice) : Device.AppProcess {
    override var activityClass: Class<out ComponentActivity> = MainActivity::class.java

    override val app: HarnessApplication get() = ApplicationProvider.getApplicationContext()

    private var scenario: ActivityScenario<ComponentActivity>? = null
    private var processRunning = false

    /** The process ended with kept state: the next launch recreates the activity from it. */
    private var recreateAtLaunch = false

    /** The graph is dropped before the next activity's `onCreate` (the process end of a recreation). */
    @Volatile private var dropGraphOnCreate = false

    @Volatile private var current: ComponentActivity? = null

    @Volatile private var resumed = false

    @Volatile private var stopped = true

    private val callbacks = Callbacks()

    override val running: Boolean get() = processRunning

    override val inFront: Boolean get() = resumed

    override val activity: ComponentActivity? get() = current

    /** The scenario begins: the activity lifecycle callbacks are registered. */
    fun start() {
        app.registerActivityLifecycleCallbacks(callbacks)
    }

    override fun launch() {
        if (!processRunning) {
            processRunning = true
            // The process starts: its platform is built from the world (HarnessApplication.platformFactory).
            device.main.run { app.platform }
        }
        val s = scenario
        when {
            s == null -> {
                val intent =
                    Intent(Intent.ACTION_MAIN)
                        .addCategory(Intent.CATEGORY_LAUNCHER)
                        .setClassName(app.packageName, MainActivity::class.java.name)
                scenario = device.watch("the launch of the app's activity") { ActivityScenario.launch<ComponentActivity>(intent) }
            }

            recreateAtLaunch -> {
                recreateAtLaunch = false
                val old =
                    current ?: throw StepFailed("the app's stopped activity, which the platform keeps across the process end, is gone")
                dropGraphOnCreate = true
                device.watch("the recreation of the app's activity from its saved state") {
                    device.main.run { old.recreate() }
                    waitFor("a new activity") { current != null && current !== old && !dropGraphOnCreate }
                }
                device.watch("the return of the app's activity to the front") { s.moveToState(Lifecycle.State.RESUMED) }
            }

            !resumed -> toForeground()

            else -> Unit // already in front: the icon changes nothing
        }
    }

    override fun close() {
        finishActivity()
        recreateAtLaunch = false
        endGraph()
    }

    override fun toBackground() {
        val s = scenario ?: return
        if (!resumed) return
        device.watch("the app's move to the background") { s.moveToState(Lifecycle.State.CREATED) }
    }

    override fun toForeground() {
        val s = scenario ?: return
        if (resumed) return
        device.watch("the app's return to the front") { s.moveToState(Lifecycle.State.RESUMED) }
    }

    override fun endProcess(keepState: Boolean) {
        if (scenario != null) {
            toBackground()
            if (keepState) recreateAtLaunch = true else finishActivity()
        }
        if (!keepState) recreateAtLaunch = false
        endGraph()
    }

    override fun forceStop() = endProcess(keepState = false)

    override fun restartDevice(): Unit = throw NotYet("a restart of the device (D9 gap 1)", "32")

    override fun update() {
        if (scenario != null || processRunning) endProcess(keepState = false)
    }

    override fun screenOff() {
        if (current == null) return
        device.watch("the screen's turning off") {
            UiDevice.getInstance(device.instrumentation).sleep()
            waitFor("the app's activity to stop") { stopped }
        }
    }

    override fun screenOn() {
        device.watch("the screen's turning on") {
            UiDevice.getInstance(device.instrumentation).wakeUp()
            if (current != null) waitFor("the app's activity to resume") { resumed }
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
            finishActivity()
        } finally {
            recreateAtLaunch = false
            try {
                if (processRunning) endGraph()
            } finally {
                app.unregisterActivityLifecycleCallbacks(callbacks)
            }
        }
    }

    private fun finishActivity() {
        val s = scenario ?: return
        scenario = null
        device.watch("the end of the app's activity") { s.close() }
    }

    private fun endGraph() {
        processRunning = false
        device.main.run { app.endProcess() }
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
        override fun onActivityPreCreated(activity: Activity, savedInstanceState: Bundle?) {
            if (dropGraphOnCreate) {
                app.endProcess()
                dropGraphOnCreate = false
            }
        }

        override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) {
            if (activity is ComponentActivity) current = activity
            stopped = true
        }

        override fun onActivityPostCreated(activity: Activity, savedInstanceState: Bundle?) {
            if (activityClass == StubActivity::class.java && activity is ComponentActivity) hostStub(activity)
        }

        override fun onActivityStarted(activity: Activity) {
            if (activity === current) stopped = false
        }

        override fun onActivityResumed(activity: Activity) {
            if (activity === current) resumed = true
        }

        override fun onActivityPaused(activity: Activity) {
            if (activity === current) resumed = false
        }

        override fun onActivityStopped(activity: Activity) {
            if (activity === current) stopped = true
        }

        override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) = Unit

        override fun onActivityDestroyed(activity: Activity) {
            if (activity === current) {
                current = null
                resumed = false
                stopped = true
            }
        }
    }

    /** The self-test's stub in the app's activity (see the class's comment), as `StubActivity.onCreate` does it. */
    private fun hostStub(activity: ComponentActivity) {
        val stub = StubApp.current ?: throw IllegalStateException("the stub runs only in the self-test, which sets StubApp.current")
        stub.launched(app.platform as HarnessPlatform)
        activity.setContent { StubScreen(stub) }
    }

    private companion object {
        const val POLL_MS = 10L
    }
}
