package sunshine.jvm.suites

import android.app.Application
import java.io.File
import org.junit.Assert.assertTrue
import org.junit.AssumptionViolatedException
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TestWatcher
import org.junit.runner.Description
import org.junit.runner.RunWith
import org.robolectric.ParameterizedRobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import sunshine.app.platform.PlatformDecoder
import sunshine.harness.cases.CaseOutcome
import sunshine.harness.cases.CaseRunner
import sunshine.harness.cases.CasesPart
import sunshine.harness.cases.CasesRun
import sunshine.harness.cases.Json

/**
 * The suite `cases` on the JVM (design D2, D6.1): one test per case of Android and one per case
 * scenario, in that order, through the case runner with the app's calculations (`Calc`) and the
 * app's tile decoder (`PlatformDecoder`, decoded by Android's own libwebp under Robolectric's
 * native graphics). Each test adds its entry to the part `android/reports/cases.json`.
 *
 *   node android/scripts/run.mjs cases [--case <name>] [--failed]
 *
 * A case scenario takes its case's result from the part, so that a case runs once (STEPS.md 2.5).
 * Its parameters are strings only: Robolectric makes them outside its sandbox and the test inside.
 * Trust-critical (QA-8).
 */
@RunWith(ParameterizedRobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(application = Application::class)
class Cases(
    private val label: String,
    private val case: String,
    private val capability: String,
    private val scenario: String,
    private val commit: String
) {
    private val root = File(System.getProperty("sunshine.root") ?: error("sunshine.root is not set (android/build.gradle.kts sets it)"))

    private val test: CasesRun.Test =
        if (scenario.isEmpty()) CasesRun.Test.OfCase(case) else CasesRun.Test.OfScenario(capability, scenario, case)

    private val suite = CasesRun(root, CaseRunner(root, decoder = { PlatformDecoder() }), commit)

    private var outcome: CaseOutcome? = null

    /** Records the test framework's outcome, as a word of `docs/test-report.md` section 3, in the part. */
    @get:Rule
    val record =
        object : TestWatcher() {
            override fun succeeded(description: Description) = add("passed", null)

            override fun failed(e: Throwable, description: Description) = add("failed", e.message ?: e.toString())

            override fun skipped(e: AssumptionViolatedException, description: Description) = add("skipped", "skipped: ${e.message}")

            private fun add(result: String, why: String?) {
                val ran = outcome ?: CaseOutcome(case, emptyList(), "the test ended before its case ran: $why", 0)
                suite.record(test, ran, result, why)
            }
        }

    @Test
    fun theResultIsAsExpected() {
        val result = suite.outcome(test)
        outcome = result
        assertTrue(result.sentence(), result.passed)
    }

    companion object {
        /** Where the JVM keeps the selection once made: Robolectric's runner asks for the parameters again inside its sandbox, per test. */
        private const val SELECTION = "sunshine.cases.selection"

        /**
         * The selected tests (DX-2): `-Psunshine.case=<name>`, `-Psunshine.failed=true`, else every
         * case and case scenario. Made once per JVM and kept in a system property, which the sandbox
         * shares: the selection removes the previous part and `--failed` reads it, so a second
         * selection during the run would remove what this run has written.
         */
        @JvmStatic
        @ParameterizedRobolectricTestRunner.Parameters(name = "{0}")
        fun tests(): List<Array<String>> = synchronized(System.getProperties()) {
            System.getProperty(SELECTION)?.let { return decode(it) }
            val root = File(System.getProperty("sunshine.root") ?: error("sunshine.root is not set (android/build.gradle.kts sets it)"))
            val case = System.getProperty("sunshine.case")?.takeIf { it.isNotBlank() }
            val failed = System.getProperty("sunshine.failed") == "true"
            val commit = CasesPart.commit(root)
            val tests =
                CasesRun.selection(root, case, failed).map { test ->
                    when (test) {
                        is CasesRun.Test.OfCase -> listOf(test.label, test.case, "", "", commit)
                        is CasesRun.Test.OfScenario -> listOf(test.label, test.case, test.capability, test.name, commit)
                    }
                }
            val text = Json.write(tests)
            System.setProperty(SELECTION, text)
            decode(text)
        }

        private fun decode(text: String): List<Array<String>> = (Json.read(text) as List<*>).map {
            (it as List<*>).map { v -> v as String }.toTypedArray()
        }
    }
}
