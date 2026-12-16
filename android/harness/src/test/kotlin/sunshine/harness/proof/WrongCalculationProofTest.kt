package sunshine.harness.proof

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import sunshine.harness.cases.Calc
import sunshine.harness.cases.CaseEnv
import sunshine.harness.cases.CaseFile
import sunshine.harness.cases.CaseRunner
import sunshine.harness.cases.CaseTiles
import sunshine.harness.cases.CasesPart
import sunshine.harness.cases.Kind
import sunshine.harness.cases.SunPositionInput
import sunshine.harness.cases.SunPositionResult

/**
 * The harness proof of GEN-13 point 2, first part (design D6.1): a wrong calculation fails a case.
 * The case runner runs with a `Calc` whose sun position is right, and every sun-position case
 * passes; then with one whose azimuth is off by 0.5°, more than the case's 0.2°, and the case fails
 * with its four values: the field, the expected value, the computed value and the tolerance.
 */
class WrongCalculationProofTest {
    private val root = File(System.getProperty("sunshine.root") ?: error("sunshine.root is not set"))

    private val sunPositionCases = File(root, "spec/cases").listFiles()!!.filter { File(it, "case.toml").isFile }
        .filter { CaseFile.read(it).kind == Kind.SUN_POSITION }.map { it.name }.sorted()

    @Test
    fun aRightSunPositionPassesEverySunPositionCase() {
        assertEquals(7, sunPositionCases.size)
        val runner = CaseRunner(root, Calc(sunPosition = ReferenceSun::compute))
        for (name in sunPositionCases) {
            val outcome = runner.run(name)
            assertTrue(outcome.sentence(), outcome.passed)
        }
    }

    @Test
    fun aWrongSunPositionFailsTheCaseWithItsFourValues() {
        val wrong = Calc(sunPosition = { input, env ->
            val right = ReferenceSun.compute(input, env)
            SunPositionResult(right.azimuthDeg + 0.5, right.geometricElevationDeg, right.apparentElevationDeg, right.aboveHorizon)
        })
        val ref1 = CaseFile.read(File(root, "spec/cases/ref-1"))
        val right = ReferenceSun.compute(ref1.input as SunPositionInput, CaseEnv(ref1, CaseTiles.None(), null) { false })
        val outcome = CaseRunner(root, wrong).run("ref-1")
        assertFalse(outcome.passed)
        assertNull(outcome.message)
        assertEquals(1, outcome.values.size)
        val failure = outcome.values[0]
        assertEquals("azimuth_deg", failure.field)
        assertEquals(173.5, failure.expected)
        assertEquals(right.azimuthDeg + 0.5, failure.actual as Double, 1e-12)
        assertEquals(0.2, failure.tolerance)
        assertTrue(outcome.sentence(), outcome.sentence().contains("azimuth_deg: expected 173.5, actual ${failure.actual}, tolerance 0.2"))
        // The report part carries the same four values (docs/test-report.md section 2).
        val entry = CasesPart.caseEntry(outcome, "failed")
        assertEquals("failed", entry["result"])
        assertEquals(
            listOf(mapOf("field" to "azimuth_deg", "expected" to 173.5, "actual" to failure.actual, "tolerance" to 0.2)),
            entry["values"]
        )
    }
}
