package sunshine.emulator

import android.app.Activity
import android.app.Application
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.PersistableBundle
import android.util.Base64
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.runner.AndroidJUnitRunner
import androidx.test.runner.MonitoringInstrumentation
import androidx.test.runner.lifecycle.Stage
import java.io.File
import java.util.concurrent.atomic.AtomicInteger
import sunshine.emulator.device.EmuGhosts
import sunshine.harness.run.Json
import sunshine.harness.stub.StubActivity
import sunshine.harness.stub.StubApp

/**
 * The emulator run's instrumentation (design D5.1, D6.3; spike S4): AndroidJUnit's runner, which
 * starts the app's process with [HarnessApplication] in place of the app's own application, so
 * that the harness's platform (S, the world's servers, the counted pools) is the one the app
 * builds at its launch. The delivered APK holds none of this: the runner is in the test APK.
 *
 * `android/scripts/emulator-run.mjs` starts it once per scenario (one scenario, one process):
 *
 *   adb shell am instrument -w -r -e class sunshine.emulator.ScenarioOnDevice \
 *     -e sunshine.root /data/local/tmp/sunshine -e sunshine.suite scenarios \
 *     -e sunshine.scenario64 <the scenario's id, base64url> \
 *     com.sunshine.app.test/sunshine.emulator.HarnessRunner
 *
 * Every argument whose name begins with `sunshine.` becomes a system property of the process, as
 * the JVM's suites get theirs from Gradle, so that the harness reads them in the same way
 * (`sunshine.root` is the folder on the device that holds the pushed files of the repository).
 *
 * The end of the app's process (D9 gap 1, [EmuGhosts]): the activity of an ended process is finished
 * by the platform, but its lifecycle calls do not reach the app, as none reaches a killed process;
 * the next creation of the app's activity gets the state that the platform kept for the task.
 */
class HarnessRunner : AndroidJUnitRunner() {
    override fun onCreate(arguments: Bundle?) {
        OnDevice.takeArguments(arguments)
        super.onCreate(arguments)
    }

    /** The app's process starts with the harness's application (design D5.1), as [EmuApplication]. */
    override fun newApplication(cl: ClassLoader, className: String, context: Context): Application =
        super.newApplication(cl, EmuApplication::class.java.name, context)

    /**
     * The self-test's stub in the app's process: the stub is no activity of the app's APK, so the
     * platform starts the app's `MainActivity` and the runner makes it a [StubActivity] while a
     * self-test runs ([StubApp.current]). No code of the app's activity runs, as on the JVM, where
     * the self-test starts `StubActivity` itself: the app's graph would else start its own work and
     * send its own requests beside the stub's (emulator round 3: steps 22, 167, 170, 175, 178).
     */
    override fun newActivity(cl: ClassLoader, className: String, intent: Intent?): Activity =
        if (className == APP_ACTIVITY && StubApp.current != null) {
            StubActivity()
        } else {
            super.newActivity(cl, className, intent)
        }

    // --- the end of the process (EmuGhosts) ---

    override fun callActivityOnCreate(activity: Activity, icicle: Bundle?) =
        super.callActivityOnCreate(activity, EmuGhosts.icicle(activity, icicle))

    override fun callActivityOnCreate(activity: Activity, icicle: Bundle?, persistentState: PersistableBundle?) =
        super.callActivityOnCreate(activity, EmuGhosts.icicle(activity, icicle), persistentState)

    override fun callActivityOnPause(activity: Activity) {
        if (!EmuGhosts.skip(activity, Stage.PAUSED)) super.callActivityOnPause(activity)
    }

    override fun callActivityOnStop(activity: Activity) {
        if (EmuGhosts.skip(activity, Stage.STOPPED)) stoppedGhost() else super.callActivityOnStop(activity)
    }

    /**
     * A ghost's stop is skipped, but it was started: AndroidX's runner counts the started
     * activities (its own `callActivityOnStop` counts down, also when the activity's `onStop`
     * throws) and, at the instrumentation's end, waits up to 2 s for the count to reach 0. Counted
     * down here as there, so that a ghost does not hold that wait (change `emulator-overhead`).
     */
    private fun stoppedGhost() {
        val field = MonitoringInstrumentation::class.java.getDeclaredField("startedActivityCounter")
        field.isAccessible = true
        (field.get(this) as AtomicInteger).decrementAndGet()
    }

    override fun callActivityOnDestroy(activity: Activity) {
        if (!EmuGhosts.skip(activity, Stage.DESTROYED)) super.callActivityOnDestroy(activity)
    }

    override fun callActivityOnSaveInstanceState(activity: Activity, outState: Bundle) {
        if (!EmuGhosts.skip(activity, null)) super.callActivityOnSaveInstanceState(activity, outState)
    }

    override fun callActivityOnSaveInstanceState(activity: Activity, outState: Bundle, outPersistentState: PersistableBundle) {
        if (!EmuGhosts.skip(activity, null)) super.callActivityOnSaveInstanceState(activity, outState, outPersistentState)
    }

    companion object {
        /** The app's activity, which the launcher starts. */
        const val APP_ACTIVITY = "sunshine.app.ui.MainActivity"
    }
}
