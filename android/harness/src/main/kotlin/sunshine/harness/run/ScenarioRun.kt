package sunshine.harness.run

import android.os.Handler
import android.os.Looper
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.work.Configuration
import java.io.File
import java.util.concurrent.ConcurrentLinkedQueue
import sunshine.app.platform.Busy
import sunshine.app.platform.Platform
import sunshine.app.platform.RealTasks
import sunshine.harness.app.FaultyStorage
import sunshine.harness.app.Frames
import sunshine.harness.app.HarnessApplication
import sunshine.harness.app.HarnessExecutor
import sunshine.harness.app.HarnessPlatform
import sunshine.harness.app.SimulatedHttp
import sunshine.harness.device.Device
import sunshine.harness.device.EmulatorOnly
import sunshine.harness.device.NotYet
import sunshine.harness.report.Artifacts
import sunshine.harness.side.AppProbe
import sunshine.harness.side.AppStore
import sunshine.harness.side.AppTime
import sunshine.harness.side.UiSource
import sunshine.harness.side.local.LocalAppProbe
import sunshine.harness.side.local.LocalAppStore
import sunshine.harness.side.local.LocalAppTime
import sunshine.harness.side.local.LocalUiSource
import sunshine.harness.ui.Find
import sunshine.harness.ui.Tree
import sunshine.harness.world.World

/**
 * One scenario's run (design D6.2): a new [World], the steps in order, the first failure ends it.
 *
 * After each step's action the run waits for idle (STEPS.md 5.2); a step with σ then advances S
 * by 1 s while the app runs (5.3). Then the checks of every scenario (4.7) run: a request to
 * another host, an uncaught exception of the app on any thread, a finding of the world (such as a
 * tile outside the scenario's sets), a step over its real-time limit (5.5). A step's failure is
 * its number, its text and the check's own sentence. A failed scenario keeps its artifacts
 * (DX-5). Nothing is ever retried (QA-3).
 *
 * The app's platform is built at the launch from the world: S, the world's servers, the app's
 * real pools counted by this run's [busy], WorkManager in its test mode on the harness's executor,
 * the device's connectivity, the faulty storage and the harness's hook.
 */
