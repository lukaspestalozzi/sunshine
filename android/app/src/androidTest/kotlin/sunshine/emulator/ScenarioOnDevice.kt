package sunshine.emulator

import android.os.Process
import android.os.SystemClock
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import androidx.test.ext.junit.runners.AndroidJUnit4
import java.io.File
import org.junit.Assert.fail
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import sunshine.emulator.device.EmuDevice
import sunshine.harness.device.Device
import sunshine.harness.report.Artifacts
import sunshine.harness.report.ReportPart
import sunshine.harness.run.CompiledFile
import sunshine.harness.run.Json
import sunshine.harness.run.JsonObject
import sunshine.harness.run.Scenario
import sunshine.harness.run.ScenarioRun
import sunshine.harness.run.SelfTest
import sunshine.harness.run.Suites
import sunshine.harness.stub.StubActivity
import sunshine.harness.stub.StubApp

/**
 * One scenario on the emulator (design D6.3): the instrumentation's one test. It reads the
 * scenario named by `sunshine.scenario64` from the compiled file that the host pushed
 * (`android/build/scenarios.json`, or `selftest.json` with `sunshine.suite=selftest`), runs it with
 * the same [ScenarioRun] as the JVM, on [EmuDevice], with Compose's test rule over the platform's
 * own activities, and sends its entry of the report part as an instrumentation status
 * ([Status]): the host (`android/scripts/emulator-run.mjs`) only joins the entries into the part.
 * A failed scenario keeps its artifacts in the app's external files (`OnDevice.reports`), which
 * the host pulls (DX-5). Nothing is retried (QA-3).
 *
 * With `sunshine.afterAll=true` it runs the self-test's checks after the suite instead, over the
 * self-test's part and the steps that ran, which the host pushed to `android/reports/` of the
 * root, for the scenarios that the file `sunshine.selected` (relative to the root, one id a line)
 * names: the host's run, the whole self-test or one part of it. Its status names the problems
 * and every step that has a definition, so that the host checks the completeness of
 * `selftest --complete` once over the union of the parts (`emulator-run.mjs --selftest-union`);
 * `sunshine.complete=true` would check it here, over this run alone.
 */
@RunWith(AndroidJUnit4::class)
class ScenarioOnDevice {
    @get:Rule
    val compose = createEmptyComposeRule()

