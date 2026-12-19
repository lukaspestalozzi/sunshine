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
    val tree = Tree(this)
    val find = Find(this)
    val idle = Idle(this)
    private val advancer = Advance(this)

    /** The map's launches, returns and frames as steps 235 and 238 to 242 read them (package 13, `app/Frames.kt`). */
    val frames = Frames(this)

    /** The app's work in progress: the platform's pools and WorkManager's executor count here. */
    val busy = Busy()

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

    /**
     * The phase that this run is, from 1 (change `emulator-real-ends`): a real end of the app's
     * process ends a phase, and the next goes on from its checkpoint ([resumeFrom]).
     */
    var phase = 1
        private set

    /** The checkpoint that this run goes on from ([Carry]), or null for a run from the first step. */
    var resumeFrom: JsonObject? = null

    /**
     * Takes the checkpoint of a real end ([RealEnd]) before the platform ends the app's process:
     * the emulator's run writes it and tells the host. Null on the JVM, which ends no process.
     */
    var onRealEnd: ((Map<String, Any?>) -> Unit)? = null

    /** The real end that ended this phase, or null. */
    var phaseEnd: RealEnd.Kind? = null
        private set

    /** After the interrupted step's run again, the app returns to the front (D4). */
    private var returnPending = false

    private var startedNanos = 0L
    private var carriedMs = 0L

    /** The result of one run; [phaseEnd] when it ended a phase at a real end, not the scenario. */
    data class Outcome(
        val passed: Boolean,
        val durationMs: Long,
        val failedStep: FailedStep?,
        val artifacts: List<String>,
        val phaseEnd: RealEnd.Kind? = null
    )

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
        startedNanos = started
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
            val resume = resumeFrom
            var first = 0
            if (resume != null) {
                phase = resume.int("phase") + 1
                carriedMs = resume.long("elapsedMs")
                Carry.resume(this, resume)
                device.keptState(resume.stringOrNull("saved"))
                first = resume.int("next") - 1
                returnPending = resume.boolean("returnToFront")
            }
            phase("start")
            for (step in scenario.steps.drop(first)) {
                val stepStarted = System.nanoTime()
                failed = runStep(step)
                val key = "step ${step.number}"
                phasesMs[key] = (phasesMs[key] ?: 0L) + (System.nanoTime() - stepStarted) / 1_000_000
                if (failed != null || phaseEnd != null) break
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
        return Outcome(
            failed == null,
            carriedMs + (System.nanoTime() - started) / 1_000_000,
            failed,
            artifacts,
            phaseEnd.takeIf {
                failed ==
                    null
            }
        )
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
                if (returnPending) {
                    // D4: the user comes back from the system settings to the app that the platform ended.
                    returnPending = false
                    world.clock.s.refreshZone()
                    appCode { device.process.launch() }
                }
                waitIdle()
                if (context.settle && device.process.running) advance(SETTLE_MS)
                frames.stepEnded(step)
                checkEveryScenario()
                null
            } catch (e: RealEnd) {
                try {
                    endPhase(step, e)
                    null
                } catch (f: StepFailed) {
                    f.message
                }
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

    /**
     * A real end of the app's process during [step] (change `emulator-real-ends`, D1): the checks
     * of every scenario first, then the checkpoint to the host, then the platform's action. A
     * withdrawal ends the process there; the others end this phase.
     */
    private fun endPhase(step: CompiledStep, end: RealEnd) {
        val sink = onRealEnd ?: throw StepFailed("a real end of the app's process (${end.kind.word}) needs the emulator's run")
        throwIfAppEnded()
        val faults = world.takeFaults()
        if (faults.isNotEmpty()) throw StepFailed(faults.joinToString("; "))
        val elapsed = carriedMs + (System.nanoTime() - startedNanos) / 1_000_000
        sink(Carry.checkpoint(this, step, end, elapsed))
        end.act()
        if (end.kind == RealEnd.Kind.ENDED) {
            Thread.sleep(ENDED_MS)
            throw StepFailed("the platform did not end the app's process within ${ENDED_MS / 1000} s of its ${end.kind.word} end")
        }
        phaseEnd = end.kind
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
        appCode {
            compose.mainClock.advanceTimeBy(ms, ignoreFrameDuration = true)
            device.main.pass(ms)
        }
    }

    /** One frame of T without moving S (design D5.3: a motion runs on real time). */
    fun frame() {
        compose.mainClock.advanceTimeByFrame()
        device.main.pass(Advance.FRAME_MS)
    }

    /** Runs the app's code: whatever it throws ends the app (STEPS.md 4.7). */
    fun <T> appCode(block: () -> T): T = try {
        block()
    } catch (e: sunshine.harness.world.Servers.Yield) {
        throw e
    } catch (e: RealEnd) {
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

        /** How long a withdrawal waits for the platform to end the app's process (the probe: at once). */
        const val ENDED_MS = 10_000L
    }
}
