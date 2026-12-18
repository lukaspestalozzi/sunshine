package sunshine.harness.proof

import java.io.File
import java.util.concurrent.TimeUnit
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import sunshine.harness.cases.CaseCatalog
import sunshine.harness.cases.CaseOutcome
import sunshine.harness.cases.CasesPart
import sunshine.harness.cases.ValueFailure

/**
 * The harness proof of GEN-13 point 2, second part (design D6.1): a scenario missing from a report
 * fails the report check. The part `cases` is built by the case runner's own report writer
 * ([CasesPart]) with every case and case scenario of Android, and the shared check
 * (`tools/checks/report-check.mjs --only cases`) finds it complete; with one scenario removed it
 * exits 1 and names the scenario; with one case removed likewise; with a failed case it is complete
 * but red (3).
 */
class MissingScenarioProofTest {
    @get:Rule
    val temporary = TemporaryFolder()

    private val root = File(System.getProperty("sunshine.root") ?: error("sunshine.root is not set"))
    private val commit = "0123456789abcdef0123456789abcdef01234567"
    private val catalog = CaseCatalog(root)
    private val cases = catalog.cases()
    private val scenarios = catalog.caseScenarios()

    private class Check(val exit: Int, val output: String)

    /** Runs the shared report check on [part], as CI's job does, against [commit]. */
    private fun check(part: Map<String, Any?>): Check {
        val file = File(temporary.root, "cases.json")
        CasesPart.write(file, part)
        val command = listOf(
            CaseCatalog.node(), "tools/checks/report-check.mjs", "--platform", "android", "--report", file.absolutePath,
            "--only", "cases", "--commit", commit, "--root", root.absolutePath
        )
        val out = File(temporary.root, "report-check.txt")
        val process = ProcessBuilder(command).directory(root).redirectErrorStream(true).redirectOutput(out).start()
        assertTrue("report-check did not end within 2 min", process.waitFor(2, TimeUnit.MINUTES))
        return Check(process.exitValue(), out.readText())
    }

    private fun caseEntries(failed: String? = null) = cases.map { name ->
        if (name == failed) {
            CasesPart.caseEntry(CaseOutcome(name, listOf(ValueFailure("azimuth_deg", 173.5, 174.0, 0.2)), null, 3), "failed")
        } else {
            CasesPart.caseEntry(CaseOutcome(name, emptyList(), null, 3), "passed")
        }
    }

    private fun scenarioEntries(failedCase: String? = null) = scenarios.map {
        val failed = it.case == failedCase
        CasesPart.scenarioEntry(
            it.capability,
            it.name,
            if (failed) "failed" else "passed",
            3,
            if (failed) "ref-1 failed: azimuth_deg" else null
        )
    }

    @Test
    fun theFullPartIsComplete() {
        assertEquals(96, cases.size)
        assertEquals(185, scenarios.size)
        val result = check(CasesPart.part(commit, caseEntries(), scenarioEntries()))
        assertEquals(result.output, 0, result.exit)
    }

    @Test
    fun aPartWithOneScenarioRemovedFailsTheReportCheck() {
        val removed = scenarios[scenarios.size / 2]
        val entries = scenarioEntries().filterNot { it["capability"] == removed.capability && it["name"] == removed.name }
        assertEquals(scenarios.size - 1, entries.size)
        val result = check(CasesPart.part(commit, caseEntries(), entries))
        assertEquals(result.output, 1, result.exit)
        assertTrue(result.output, result.output.contains("[missing-scenario]"))
        assertTrue(result.output, result.output.contains(removed.name))
    }

    @Test
    fun aPartWithOneCaseRemovedFailsTheReportCheck() {
        val result = check(CasesPart.part(commit, caseEntries().filterNot { it["name"] == "ref-25" }, scenarioEntries()))
        assertEquals(result.output, 1, result.exit)
        assertTrue(result.output, result.output.contains("ref-25"))
    }

    @Test
    fun aFailedCaseMakesTheCompletePartRed() {
        val result = check(CasesPart.part(commit, caseEntries(failed = "ref-1"), scenarioEntries(failedCase = "ref-1")))
        assertEquals(result.output, 3, result.exit)
    }
}