    @Test
    fun scenario() {
        val testStarted = SystemClock.elapsedRealtime()
        val root = OnDevice.root
        val selftest = OnDevice.arg("suite") == "selftest"
        val file = CompiledFile.read(if (selftest) CompiledFile.selftestFile(root) else CompiledFile.scenariosFile(root))
        val read = SystemClock.elapsedRealtime()
        if (OnDevice.arg("afterAll") == "true") return afterAll(root, file)

        val id = OnDevice.scenarioId() ?: return fail("no scenario: the instrumentation needs the argument sunshine.scenario64")
        val scenario = file.scenarios.firstOrNull { it.id == id } ?: return fail("$id is not in ${file.source}")
        compose.mainClock.autoAdvance = false
        val device = EmuDevice()
        val reports = OnDevice.reports(OnDevice.appContext)
        Status.send("started", linkedMapOf("id" to id, "slug" to Artifacts.slug(scenario), "reports" to reports?.absolutePath))
        val run = ScenarioRun(scenario, device, compose, Suites.registry(), root, reports)
        if (selftest) {
            device.process.activityClass = StubActivity::class.java
            StubApp.current = StubApp(run.world, OnDevice.appContext, scenario.tagValue("stage-"))
        }
        // Phases (change `emulator-real-ends`): this run may go on from a real end's checkpoint, and
        // a real end writes one for the next phase and tells the host.
        OnDevice.arg("resume")?.let { path -> run.resumeFrom = JsonObject.of(Json.parse(File(path).readText()), "the checkpoint $path") }
        run.onRealEnd = { checkpoint ->
            val dir =
                OnDevice.phases(OnDevice.appContext)
                    ?: throw IllegalStateException("the platform gives the app no external files for the checkpoint")
            dir.mkdirs()
            val file = File(dir, "${Artifacts.slug(scenario)}-${checkpoint["phase"]}.json")
            file.writeText(Json.write(checkpoint))
            Status.send("phase", linkedMapOf("kind" to checkpoint["kind"], "checkpoint" to file.absolutePath, "step" to checkpoint["next"]))
        }
        val ready = SystemClock.elapsedRealtime()
        val watcher = StepWatcher(run)
        watcher.start()
        val outcome =
            try {
                run.run()
            } finally {
                watcher.finish()
                StubApp.current = null
            }
        if (outcome.phaseEnd != null) {
            // The phase ended at a real end: the host does its part and starts the next phase.
            val phases = linkedMapOf<String, Any?>(
                "process" to testStarted - Process.getStartElapsedRealtime(),
                "read" to read - testStarted,
                "setup" to ready - read
            )
            phases.putAll(run.phasesMs)
            phases.putAll(device.partsMs)
            Status.send("phases", phases)
            return
        }
        val entry = ReportPart.Entry(
            scenario.capability,
            scenario.name,
            outcome.passed,
            outcome.durationMs,
            outcome.failedStep,
            outcome.artifacts
        )
        Status.send("entry", entry.toJson())
        // The overhead's phases (change `emulator-overhead`): the process's start up to this
        // test, the compiled file's read, the rest of the setup, then the run's own phases.
        val phases = linkedMapOf<String, Any?>(
            "process" to testStarted - Process.getStartElapsedRealtime(),
            "read" to read - testStarted,
            "setup" to ready - read
        )
        phases.putAll(run.phasesMs)
        phases.putAll(device.partsMs)
        Status.send("phases", phases)
        if (selftest) {
            val verdict = SelfTest.verdict(scenario, outcome)
            Status.send("selftest", linkedMapOf("verdict" to verdict, "runId" to file.runId, "ran" to run.ranSteps.sorted()))
            verdict?.let { fail(it) }
        } else {
            outcome.failedStep?.let { fail("step ${it.index} `${it.text}`: ${it.message}") }
        }
    }

    private fun afterAll(root: File, file: CompiledFile) {
        val feature = OnDevice.arg("feature")
        val only = OnDevice.arg("selected")?.let { name -> File(root, name).readLines().filter { it.isNotEmpty() }.toSet() }
        val selected = file.scenarios.filter { inFeature(it, feature) && (only == null || it.id in only) }
        val registry = Suites.registry()
        val problems =
            SelfTest.afterAll(
                file,
                registry,
                File(root, "android/reports"),
                Device.Kind.EMULATOR,
                complete = OnDevice.arg("complete") == "true",
                selected = selected
            )
        Status.send("afterAll", linkedMapOf("problems" to problems, "defined" to registry.all.keys.sorted(), "selected" to selected.size))
        if (problems.isNotEmpty()) fail("the self-test's checks after the suite:\n" + problems.joinToString("\n"))
    }

    /** The self-test's `--feature`, as the JVM's selection reads it (`Selection.feature`). */
    private fun inFeature(s: Scenario, feature: String?): Boolean =
        feature == null || File(s.file).name.removeSuffix(".feature") == feature || s.capability == feature

    /**
     * Sends a status when a step begins, so that the host can name the step during which the
     * process died (docs/test-report.md: a failure names its step). It reads the run's current step
     * every 50 ms from a thread of its own; [ScenarioRun] has no listener.
     */
    private class StepWatcher(private val run: ScenarioRun) : Thread("ScenarioOnDevice: steps") {
        @Volatile private var running = true

        init {
            isDaemon = true
        }

        override fun run() {
            var last = 0
            while (running) {
                val step = run.current
                if (step != null && step.index != last) {
                    last = step.index
                    try {
                        Status.send("step", linkedMapOf("index" to step.index, "number" to step.number))
                    } catch (e: Throwable) {
                        // A status that cannot be sent loses only the name of the step of a dead process.
                    }
                }
                try {
                    sleep(POLL_MS)
                } catch (e: InterruptedException) {
                    return
                }
            }
        }

        fun finish() {
            running = false
            interrupt()
        }

        companion object {
            const val POLL_MS = 50L
        }
    }
}
