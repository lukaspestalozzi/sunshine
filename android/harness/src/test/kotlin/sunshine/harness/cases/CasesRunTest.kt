package sunshine.harness.cases

import java.io.File
import java.util.concurrent.atomic.AtomicInteger
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

/** The suite `cases`: its selection (DX-2), one run per case, and the part it writes (`docs/test-report.md`). */
class CasesRunTest {
    @get:Rule
    val temporary = TemporaryFolder()

    private val commit = "0123456789abcdef0123456789abcdef01234567"

    private fun scenariosOf(case: String) = CaseCatalog(TestRoot.dir).caseScenarios().filter { it.case == case }

    @Test
    fun theWholeSuiteIsEveryCaseThenEveryCaseScenario() {
        val root = CaseCatalogTest.linkedRoot(temporary)
        val tests = CasesRun.selection(root, case = null, failed = false)
        assertEquals(96 + 185, tests.size)
        assertEquals(TestRoot.approved.map { CasesRun.Test.OfCase(it) }, tests.take(96))
        assertTrue(tests.drop(96).all { it is CasesRun.Test.OfScenario })
        assertEquals("case ref-25", tests.first { it == CasesRun.Test.OfCase("ref-25") }.label)
        val scenario = tests.drop(96).first() as CasesRun.Test.OfScenario
        assertEquals("${scenario.capability}: ${scenario.name}", scenario.label)
        assertEquals(tests.size, tests.map { it.label }.toSet().size)
    }

    @Test
    fun oneCaseIsTheCaseAndItsScenarios() {
        val root = CaseCatalogTest.linkedRoot(temporary)
        val tests = CasesRun.selection(root, case = "ref-25", failed = false)
        val scenarios = scenariosOf("ref-25")
        assertTrue(scenarios.isNotEmpty())
        assertEquals(
            listOf(CasesRun.Test.OfCase("ref-25")) + scenarios.map {
                CasesRun.Test.OfScenario(it.capability, it.name, it.case)
            },
            tests
        )
        assertThrows(IllegalArgumentException::class.java) { CasesRun.selection(root, case = "ref-0", failed = false) }
    }

    @Test
    fun aCaseRunsOnceAndItsScenariosTakeItsResult() {
        val root = CaseCatalogTest.linkedRoot(temporary)
        val tests = CasesRun.selection(root, case = "ref-25", failed = false)
        val runs = AtomicInteger()
        val runner =
            CaseRunner(
                root,
                Calc(terrariumDecode = { _, _ ->
                    runs.incrementAndGet()
                    throw NoCalculation(Kind.TERRARIUM_DECODE)
                })
            )
        val run = CasesRun(root, runner, commit)
        for (test in tests) {
            val outcome = run.outcome(test)
            assertFalse(outcome.passed)
            assertEquals("no calculation for kind terrarium-decode", outcome.message)
            run.record(test, outcome, "failed", outcome.sentence())
        }
        assertEquals(1, runs.get())
        val part = CasesPart.read(CasesPart.file(root))!!
        assertEquals(commit, part.commit)
        assertEquals(1, part.cases.size)
        val case = part.cases[0]
        assertEquals("ref-25", case["name"])
        assertEquals("failed", case["result"])
        assertEquals("no calculation for kind terrarium-decode", case["message"])
        assertNull(case["values"])
        assertEquals(tests.size - 1, part.scenarios.size)
        for (s in part.scenarios) {
            assertEquals("failed", s["result"])
            val step = s["failedStep"] as Map<*, *>
            assertEquals(3L, step["index"])
            assertEquals("the result of the case is as expected", step["text"])
            assertTrue(step["message"] as String, (step["message"] as String).contains("no calculation for kind terrarium-decode"))
        }
        // A part of another commit is not added to.
        val other = CasesRun(root, runner, "f".repeat(40))
        assertThrows(IllegalStateException::class.java) { other.record(tests[0], other.outcome(tests[0]), "failed", null) }
    }

    @Test
    fun aScenarioWhoseCaseHasNotRunRunsAndRecordsIt() {
        val root = CaseCatalogTest.linkedRoot(temporary)
        val scenario = CasesRun.selection(root, case = "ref-25", failed = false).last()
        val run = CasesRun(root, CaseRunner(root, EchoCalc.calc()), commit)
        val outcome = run.outcome(scenario)
        assertTrue(outcome.sentence(), outcome.passed)
        val part = CasesPart.read(CasesPart.file(root))!!
        assertEquals(listOf("ref-25"), part.cases.map { it["name"] })
        assertEquals("passed", part.cases[0]["result"])
        assertTrue(part.scenarios.isEmpty())
    }

