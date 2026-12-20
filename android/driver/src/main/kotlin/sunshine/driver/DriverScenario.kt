package sunshine.driver

import android.os.Process
import android.os.SystemClock
import androidx.test.ext.junit.runners.AndroidJUnit4
import org.junit.Assert.fail
import org.junit.Test
import org.junit.runner.RunWith
import sunshine.emulator.OnDevice
import sunshine.emulator.Status
import sunshine.harness.remote.RemoteAppSide
import sunshine.harness.remote.Rpc
import sunshine.harness.remote.StartState
import sunshine.harness.report.Artifacts
import sunshine.harness.report.ReportPart
import sunshine.harness.run.CompiledFile
import sunshine.harness.run.ScenarioRun
import sunshine.harness.run.StepFailed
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
        val file = CompiledFile.read(CompiledFile.scenariosFile(root))
        val id = OnDevice.scenarioId() ?: return fail("no scenario: the instrumentation needs the argument sunshine.scenario64")
        val scenario = file.scenarios.firstOrNull { it.id == id } ?: return fail("$id is not in ${file.source}")
        val device = DriverDevice()
        val reports = OnDevice.reports(OnDevice.appContext)
        Status.send("started", linkedMapOf("id" to id, "slug" to Artifacts.slug(scenario), "reports" to reports?.absolutePath))

        // The agent of the process that runs now; each call goes to it (one process at a time in 3b.2).
        val agent = Rpc.Endpoint { method, args ->
            val binder = device.process.agent ?: throw StepFailed("the app is not running, so the harness cannot read it")
            Rpc.over(binder).call(method, args)
        }
        var world: Rpc.Server? = null
        val side =
            RemoteAppSide(agent, staysLocal = null, connectSeam = { server ->
                server.platformKey = device::injectKey
                world = Rpc.Server(server)
            }, attached = { device.process.running })
        device.screen.probe = side.probe
        val run = ScenarioRun(scenario, device, side, Suites.registry(), root, reports)
        WorldProvider.begin { attaching, number ->
            device.process.attached(attaching)
            val served = world ?: throw IllegalStateException("the app attached before the scenario's world was served")
            StartState.Answer.Run(
                served,
                StartState(
                    s = run.world.clock.s.nowMs(),
                    attach = number,
                    online = device.radio.online,
                    metered = device.radio.metered,
                    stage = null
                )
            )
        }
        val ready = SystemClock.elapsedRealtime()
        val outcome =
            try {
                run.run()
            } finally {
                WorldProvider.end()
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
        outcome.failedStep?.let { fail("step ${it.index} `${it.text}`: ${it.message}") }
    }
}
