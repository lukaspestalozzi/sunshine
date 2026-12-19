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
        if (arguments != null) {
            for (key in arguments.keySet()) {
                if (key.startsWith(PREFIX)) arguments.getString(key)?.let { System.setProperty(key, it) }
            }
        }
        if (System.getProperty(ROOT_PROPERTY).isNullOrEmpty()) System.setProperty(ROOT_PROPERTY, DEFAULT_ROOT)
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

        /** The prefix of the arguments that become system properties. */
        const val PREFIX = "sunshine."

        const val ROOT_PROPERTY = "sunshine.root"

        /** Where `emulator-run.mjs` pushes the repository's files that the run reads. */
        const val DEFAULT_ROOT = "/data/local/tmp/sunshine"
    }
}

/**
 * The arguments of one instrumentation (system properties set by [HarnessRunner]) and the
 * folders it reads and writes on the device.
 */
object OnDevice {
    /** An argument, or null when it is not given or empty. */
    fun arg(name: String): String? = System.getProperty("sunshine.$name")?.takeIf { it.isNotEmpty() }

    /** The pushed repository's files (read-only for the app's process). */
    val root: File get() = File(arg("root") ?: HarnessRunner.DEFAULT_ROOT)

    /**
     * The scenario that this instrumentation runs, by its id (`<capability>: <name>`): given as
     * `sunshine.scenario64` (base64url of its UTF-8 bytes, so that `adb shell` passes it whole), or
     * as `sunshine.scenario` by hand.
     */
    fun scenarioId(): String? {
        arg("scenario64")?.let { return String(Base64.decode(it, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING), Charsets.UTF_8) }
        return arg("scenario")
    }

    /**
     * Where the app's process writes what the host pulls after a failure (DX-5): a folder of the
     * app's own external files, which needs no permission and which `adb pull` reads. `pm clear`
     * before the next scenario removes it. Null where the platform gives no such folder: then a
     * failed scenario keeps no artifacts on the device, and the host keeps its own.
     */
    fun reports(context: Context): File? = context.getExternalFilesDir(null)?.let { File(it, "sunshine-reports") }

    /**
     * Where a real end of the app's process writes its checkpoint for the next phase (change
     * `emulator-real-ends`): beside [reports]. `pm clear` before the next scenario removes it.
     */
    fun phases(context: Context): File? = context.getExternalFilesDir(null)?.let { File(it, "sunshine-phases") }

    /** The app's context (the target's, not the test APK's). */
    val appContext: Context get() = InstrumentationRegistry.getInstrumentation().targetContext
}

/**
 * The instrumentation statuses that carry the results to `emulator-run.mjs` (design D6.3): each
 * a status of the result code [CODE] with an event's name and its JSON, one line, so that
 * `am instrument -r` prints it whole. The device writes each entry in the report's format
 * (`docs/test-report.md`); the host only joins them into the part.
 *
 * - `started` `{id, slug, reports}`: the scenario began; its artifacts' folder on the device.
 * - `step` `{index, number}`: a step began (the host names it when the process dies).
 * - `entry`: the scenario's entry, as `ReportPart.Entry.toJson()` or `CasesPart.scenarioEntry`.
 * - `caseStarted` `{name}`: a case began.
 * - `case`: a case's entry, as `CasesPart.caseEntry`.
 * - `selftest` `{verdict, runId, ran}`: the self-test's verdict and the steps that ran.
 * - `afterAll` `{problems}`: the self-test's checks after the suite.
 */
object Status {
    /** The result code of the harness's statuses; AndroidJUnit's own are 1, 0 and negative. */
    const val CODE = 7

    const val EVENT = "sunshine.event"
    const val JSON = "sunshine.json"

    /** Sends one event, its value written as JSON. */
    fun send(event: String, value: Any?) = sendText(event, Json.write(value))

    /** Sends one event whose JSON is written already (one line). */
    fun sendText(event: String, json: String) {
        require('\n' !in json) { "a status's JSON is one line" }
        val bundle = Bundle()
        bundle.putString(EVENT, event)
        bundle.putString(JSON, json)
        InstrumentationRegistry.getInstrumentation().sendStatus(CODE, bundle)
    }
}
