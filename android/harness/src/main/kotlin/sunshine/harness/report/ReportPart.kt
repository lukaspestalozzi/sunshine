package sunshine.harness.report

import java.io.File
import java.io.RandomAccessFile
import sunshine.harness.run.Json
import sunshine.harness.run.JsonObject
import sunshine.harness.run.ScenarioRun

/**
 * The report writer of the JVM's suites (docs/test-report.md, QA-3, design D6.2): one part, a file
 * in the shared format that names itself in `parts` and holds what its run ran. Trust-critical
 * (QA-8).
 *
 * - The capability and the name are the scenario's, as the generated feature file's `Feature:` and
 *   `Scenario:` lines give them (through `android/build/scenarios.json`); the commit is the one
 *   that `android/scripts/features.mjs` read with `git rev-parse HEAD` before the run.
 * - Only `passed` and `failed` are written: the runner runs every selected scenario once, to its
 *   end or its first failure, and has no skip, no retry and no expected failure. A failed scenario
 *   names its failing step (index from 1, text without its keyword, message) and its artifacts.
 * - The JVM's forks of one run (design D6.2) write one part together: each adds its entries under
 *   a file lock. A part left by an earlier run (another `runId` of the compile) is replaced, never
 *   merged with. An entry that one run writes twice is an error, never a second result.
 */
object ReportPart {
    /** One scenario's entry (docs/test-report.md 2). */
    data class Entry(
        val capability: String,
        val name: String,
        val passed: Boolean,
        val durationMs: Long,
        val failedStep: ScenarioRun.FailedStep?,
        val artifacts: List<String> = emptyList()
    ) {
        init {
            require(passed == (failedStep == null)) { "a failed entry names its failing step, a passed one none" }
        }

        val id: String get() = "$capability: $name"

        fun toJson(): Map<String, Any?> = linkedMapOf<String, Any?>(
            "capability" to capability,
            "name" to name,
            "result" to if (passed) "passed" else "failed",
            "durationMs" to durationMs
        ).apply {
            failedStep?.let { put("failedStep", linkedMapOf("index" to it.index, "text" to it.text, "message" to it.message)) }
            if (artifacts.isNotEmpty()) put("artifacts", artifacts)
        }
    }

    private val PART_NAME = Regex("^[a-z0-9._-]+$")
    private val COMMIT = Regex("^([0-9a-f]{40}|[0-9a-f]{64})$")

    /** The part file `<dir>/<part>.json`. */
    fun file(dir: File, part: String): File = File(dir, "$part.json")

    /**
     * Adds [entries] to the part [part] of the run [runId] in [dir], and returns the part's file.
     * Safe across the JVMs of one run.
     */
    fun add(dir: File, part: String, commit: String?, runId: String, entries: List<Entry>): File {
        require(PART_NAME.matches(part)) { "a part's name is lower-case letters, digits, '.', '_' and '-': \"$part\"" }
        require(commit != null && COMMIT.matches(commit)) {
            "the report needs the commit that was tested (git rev-parse HEAD); android/build/scenarios.json has \"$commit\""
        }
        dir.mkdirs()
        val target = file(dir, part)
        RandomAccessFile(File(dir, ".$part.lock"), "rw").use { lockFile ->
            lockFile.channel.lock().use {
                val marker = File(dir, ".$part.run")
                val sameRun = marker.isFile && marker.readText().trim() == runId
                val existing = LinkedHashMap<String, Map<String, Any?>>()
                if (sameRun && target.isFile) {
                    val o = JsonObject.of(Json.parse(target.readText()), target.path)
                    for (s in o.objects("scenarios")) existing["${s.string("capability")}: ${s.string("name")}"] = s.toMap()
                }
                for (entry in entries) {
                    check(entry.id !in existing) { "the run $runId wrote ${entry.id} twice into the part $part" }
                    existing[entry.id] = entry.toJson()
                }
                val scenarios = existing.values.sortedWith(compareBy({ it["capability"] as String }, { it["name"] as String }))
                val report = linkedMapOf(
                    "format" to 1,
                    "platform" to "android",
                    "commit" to commit,
                    "parts" to listOf(part),
                    "scenarios" to scenarios,
                    "cases" to emptyList<Any>()
                )
                val temp = File(dir, ".$part.json.tmp")
                temp.writeText(Json.write(report, 2) + "\n")
                if (!temp.renameTo(target)) {
                    target.delete()
                    check(temp.renameTo(target)) { "cannot write $target" }
                }
                marker.writeText(runId)
            }
        }
        return target
    }
}