    @Test
    fun failedRunsAgainWhatFailedInTheLastPart() {
        val root = CaseCatalogTest.linkedRoot(temporary)
        assertThrows(IllegalStateException::class.java) { CasesRun.selection(root, case = null, failed = true) }
        // The last part: ref-1 failed, ref-2 passed but one of its scenarios was skipped, ref-25 passed.
        val outcome = { name: String -> CaseOutcome(name, emptyList(), null, 5) }
        val failedScenario = scenariosOf("ref-2").first()
        val cases = listOf(
            CasesPart.caseEntry(CaseOutcome("ref-1", listOf(ValueFailure("azimuth_deg", 173.5, 174.0, 0.2)), null, 5), "failed"),
            CasesPart.caseEntry(outcome("ref-2"), "passed"),
            CasesPart.caseEntry(outcome("ref-25"), "passed")
        )
        val scenarios = listOf(CasesPart.scenarioEntry(failedScenario.capability, failedScenario.name, "skipped", 0, "interrupted"))
        CasesPart.write(CasesPart.file(root), CasesPart.part(commit, cases, scenarios))
        val tests = CasesRun.selection(root, case = null, failed = true)
        val expected = listOf("ref-1", "ref-2")
        assertEquals(expected.map { CasesRun.Test.OfCase(it) }, tests.filterIsInstance<CasesRun.Test.OfCase>())
        assertEquals(
            expected.flatMap { c ->
                scenariosOf(c).map { it.name }
            }.sorted(),
            tests.filterIsInstance<CasesRun.Test.OfScenario>().map { it.name }.sorted()
        )
        // The selection removed the last part: this run writes its own.
        assertFalse(CasesPart.file(root).exists())
        // A last part without failures has nothing to run again.
        CasesPart.write(CasesPart.file(root), CasesPart.part(commit, cases.drop(1), emptyList()))
        assertThrows(IllegalStateException::class.java) { CasesRun.selection(root, case = null, failed = true) }
    }

    @Test
    fun theEntriesFollowTheReportFormat() {
        val failure = ValueFailure("azimuth_deg", 173.5, 174.0, 0.2)
        assertEquals(
            mapOf("name" to "ref-1", "result" to "failed", "durationMs" to 12L, "values" to listOf(failure.entry())),
            CasesPart.caseEntry(CaseOutcome("ref-1", listOf(failure), null, 12), "failed")
        )
        assertEquals(
            mapOf("name" to "ref-1", "result" to "passed", "durationMs" to 12L),
            CasesPart.caseEntry(CaseOutcome("ref-1", emptyList(), null, 12), "passed")
        )
        assertEquals(
            mapOf("name" to "ref-1", "result" to "failed", "durationMs" to 12L, "message" to "the test failed: java.lang.AssertionError"),
            CasesPart.caseEntry(CaseOutcome("ref-1", emptyList(), null, 12), "failed", "the test failed: java.lang.AssertionError")
        )
        assertEquals(
            mapOf("capability" to "sun-position", "name" to "n", "result" to "skipped", "durationMs" to 0L, "message" to "interrupted"),
            CasesPart.scenarioEntry("sun-position", "n", "skipped", 0, "interrupted")
        )
        val file = File(temporary.root, "reports/cases.json")
        CasesPart.write(
            file,
            CasesPart.part(commit, listOf(CasesPart.caseEntry(CaseOutcome("ref-1", listOf(failure), null, 12), "failed")), emptyList())
        )
        val json = Json.read(file.readText()) as Map<*, *>
        assertEquals(listOf("format", "platform", "commit", "parts", "scenarios", "cases"), json.keys.toList())
        assertEquals(1L, json["format"])
        assertEquals("android", json["platform"])
        assertEquals(listOf("cases"), json["parts"])
        assertFalse(File(temporary.root, "reports/cases.json.writing").exists())
        assertThrows(IllegalArgumentException::class.java) { CasesPart.part("HEAD", emptyList(), emptyList()) }
    }
}
