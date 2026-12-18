package sunshine.harness.cases

import java.io.File
import java.util.concurrent.TimeUnit

/**
 * The report part `cases` (`docs/test-report.md` sections 2 and 6, design D6.1): every case that the
 * case runner ran and every case scenario that names it, with the same result. Written by the
 * platform's own test code, never by a shared tool. Trust-critical (QA-8): the report writer.
 *
 * Results are the words of `docs/test-report.md` section 3. A failed case names each failed value
 * (`values`) or says why in `message`; a failed case scenario names its third step, `the result of
 * the case is as expected`, as the failing one (`docs/test-report.md` section 2).
 */
object CasesPart {
    const val NAME = "cases"
    const val FORMAT = 1
    const val PLATFORM = "android"

    /** The step of a case scenario that fails with its case (STEPS.md 2.5, step 201). */
    const val RESULT_STEP = "the result of the case is as expected"
    const val RESULT_STEP_INDEX = 3

    private val COMMIT = Regex("^(?:[0-9a-f]{40}|[0-9a-f]{64})$")

    /** Where the part is written: `android/reports/cases.json` in the repository. */
    fun file(root: File) = File(root, "android/reports/cases.json")

    /** The commit that is tested: `git rev-parse HEAD` in [root]. */
    fun commit(root: File): String {
        val process = ProcessBuilder("git", "rev-parse", "HEAD").directory(root).redirectErrorStream(true).start()
        val text = process.inputStream.bufferedReader().readText().trim()
        check(process.waitFor(1, TimeUnit.MINUTES) && process.exitValue() == 0) { "git rev-parse HEAD failed in $root: $text" }
        check(COMMIT.matches(text)) { "git rev-parse HEAD gave \"$text\", no commit id" }
        return text
    }

    /** The entry of a case. [result] is the test framework's outcome as a word of section 3; [outcome] what the case runner found. */
    fun caseEntry(outcome: CaseOutcome, result: String, why: String? = null): Map<String, Any?> {
        val entry = linkedMapOf<String, Any?>("name" to outcome.name, "result" to result, "durationMs" to outcome.durationMs)
        val failedOrRetried = result == "failed" || result == "retried"
        if (failedOrRetried && outcome.values.isNotEmpty()) entry["values"] = outcome.values.map { it.entry() }
        // The framework's text stands in for the runner's when the case failed without a value, or did not run as written.
        val whyCounts = (failedOrRetried && outcome.values.isEmpty()) || result !in RAN
        val message = outcome.message ?: why?.takeIf { whyCounts }
        if (message != null) entry["message"] = message
        return entry
    }

    /** The entry of a case scenario, with its case's result; a failure names its third step. */
    fun scenarioEntry(capability: String, name: String, result: String, durationMs: Long, why: String?): Map<String, Any?> {
        val entry = linkedMapOf<String, Any?>("capability" to capability, "name" to name, "result" to result, "durationMs" to durationMs)
        if (result == "failed" || result == "retried") {
            entry["failedStep"] =
                linkedMapOf(
                    "index" to RESULT_STEP_INDEX,
                    "text" to RESULT_STEP,
                    "message" to (why?.takeIf { it.isNotBlank() } ?: "the case failed")
                )
        } else if (result !in RAN && why != null) {
            entry["message"] = why
        }
        return entry
    }

    /** The part's JSON object: the format of `docs/test-report.md` section 2, cases sorted by name, scenarios by capability and name. */
    fun part(commit: String, cases: Collection<Map<String, Any?>>, scenarios: Collection<Map<String, Any?>>): Map<String, Any?> {
        require(COMMIT.matches(commit)) { "no commit id: $commit" }
        val byScenario = compareBy<Map<String, Any?>>({ it["capability"] as String }, { it["name"] as String })
        return linkedMapOf(
            "format" to FORMAT,
            "platform" to PLATFORM,
            "commit" to commit,
            "parts" to listOf(NAME),
            "scenarios" to scenarios.sortedWith(byScenario),
            "cases" to cases.sortedBy { it["name"] as String }
        )
    }

    /** Writes the part whole: a temporary file, then a rename, so that a reader never sees half of it. */
    fun write(file: File, part: Map<String, Any?>) {
        val folder = file.absoluteFile.parentFile!!
        folder.mkdirs()
        val temporary = File(folder, "${file.name}.writing")
        temporary.writeText(Json.write(part, "  ") + "\n")
        check(temporary.renameTo(file) || (file.delete() && temporary.renameTo(file))) { "cannot write $file" }
    }

    /** A part read back: its commit and its entries, or null when there is no file. */
    class Read(val commit: String, val cases: List<Map<String, Any?>>, val scenarios: List<Map<String, Any?>>)

    fun read(file: File): Read? {
        if (!file.isFile) return null
        val json = Json.read(file.readText()) as? Map<*, *> ?: error("$file holds no JSON object")

        @Suppress("UNCHECKED_CAST")
        fun entries(key: String) = (json[key] as? List<*> ?: error("$file: no $key")).map { it as Map<String, Any?> }
        return Read(json["commit"] as String, entries("cases"), entries("scenarios"))
    }

    /** The results of a test that ran as written (`docs/test-report.md` section 3). */
    private val RAN = setOf("passed", "failed")
}
