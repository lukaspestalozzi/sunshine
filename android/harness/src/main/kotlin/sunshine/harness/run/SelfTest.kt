package sunshine.harness.run

import java.io.File
import java.io.RandomAccessFile
import sunshine.harness.device.Device
import sunshine.harness.report.ReportPart

/**
 * The self-test (design D6.2, GEN-13): hand-written scenarios against the stub, each passing, or
 * tagged `@fails-at-<n>` and failing at exactly that step with the expected sentence (the comment
 * `# fails with: <text>` above it). After the suite:
 *
 * - every `@fails-at-<n>` scenario's entry in the part names step n with its text (the failing
 *   step's name in the report part);
 * - the definitions that use a member of `Device` that only the emulator has are exactly the
 *   steps of STEPS.md 4.8's list among those registered;
 * - with `--complete`: every Android step has a definition and ran at least once, on the JVM
 *   all but the emulator's steps.
 *
 * Trust-critical (QA-8): it decides whether the harness is trusted.
 */
object SelfTest {
    /** Null when [outcome] is what [scenario] expects, else what differs. */
    fun verdict(scenario: Scenario, outcome: ScenarioRun.Outcome): String? {
        val failsAt = scenario.tagValue("fails-at-")?.toIntOrNull()
        val failed = outcome.failedStep
        if (failsAt == null) return failed?.let { "expected to pass, failed at step ${it.index} `${it.text}`: ${it.message}" }
        if (failed == null) return "expected to fail at step $failsAt, passed"
        if (failed.index !=
            failsAt
        ) {
            return "expected to fail at step $failsAt, failed at step ${failed.index} `${failed.text}`: ${failed.message}"
        }
        val expected = scenario.failsWith
        if (expected != null && !failed.message.contains(expected)) {
            return "failed at step $failsAt with \"${failed.message}\", expected a sentence with \"$expected\""
        }
        return null
    }

    /** Adds the step numbers that ran in one scenario to the run's record (`android/reports/.selftest.steps`). */
    fun recordRan(reports: File, runId: String, ran: Set<Int>) {
        reports.mkdirs()
        val file = File(reports, ".selftest.steps")
        RandomAccessFile(File(reports, ".selftest.steps.lock"), "rw").use { lock ->
            lock.channel.lock().use {
                val lines = if (file.isFile) file.readLines() else emptyList()
                val before = if (lines.firstOrNull() ==
                    runId
                ) {
                    lines.drop(1).flatMap { l -> l.split(' ').mapNotNull { it.toIntOrNull() } }
                } else {
                    emptyList()
                }
                file.writeText("$runId\n${(before + ran).toSortedSet().joinToString(" ")}\n")
            }
        }
    }

    /** The step numbers that ran in this run's self-test so far. */
    fun ran(reports: File, runId: String): Set<Int> {
        val file = File(reports, ".selftest.steps")
        if (!file.isFile) return emptySet()
        val lines = file.readLines()
        if (lines.firstOrNull() != runId) return emptySet()
        return lines.drop(1).flatMap { l -> l.split(' ').mapNotNull { it.toIntOrNull() } }.toSet()
    }

    /**
     * The checks after the suite; returns every problem found. [complete] adds the completeness of
     * `--complete`; [kind] says which steps the run can reach.
     */
    fun afterAll(
        file: CompiledFile,
        registry: Registry,
        reports: File,
        kind: Device.Kind,
        complete: Boolean,
        selected: List<Scenario>
    ): List<String> {
        val problems = ArrayList<String>()
        // The failing step's name in the report part.
        val part = ReportPart.file(reports, Suites.Kind.SELFTEST.part)
        val entries =
            if (part.isFile) {
                JsonObject.of(Json.parse(part.readText()), part.path).objects("scenarios").associateBy {
                    "${it.string("capability")}: ${it.string("name")}"
                }
            } else {
                emptyMap()
            }
        for (scenario in selected) {
            val entry = entries[scenario.id]
            if (entry == null) {
                problems.add("${scenario.id}: no entry in the part ${part.name}")
                continue
            }
            val failsAt = scenario.tagValue("fails-at-")?.toIntOrNull() ?: continue
            val failedStep = if (entry.has("failedStep")) entry.obj("failedStep") else null
            val step = scenario.steps.getOrNull(failsAt - 1)
            if (failedStep == null || failedStep.int("index") != failsAt || failedStep.string("text") != step?.text) {
                problems.add(
                    "${scenario.id}: the part names ${failedStep?.let {
                        "step ${it.int("index")} `${it.string("text")}`"
                    } ?: "no failing step"}, expected step $failsAt `${step?.text}`"
                )
            }
        }
        // The emulator's steps (STEPS.md 4.8) are exactly the definitions that need the emulator.
        for ((number, definition) in registry.all) {
            val vocabulary = file.androidSteps[number]
            if (vocabulary == null) {
                problems.add("step $number has a definition (${definition.file}) but is no Android step of the vocabulary")
                continue
            }
            if (vocabulary.needsEmulator != definition.emulatorOnly) {
                problems.add(
                    "step $number: STEPS.md 4.8 says it ${if (vocabulary.needsEmulator) "needs" else "does not need"} the emulator, " +
                        "its definition (${definition.file}) ${if (definition.emulatorOnly) "is" else "is not"} marked emulator-only"
                )
            }
        }
        if (complete) {
            val ran = ran(reports, file.runId)
            for ((number, step) in file.androidSteps) {
                if (registry[number] == null) {
                    problems.add("step $number `${step.pattern}` has no definition")
                    continue
                }
                val reachable = kind == Device.Kind.EMULATOR || !step.needsEmulator
                if (reachable && number !in ran) problems.add("step $number `${step.pattern}` ran in no self-test scenario")
            }
        }
        return problems
    }
}