class ScenarioRun(
    val scenario: Scenario,
    val device: Device,
    val compose: ComposeTestRule,
    private val registry: Registry,
    /** The repository's root: the pinned test data, and `android/reports/` for the artifacts. */
    private val root: File?,
    /** Where the artifacts of a failed scenario go; null keeps none. */
    private val artifactsDir: File? = root?.let { File(it, "android/reports") }
) {
    val world = World(scenario, root)

    /** The app's work in progress: the platform's pools and WorkManager's executor count here. */
    val busy = Busy()

    /** T and the app's part of idle (change emulator-driver, S2-D6). */
    val time: AppTime = LocalAppTime(device, compose, busy)

    /** The app's user interface as the harness reads it (change emulator-driver, S2-D1). */
    val ui: UiSource = LocalUiSource(device, compose, time)

    /** The app's graph, activity and application as the harness reads them (change emulator-driver, S2-D1). */
    val probe: AppProbe = LocalAppProbe(device)

    /** The app's private files (change emulator-driver, S2-D1). */
    val store: AppStore = LocalAppStore(device)
    val tree = Tree(this)
    val find = Find(this)
    val idle = Idle(this)
    private val advancer = Advance(this)

    /** The map's launches, returns and frames as steps 235 and 238 to 242 read them (package 13, `app/Frames.kt`). */
    val frames = Frames(this)

    /** The platform, once the launch has built it. */
    var platform: HarnessPlatform? = null
        private set

    private var executor: HarnessExecutor? = null
    private val uncaught = ConcurrentLinkedQueue<Pair<String, Throwable>>()
    private val limitMs = Limits.stepMs(scenario)
    private var deadlineNanos = Long.MAX_VALUE

    /** The numbers of the steps whose definitions ran (for `selftest --complete`). */
    val ranSteps = HashSet<Int>()

    /** The step that runs now. */
    var current: CompiledStep? = null
        private set

    /** The result of one run. */
    data class Outcome(val passed: Boolean, val durationMs: Long, val failedStep: FailedStep?, val artifacts: List<String>)

    /** The failing step (docs/test-report.md 2): its position from 1, its text, why it failed. */
    data class FailedStep(val index: Int, val text: String, val message: String)

    /**
     * The milliseconds of the run's phases (`start`, `steps`, `finish`, and each step number's
     * own as `step <n>`), for the emulator's
     * measurement of its overhead a scenario (change `emulator-overhead`).
     */
    val phasesMs = LinkedHashMap<String, Long>()

    /** Runs the scenario to its end or its first failure. */
    fun run(): Outcome {
        val started = System.nanoTime()
        var mark = started
        fun phase(name: String) {
            val now = System.nanoTime()
            phasesMs[name] = (now - mark) / 1_000_000
            mark = now
        }
        val previousHandler = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { thread, e -> uncaught.add(thread.name to e) }
        var failed: FailedStep? = null
        var artifacts: List<String> = emptyList()
        try {
            device.process.app.platformFactory = { buildPlatform(it) }
            frames.start()
            device.start(world)
            phase("start")
            for (step in scenario.steps) {
                val stepStarted = System.nanoTime()
                failed = runStep(step)
                val key = "step ${step.number}"
                phasesMs[key] = (phasesMs[key] ?: 0L) + (System.nanoTime() - stepStarted) / 1_000_000
                if (failed != null) break
            }
            phase("steps")
            if (failed != null) artifacts = keepArtifacts(failed)
        } catch (e: Throwable) {
            failed = FailedStep(current?.index ?: 1, current?.text ?: scenario.steps.firstOrNull()?.text ?: "", "the harness failed: $e")
        } finally {
            current = null
            try {
                frames.close()
            } catch (e: Throwable) {
                if (failed == null) {
                    failed = FailedStep(scenario.steps.size, scenario.steps.lastOrNull()?.text ?: "", "the harness failed at the end: $e")
                }
            }
            try {
                device.finish()
            } catch (e: Throwable) {
                if (failed ==
                    null
                ) {
                    failed =
                        FailedStep(scenario.steps.size, scenario.steps.lastOrNull()?.text ?: "", "the app could not be ended: $e")
                }
            }
            platform?.close()
            executor?.shutdown()
            Thread.setDefaultUncaughtExceptionHandler(previousHandler)
            phase("finish")
        }
        return Outcome(failed == null, (System.nanoTime() - started) / 1_000_000, failed, artifacts)
    }

    private fun runStep(step: CompiledStep): FailedStep? {
        current = step
        deadlineNanos = System.nanoTime() + limitMs * 1_000_000
        val message =
            try {
                val definition = registry[step.number] ?: throw StepFailed("no definition yet (harness/steps/ of a package of wave 3)")
                if (definition.emulatorOnly && device.kind == Device.Kind.JVM) {
                    throw StepFailed("needs the emulator (STEPS.md 4.8), and the JVM run never runs it")
                }
                val context = StepContext(this, step)
                ranSteps.add(step.number)
                frames.stepStarted(step)
                definition.body(context)
                waitIdle()
                if (context.settle && device.process.running) advance(SETTLE_MS)
                frames.stepEnded(step)
                checkEveryScenario()
                null
            } catch (e: StepFailed) {
                e.message
            } catch (e: NotIdle) {
                e.message
            } catch (e: AppEnded) {
                e.message
            } catch (e: EmulatorOnly) {
                e.message
            } catch (e: NotYet) {
                e.message
            } catch (e: Params.BadParameter) {
                e.message
            } catch (e: Throwable) {
                "the step's definition failed: $e${e.stackTrace.firstOrNull()?.let { " at $it" } ?: ""}"
            }
        return message?.let { FailedStep(step.index, step.text, "step ${step.number}: $it") }
    }

    /** The checks of every scenario (STEPS.md 4.7) after a step. */
    private fun checkEveryScenario() {
        throwIfAppEnded()
        val faults = world.takeFaults()
        if (faults.isNotEmpty()) throw StepFailed(faults.joinToString("; "))
        val late = System.nanoTime() - deadlineNanos > 0
        if (late) throw NotIdle("the step took longer than its limit of ${limitMs / 1000} s of real time (STEPS.md 5.5)")
    }

    /** Throws [AppEnded] when the app's code threw on any thread. */
    fun throwIfAppEnded() {
        val first = uncaught.poll() ?: return
        throw AppEnded(first.first, first.second)
    }

    /** Records an exception that escaped the app's code on [thread]. */
    fun uncaught(thread: String, e: Throwable) {
        uncaught.add(thread to e)
    }

    /** Waits until the app is idle (STEPS.md 5.2), within the step's real-time limit. */
    fun waitIdle() = idle.waitFor(deadlineNanos, limitMs)

    /** Advances S by [ms] (STEPS.md 5.4). */
    fun advance(ms: Long) = advancer.to(world.clock.s.nowMs() + ms)

    /** Advances S to [targetMs] (STEPS.md 5.4). */
    fun advanceTo(targetMs: Long) = advancer.to(targetMs)

    /** Moves T, the toolkit's clock, by [ms] without moving S: Compose's main clock and the platform's own. */
    fun passT(ms: Long) {
        if (ms <= 0) return
        appCode { time.passT(ms) }
    }

    /** One frame of T without moving S (design D5.3: a motion runs on real time). */
    fun frame() = time.frame()

    /** Runs the app's code: whatever it throws ends the app (STEPS.md 4.7). */
    fun <T> appCode(block: () -> T): T = try {
        block()
    } catch (e: sunshine.harness.world.Servers.Yield) {
        throw e
    } catch (e: StepFailed) {
        throw e
    } catch (e: AppEnded) {
        throw e
    } catch (e: Throwable) {
        throw AppEnded(Thread.currentThread().name, e)
    }

    private fun buildPlatform(app: HarnessApplication): Platform {
        val main = Handler(Looper.getMainLooper())
        val tasks = RealTasks(Runtime.getRuntime().availableProcessors(), main, busy)
        val work = HarnessExecutor(busy, { thread, e -> uncaught(thread.name, e) })
        val configuration = Configuration.Builder().setExecutor(work).setTaskExecutor(work).build()
        val built =
            HarnessPlatform(
                app,
                clock = world.clock.s,
                tasks = tasks,
                http = SimulatedHttp(world),
                connectivity = device.radio.connectivity(app, tasks),
                storage = FaultyStorage(app, world),
                workConfiguration = configuration,
                hook = world.hook
            )
        platform = built
        executor = work
        return built
    }

    private fun keepArtifacts(failed: FailedStep): List<String> {
        val dir = artifactsDir ?: return emptyList()
        return try {
            Artifacts.keep(dir, scenario, this, failed)
        } catch (e: Throwable) {
            emptyList()
        }
    }

    companion object {
        /** The settle second σ (STEPS.md 5.3), in ms. */
        const val SETTLE_MS = 1_000L
    }
}
