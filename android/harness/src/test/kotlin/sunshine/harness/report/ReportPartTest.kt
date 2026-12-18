package sunshine.harness.report

import java.io.File
import java.nio.file.Files
import java.util.concurrent.TimeUnit
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import sunshine.harness.run.Json
import sunshine.harness.run.JsonObject
import sunshine.harness.run.ScenarioRun

/**
 * The report writer against the shared tools (docs/test-report.md 2, 4, 5): its parts merge with
 * `merge-reports.mjs`, and `report-check.mjs` accepts the merged parts of a run whose tests all
 * ran (0), and says "complete, but red" (3) when one failed. The Android scenarios and cases come
 * from the check's own listing; the cases' part, which package 03's runner writes, is written by
 * hand here.
 */
class ReportPartTest {
    /** The repository: Gradle runs a module's tests in the module's folder, android/harness. */
    private val root: File = File(System.getProperty("user.dir")).canonicalFile.parentFile.parentFile

    private fun run(vararg command: String): Pair<Int, String> {
        val process = ProcessBuilder(*command).directory(root).redirectErrorStream(true).start()
        val output = process.inputStream.readBytes().toString(Charsets.UTF_8)
        check(process.waitFor(120, TimeUnit.SECONDS)) { "${command.joinToString(" ")} did not end" }
        return process.exitValue() to output
    }

    private class Expected(val scenarios: List<JsonObject>, val cases: List<String>)

    private fun expected(): Expected {
        val lib = File(root, "tools/checks/lib/expected.mjs").toURI()
        val script = "import { expectedEntries } from '$lib'; const e = expectedEntries(process.argv[1], 'android'); " +
            "console.log(JSON.stringify({ scenarios: e.scenarios.map((s) => ({ capability: s.capability, name: s.name, first: s.steps[0].text })), cases: e.cases }));"
        val (code, output) = run("node", "--input-type=module", "-e", script, root.path)
        assertEquals(output, 0, code)
        val o = JsonObject.of(Json.parse(output), "expected")
        return Expected(o.objects("scenarios"), o.list("cases").map { it as String })
    }

    private fun casesPart(dir: File, commit: String, cases: List<String>): File = File(dir, "cases.json").apply {
        writeText(
            Json.write(
                linkedMapOf(
                    "format" to 1,
                    "platform" to "android",
                    "commit" to commit,
                    "parts" to listOf("cases"),
                    "scenarios" to emptyList<Any>(),
                    "cases" to cases.map { linkedMapOf("name" to it, "result" to "passed", "durationMs" to 1) }
                ),
                2
            )
        )
    }

    @Test
    fun thePartsOfARunWhoseTestsAllRanAreACompleteReport() {
        val commit = run("git", "rev-parse", "HEAD").second.trim()
        val expected = expected()
        assertTrue("the listing holds Android scenarios", expected.scenarios.size > 100)
        val dir = Files.createTempDirectory("report-part").toFile()
        try {
            val halves = expected.scenarios.withIndex().partition { it.index % 2 == 0 }
            for ((part, half) in listOf("shard-1" to halves.first, "shard-2" to halves.second)) {
                // In two calls, as two JVMs of one run add their entries.
                for (chunk in half.map { it.value }.chunked(half.size / 2 + 1)) {
                    ReportPart.add(
                        dir,
                        part,
                        commit,
                        "run-1",
                        chunk.map {
                            ReportPart.Entry(it.string("capability"), it.string("name"), true, 1500, null)
                        }
                    )
                }
            }
            casesPart(dir, commit, expected.cases)
            val merged = File(dir, "report.json")
            val parts = listOf("shard-1", "shard-2", "cases").map { File(dir, "$it.json").path }
            val (mergeCode, mergeOut) = run("node", "tools/checks/merge-reports.mjs", "--out", merged.path, *parts.toTypedArray())
            assertEquals(mergeOut, 0, mergeCode)
            val (checkCode, checkOut) = run(
                "node",
                "tools/checks/report-check.mjs",
                "--platform",
                "android",
                "--report",
                merged.path,
                "--commit",
                commit
            )
            assertEquals(checkOut, 0, checkCode)

            // One failed scenario: complete, but red.
            val first = expected.scenarios.first()
            File(dir, ".shard-1.run").delete()
            val failed = ScenarioRun.FailedStep(1, first.string("first"), "found something else")
            ReportPart.add(
                dir,
                "shard-1",
                commit,
                "run-2",
                halves.first.map {
                    val s = it.value
                    if (s ===
                        first
                    ) {
                        ReportPart.Entry(s.string("capability"), s.string("name"), false, 900, failed)
                    } else {
                        ReportPart.Entry(s.string("capability"), s.string("name"), true, 1500, null)
                    }
                }
            )
            merged.delete()
            assertEquals(0, run("node", "tools/checks/merge-reports.mjs", "--out", merged.path, *parts.toTypedArray()).first)
            val (redCode, redOut) = run(
                "node",
                "tools/checks/report-check.mjs",
                "--platform",
                "android",
                "--report",
                merged.path,
                "--commit",
                commit
            )
            assertEquals(redOut, 3, redCode)
        } finally {
            dir.deleteRecursively()
        }
    }

    @Test
    fun aRunReplacesTheEarlierRunsPartAndNeverWritesAnEntryTwice() {
        val dir = Files.createTempDirectory("report-part").toFile()
        val commit = "0".repeat(40)
        try {
            val a = ReportPart.Entry("cap", "A", true, 1, null)
            val b = ReportPart.Entry("cap", "B", true, 1, null)
            ReportPart.add(dir, "jvm", commit, "run-1", listOf(a))
            ReportPart.add(dir, "jvm", commit, "run-1", listOf(b))
            val part = File(dir, "jvm.json")
            assertEquals(listOf("A", "B"), JsonObject.of(Json.parse(part.readText()), "jvm").objects("scenarios").map { it.string("name") })
            assertThrows(IllegalStateException::class.java) { ReportPart.add(dir, "jvm", commit, "run-1", listOf(a)) }
            ReportPart.add(dir, "jvm", commit, "run-2", listOf(b))
            assertEquals(listOf("B"), JsonObject.of(Json.parse(part.readText()), "jvm").objects("scenarios").map { it.string("name") })
            assertThrows(IllegalArgumentException::class.java) { ReportPart.add(dir, "jvm", "HEAD", "run-3", listOf(a)) }
            assertThrows(IllegalArgumentException::class.java) { ReportPart.add(dir, "Shard 1", commit, "run-3", listOf(a)) }
            assertThrows(IllegalArgumentException::class.java) { ReportPart.Entry("cap", "C", false, 1, null) }
        } finally {
            dir.deleteRecursively()
        }
    }
}
