package sunshine.harness.run

import androidx.compose.ui.test.junit4.ComposeTestRule
import java.io.File
import sunshine.harness.device.Device
import sunshine.harness.report.ReportPart

/**
 * The suites of the JVM and the emulator (design D2, D6.2): which compiled scenarios a suite holds,
 * which of them a run selects (DX-2), and one scenario's run with its entry in the suite's part.
 * The suites' classes (`sunshine.jvm.suites.*`) are thin: each test is one scenario, run here.
 * Trust-critical (QA-8): it decides what a suite runs and writes.
 */
object Suites {
    /** A suite and its part's name (docs/test-report.md 4; a shard adds `-shard-<n>`). */
    enum class Kind(val part: String) {
        /** Every JVM scenario that is no case, no timing scenario and not `@emulator`. */
        SCENARIOS("jvm"),

        /** The timing scenarios (`@timing`), serially. */
        TIMING("jvm-timing"),

        /** The self-test's scenarios against the stub. */
        SELFTEST("selftest")
    }

    /** The repository's root (the system property `sunshine.root`, which the build sets). */
    val root: File by lazy {
        File(System.getProperty("sunshine.root") ?: throw IllegalStateException("the system property sunshine.root names the repository"))
    }

    /** Where the parts and the artifacts go. */
    val reports: File get() = File(root, "android/reports")

    private val files = HashMap<Kind, CompiledFile>()

    /** The compiled file of a suite: `scenarios.json`, or `selftest.json` for the self-test. */
    fun file(kind: Kind): CompiledFile = synchronized(files) {
        files.getOrPut(kind) {
            CompiledFile.read(if (kind == Kind.SELFTEST) CompiledFile.selftestFile(root) else CompiledFile.scenariosFile(root))
        }
    }

    /** Whether [scenario] belongs to the suite [kind] on the JVM. */
    fun holds(kind: Kind, scenario: Scenario): Boolean = when (kind) {
        Kind.SCENARIOS -> !scenario.emulator && !scenario.isCase && !scenario.timing
        Kind.TIMING -> !scenario.emulator && !scenario.isCase && scenario.timing
        Kind.SELFTEST -> !scenario.emulator
    }

    /** The scenarios of the suite that this run selects, in the compiled order. */
    fun selected(kind: Kind): List<Scenario> {
        val selection = Selection.fromSystem()
        val failed = if (selection.failed) {
            Selection.lastFailed(root) {
                it == kind.part || it.startsWith("${kind.part}-shard-")
            }
        } else {
            emptySet()
        }
        return selection.apply(file(kind).scenarios.filter { holds(kind, it) }, failed)
    }

    /** The parameters of one of [parts] test classes of a suite: the ids of every [parts]-th selected scenario. */
    fun parameters(kind: Kind, part: Int = 1, parts: Int = 1): List<Array<Any>> =
        selected(kind).filterIndexed { i, _ -> i % parts == part - 1 }.map { arrayOf<Any>(it.id) }

    /** The part's name of this run. */
    fun partName(kind: Kind): String = if (kind == Kind.SELFTEST) kind.part else Selection.fromSystem().partName(kind.part)

    private var registry: Registry? = null

    /** The step definitions, loaded once. */
    fun registry(): Registry = synchronized(this) { registry ?: Registry.load().also { registry = it } }

    /**
     * Runs the scenario [id] of the suite [kind] on [device] and adds its entry to the suite's part.
     * [prepare] runs after the world exists and before the first step (the self-test's stub).
     */
    fun run(kind: Kind, id: String, device: Device, compose: ComposeTestRule, prepare: (ScenarioRun) -> Unit = {}): ScenarioRun.Outcome {
        val file = file(kind)
        val scenario =
            file.scenarios.firstOrNull { it.id == id } ?: throw IllegalStateException("$id is not in the compiled ${kind.name.lowercase()}")
        val run = ScenarioRun(scenario, device, compose, registry(), root)
        prepare(run)
        val outcome = run.run()
        ReportPart.add(
            reports,
            partName(kind),
            file.commit,
            file.runId,
            listOf(
                ReportPart.Entry(
                    scenario.capability,
                    scenario.name,
                    outcome.passed,
                    outcome.durationMs,
                    outcome.failedStep,
                    outcome.artifacts
                )
            )
        )
        if (kind == Kind.SELFTEST) SelfTest.recordRan(reports, file.runId, run.ranSteps)
        return outcome
    }
}
