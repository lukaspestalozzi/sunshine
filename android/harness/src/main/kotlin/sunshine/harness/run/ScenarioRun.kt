package sunshine.harness.run

import java.io.File
import java.util.concurrent.ConcurrentLinkedQueue
import sunshine.harness.app.Frames
import sunshine.harness.device.Device
import sunshine.harness.device.EmulatorOnly
import sunshine.harness.device.NotYet
import sunshine.harness.remote.Rpc
import sunshine.harness.report.Artifacts
import sunshine.harness.side.AppProbe
import sunshine.harness.side.AppSide
import sunshine.harness.side.AppStore
import sunshine.harness.side.AppTime
import sunshine.harness.side.UiSource
import sunshine.harness.ui.Find
import sunshine.harness.ui.Tree
import sunshine.harness.ui.UiHost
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
 * The run reaches the app only through [device] and [side] (change emulator-driver, S2-D6): the
 * side builds the app's platform from the world whenever the app's process starts.
 */
class ScenarioRun(
    val scenario: Scenario,
    val device: Device,
    /** The app's process as the harness reads and drives it from inside. */
    val side: AppSide,
    private val registry: Registry,
    /** The repository's root: the pinned test data, and `android/reports/` for the artifacts. */
    private val root: File?,
    /** Where the artifacts of a failed scenario go; null keeps none. */
    private val artifactsDir: File? = root?.let { File(it, "android/reports") }
) : UiHost {
    val world = World(scenario, root)

    /** T and the app's part of idle (change emulator-driver, S2-D6). */
    val time: AppTime get() = side.time

    /** The app's user interface as the harness reads it (change emulator-driver, S2-D1). */
    override val ui: UiSource get() = side.ui

    override val density: Float get() = device.screen.density

    override val insets: Device.InsetsPx get() = device.screen.insets

    override fun shot(): android.graphics.Bitmap = device.screen.shot()

    override fun frameShot(): android.graphics.Bitmap = device.screen.frameShot()

    override fun overlayOpacityPercent(): Int {
        if (!device.process.running) throw StepFailed("the app is not running, so it has no `Overlay opacity`")
        return appCode { probe.overlayOpacityPercent() }
    }

    /** The app's graph, activity and application as the harness reads them (change emulator-driver, S2-D1). */
    val probe: AppProbe get() = side.probe

    /** The app's private files (change emulator-driver, S2-D1). */
    val store: AppStore get() = side.store
    val tree = Tree(this)
    val find = Find(this)
    val idle = Idle(this)
    private val advancer = Advance(this)

    /** The map's launches, returns and frames as steps 235 and 238 to 242 read them (package 13, `app/Frames.kt`). */
    val frames = Frames(this)

    private val uncaught = ConcurrentLinkedQueue<Pair<String, Throwable>>()

    /** What threads of the harness threw, from the driver (AppSide.appInThisProcess). */
    private val harnessFaults = ConcurrentLinkedQueue<Pair<String, Throwable>>()
    private val limitMs = Limits.stepMs(scenario)
    private var deadlineNanos = Long.MAX_VALUE

    /** When the current step's real-time limit ends (STEPS.md 5.5), as `System.nanoTime`: the driver's watchdog guards its calls with it. */
    val stepDeadlineNanos: Long get() = deadlineNanos

    /** The numbers of the steps whose definitions ran (for `selftest --complete`). */
    val ranSteps = HashSet<Int>()

    /** The step that runs now. */
    var current: CompiledStep? = null
        private set

    /** The result of one run; [restarted] when its phase ended with a restart of the device (stage 5, L12). */
    data class Outcome(
        val passed: Boolean,
        val durationMs: Long,
        val failedStep: FailedStep?,
        val artifacts: List<String>,
        val restarted: Boolean = false
    )

    /** The run's phase: 1, and one more after each restart of the device (change emulator-driver, stage 5, L12). */
    var phase = 1

    /** The checkpoint that this phase goes on from ([Carry]); null for a run from the first step. */
    var resumeFrom: JsonObject? = null
        private set

    /** This phase goes on from [checkpoint] ([Carry]): the world takes it up now, before the app can attach. */
    fun resume(checkpoint: JsonObject) {
        Carry.resume(this, checkpoint)
        resumeFrom = checkpoint
    }

    /** Where the checkpoint of a restart of the device goes; the driver writes it and ends the phase. */
    var onRestart: ((Map<String, Any?>) -> Unit)? = null

    /** The step that restarted the device has ended, and the phase with it. */
    private var restarted = false

    /** When this phase began, as `System.nanoTime`. */
    private var phaseStarted = 0L

    /** The real time of the scenario so far: its earlier phases' and this one's, in ms. */
    private fun elapsedMs(): Long = (resumeFrom?.long("elapsedMs") ?: 0L) + (System.nanoTime() - phaseStarted) / 1_000_000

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
        phaseStarted = started
        var mark = started
        // R12: the Binder calls of this scenario (none in-process and in the loopback, whose calls do not cross Binder).
        val calls = Rpc.transacts.get()
        val callNanos = Rpc.transactNanos.get()
        fun phase(name: String) {
            val now = System.nanoTime()
            phasesMs[name] = (now - mark) / 1_000_000
            mark = now
        }
        val previousHandler = Thread.getDefaultUncaughtExceptionHandler()
        // From the driver, a thread of this process that throws is the harness's (AppSide.appInThisProcess).
        Thread.setDefaultUncaughtExceptionHandler { thread, e ->
            if (side.appInThisProcess || e is AppEnded) uncaught.add(thread.name to e) else harnessFaults.add(thread.name to e)
        }
        var failed: FailedStep? = null
        var artifacts: List<String> = emptyList()
        val resume = resumeFrom
        // A resumed phase (L12) starts at the step after the restart: a failure before any step runs is reported there.
        val phaseSteps = scenario.steps.drop(resume?.int("next")?.minus(1) ?: 0)
        try {
            side.prepare(world) { thread, e -> uncaught(thread, e) }
            frames.start()
            if (resume != null) device.resume(world, Carry.device(resume).toMap()) else device.start(world)
            phase("start")
            for (step in phaseSteps) {
                val stepStarted = System.nanoTime()
                failed = runStep(step)
                val key = "step ${step.number}"
                phasesMs[key] = (phasesMs[key] ?: 0L) + (System.nanoTime() - stepStarted) / 1_000_000
                if (failed != null || restarted) break
            }
            phase("steps")
            if (failed != null) artifacts = keepArtifacts(failed)
        } catch (e: Throwable) {
            val at = current ?: phaseSteps.firstOrNull()
            failed = FailedStep(at?.index ?: 1, at?.text ?: "", "the harness failed: $e")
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
                if (restarted && failed == null) device.endPhase() else device.finish()
            } catch (e: Throwable) {
                if (failed ==
                    null
                ) {
                    failed =
                        FailedStep(scenario.steps.size, scenario.steps.lastOrNull()?.text ?: "", "the app could not be ended: $e")
                }
            }
            side.close()
            Thread.setDefaultUncaughtExceptionHandler(previousHandler)
            phase("finish")
            val made = Rpc.transacts.get() - calls
            if (made > 0) {
                phasesMs["rpc.calls"] = made
                phasesMs["rpc.ms"] = (Rpc.transactNanos.get() - callNanos) / 1_000_000
            }
        }
        return Outcome(failed == null, elapsedMs(), failed, artifacts, restarted && failed == null)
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
                try {
                    definition.body(context)
                    // Step 219: the cut ended the process on the world's thread and asked for the restart.
                    if (device.process.restartPending) throw DeviceRestarts()
                    waitIdle()
                } catch (e: DeviceRestarts) {
                    return restart(step)
                }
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

    /**
     * Steps 60 and 219 (L12): the device restarts after [step]. The checks of every scenario run as
     * after any step; the checkpoint goes to [onRestart], and the phase ends.
     */
    private fun restart(step: CompiledStep): FailedStep? {
        val message =
            try {
                throwIfAppEnded()
                val faults = world.takeFaults()
                if (faults.isNotEmpty()) throw StepFailed(faults.joinToString("; "))
                val sink = onRestart ?: throw StepFailed("the device restarts only on the driver, which runs the scenario in phases")
                sink(Carry.checkpoint(this, step, elapsedMs()))
                restarted = true
                null
            } catch (e: StepFailed) {
                e.message
            } catch (e: AppEnded) {
                e.message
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

    /** Throws [AppEnded] when the app's code threw on any thread; fails the step when a thread of the harness did. */
    fun throwIfAppEnded() {
        harnessFaults.poll()?.let { (thread, e) -> throw StepFailed("the harness failed on its thread $thread: $e") }
        val first = uncaught.poll() ?: return
        // One that the world received from the app's process is already as the app threw it (R10).
        throw first.second as? AppEnded ?: AppEnded(first.first, first.second)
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
    } catch (e: DeviceRestarts) {
        throw e
    } catch (e: Throwable) {
        // From the driver the app's code throws in the agent, which reports it as AppEnded; the end of the
        // app's process during the call is the app's too. Anything else failed in the harness (AppSide.appInThisProcess).
        if (!side.appInThisProcess && e !is Rpc.Ended) throw e
        throw AppEnded(Thread.currentThread().name, e)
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
