package sunshine.emulator

import android.content.Context
import android.os.Bundle
import android.util.Base64
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import sunshine.harness.run.Json

/**
 * The arguments of one instrumentation (system properties set by [takeArguments], which the
 * in-process emulator's runner and the driver's call) and the folders it reads and writes on the
 * device. Shared by both runners (change emulator-driver, step 3b.2).
 */
object OnDevice {
    /** The prefix of the arguments that become system properties. */
    const val PREFIX = "sunshine."

    const val ROOT_PROPERTY = "sunshine.root"

    /** Where `emulator-run.mjs` pushes the repository's files that the run reads. */
    const val DEFAULT_ROOT = "/data/local/tmp/sunshine"

    /** Makes the instrumentation's arguments that start with [PREFIX] system properties; the root has a default. */
    fun takeArguments(arguments: Bundle?) {
        if (arguments != null) {
            for (key in arguments.keySet()) {
                if (key.startsWith(PREFIX)) arguments.getString(key)?.let { System.setProperty(key, it) }
            }
        }
        if (System.getProperty(ROOT_PROPERTY).isNullOrEmpty()) System.setProperty(ROOT_PROPERTY, DEFAULT_ROOT)
    }

    /** An argument, or null when it is not given or empty. */
    fun arg(name: String): String? = System.getProperty("sunshine.$name")?.takeIf { it.isNotEmpty() }

    /** The pushed repository's files (read-only for the app's process). */
    val root: File get() = File(arg("root") ?: DEFAULT_ROOT)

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
