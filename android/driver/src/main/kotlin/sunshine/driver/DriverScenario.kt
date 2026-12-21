package sunshine.driver

import android.os.Process
import android.os.SystemClock
import androidx.test.ext.junit.runners.AndroidJUnit4
import java.io.File
import org.junit.Assert.fail
import org.junit.Test
import org.junit.runner.RunWith
import sunshine.emulator.OnDevice
import sunshine.emulator.Status
import sunshine.harness.device.Device
import sunshine.harness.remote.AgentLink
import sunshine.harness.remote.RemoteAppSide
import sunshine.harness.remote.Rpc
import sunshine.harness.remote.SeamMethods
import sunshine.harness.remote.StartState
import sunshine.harness.remote.WorldServer
import sunshine.harness.report.Artifacts
import sunshine.harness.report.ReportPart
import sunshine.harness.run.AppEnded
import sunshine.harness.run.CompiledFile
import sunshine.harness.run.Json
import sunshine.harness.run.JsonObject
import sunshine.harness.run.Scenario
import sunshine.harness.run.ScenarioRun
import sunshine.harness.run.SelfTest
import sunshine.harness.run.Suites

/**
 * One scenario from the driver (change emulator-driver, step 3b.2): the instrumentation's one
 * test, in the driver's own process. It runs the scenario named by `sunshine.scenario64` from the
 * compiled file that the host pushed with the same [ScenarioRun] as the JVM, on [DriverDevice],
 * over [RemoteAppSide]: the app's user interface, T, the graph and the files through the agent's
 * Binder, the app's clock, servers, hook and storage through the seam to this process's world. It
 * sends the scenario's entry of the report part as `ScenarioOnDevice` does ([Status]).
 */
@RunWith(AndroidJUnit4::class)
class DriverScenario {
    @Test
    fun scenario() {
        val testStarted = SystemClock.elapsedRealtime()
        val root = OnDevice.root
        // The self-test runs on the stub (R11): its stage goes to the app's process with the start state.
        val selftest = OnDevice.arg("suite") == "selftest"
        val file = CompiledFile.read(if (selftest) CompiledFile.selftestFile(root) else CompiledFile.scenariosFile(root))
        if (OnDevice.arg("afterAll") == "true") return afterAll(root, file)
        val id = OnDevice.scenarioId() ?: return fail("no scenario: the instrumentation needs the argument sunshine.scenario64")
        val scenario = file.scenarios.firstOrNull { it.id == id } ?: return fail("$id is not in ${file.source}")
        val device = DriverDevice()
        val reports = OnDevice.reports(OnDevice.appContext)
        Status.send("started", linkedMapOf("id" to id, "slug" to Artifacts.slug(scenario), "reports" to reports?.absolutePath))

        // The agent of the process that runs now; each call goes to it, guarded by the step's limit and the process's death (R2).
        lateinit var run: ScenarioRun
        val agent =
            AgentLink(
                agent = { device.process.agent?.let { Rpc.over(it) } },
                deadlineNanos = { run.stepDeadlineNanos },
                stacks = { device.process.agent?.let { Rpc.call(it, SeamMethods.STACKS).getString(SeamMethods.VALUE) } },
                kill = {
                    device.process.expectEnd()
                    device.shell.run("am", "force-stop", WorldProvider.APP)
                },
                ended = {
                    try {
                        run.throwIfAppEnded()
                        null
                    } catch (e: AppEnded) {
                        e
                    }
                },
                endExpected = { device.process.endIsExpected }
            )
        var world: Rpc.Server? = null
        var server: WorldServer? = null
        val side =
            RemoteAppSide(
                agent,
                staysLocal = null,
                connectSeam = { served ->
                    served.platformKey = device::injectKey
                    served.permissionsAsked = device.location.asks::asked
                    served.opened = device.opened::opened
                    served.arrived = device.process::arrive
                    served.work = device.jobs::reported
                    server = served
                    world = Rpc.Server(served)
                },
                attached = { device.process.running },
                offlineStore = device.store,
                driverMotion = device.compass::motion,
                epoch = { device.process.number }
            )
        device.screen.probe = side.probe
        device.appStore = side.store
        device.radio.send = side::network
        run = ScenarioRun(scenario, device, side, Suites.registry(), root, reports)
        device.process.unexpectedEnd = { what -> run.uncaught("none", AppEnded.silently(what)) }
        // Steps 58 and 61 (L4): an end that the app's write asks for opens its window on the world's Binder thread.
        device.process.stepThread = Thread.currentThread()
        // Stage 4, L2 and L3: a start that no step expected fails the step; what an ended process had in the world goes.
        device.process.unexpectedStart = { what -> run.world.fault(what) }
        device.process.ended = {
            server?.processEnded()
            side.processChanged()
        }
        // Stage 5, L12: a phase that ends with a restart of the device leaves its checkpoint here;
        // the next phase (`sunshine.resume`) takes it up before the app's process can attach.
        val checkpoint = WorldProvider.checkpoint(OnDevice.appContext)
        val resumed = OnDevice.arg("resume") == "true"
        if (resumed) {
            if (!checkpoint.exists()) return fail("sunshine.resume: the driver holds no checkpoint ($checkpoint)")
            @Suppress("UNCHECKED_CAST")
            run.resume(JsonObject(Json.parse(checkpoint.readText()) as Map<String, Any?>, "the checkpoint"))
        } else {
            checkpoint.delete()
        }
        var next: Any? = null
        run.onRestart = { carried ->
            checkpoint.writeText(Json.write(carried))
            next = carried["next"]
        }
        WorldProvider.begin { attaching, number ->
            device.process.attached(attaching, number)
            val served = world ?: throw IllegalStateException("the app attached before the scenario's world was served")
            StartState.Answer.Run(
                served,
                StartState(
                    s = run.world.clock.s.nowMs(),
                    attach = number,
                    online = device.radio.online,
                    metered = device.radio.metered,
                    stage = if (selftest) scenario.tagValue("stage-") else null,
                    // Step 239 is judged in the app's process, between two frames; only the verdict crosses (O4).
                    judgeFrames = run.frames.shotsPerFrame
                )
            )
        }
        // From here the provider answers the app's attach with the run: the checkpoint has done its part.
        if (resumed) checkpoint.delete()
        val ready = SystemClock.elapsedRealtime()
        val outcome =
            try {
                run.run()
            } finally {
                WorldProvider.end()
            }
        if (outcome.restarted) {
            // The host restarts the device and starts the next phase (emulator-run.mjs, L12): step 219's loss of
            // power without the platform's shutdown, step 60's restart through it.
            val power = if (device.process.restartPending) "lost" else "kept"
            Status.send("phase", linkedMapOf("kind" to "reboot", "power" to power, "next" to next, "path" to checkpoint.absolutePath))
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
        val phases = linkedMapOf<String, Any?>("process" to testStarted - Process.getStartElapsedRealtime(), "setup" to ready - testStarted)
        phases.putAll(run.phasesMs)
        Status.send("phases", phases)
        if (selftest) {
            // The self-test's verdict, as `ScenarioOnDevice` sends it (step 4.8): the host judges by it.
            val verdict = SelfTest.verdict(scenario, outcome)
            Status.send("selftest", linkedMapOf("verdict" to verdict, "runId" to file.runId, "ran" to run.ranSteps.sorted()))
            verdict?.let { fail(it) }
        } else {
            outcome.failedStep?.let { fail("step ${it.index} `${it.text}`: ${it.message}") }
        }
    }

    /** The self-test's checks after the suite, as `ScenarioOnDevice` runs them, over the registry the driver's steps use. */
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
}
