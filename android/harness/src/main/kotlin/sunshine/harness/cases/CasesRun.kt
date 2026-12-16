package sunshine.harness.cases

import java.io.File

/**
 * The suite `cases` (design D2, D6.1): one test per case of the platform and one per case scenario,
 * the selection of DX-2 (`--case`, `--failed`), and the part `cases`. The JVM's entry point
 * (`sunshine.jvm.suites.Cases`) runs one test per entry of [selection], in its order: the cases
 * first, then their scenarios, each of which takes its case's result from the part, so that a case
 * runs once (STEPS.md 2.5). The part on disk is the run's record: [selection] removes the previous
 * one, and every test adds its entry and writes the part again, so that an interrupted run leaves a
 * part that is visibly incomplete.
 */
class CasesRun(private val root: File, private val runner: CaseRunner, private val commit: String) {
    /** One test of the suite. */
    sealed interface Test {
        val label: String

        data class OfCase(val case: String) : Test {
            override val label get() = "case $case"
        }

        data class OfScenario(val capability: String, val name: String, val case: String) : Test {
            override val label get() = "$capability: $name"
        }
    }

    private val partFile = CasesPart.file(root)

    /** Runs the case of [test]; its result word comes from the test framework afterwards ([record]). */
    fun outcome(test: Test): CaseOutcome = when (test) {
        is Test.OfCase -> runner.run(test.case)

        is Test.OfScenario -> recordedCase(test.case)
            ?: runner.run(test.case).also { record(Test.OfCase(test.case), it, if (it.passed) "passed" else "failed", null) }
    }

    /** The case's entry in this run's part, as an outcome, or null when it has not run yet. */
    private fun recordedCase(name: String): CaseOutcome? {
        val entry = CasesPart.read(partFile)?.cases?.firstOrNull { it["name"] == name } ?: return null
        val values = (entry["values"] as? List<*>).orEmpty().map {
            val v = it as Map<*, *>
            ValueFailure(v["field"] as String, v["expected"], v["actual"], v["tolerance"])
        }
        val result = entry["result"] as String
        val message = entry["message"] as String? ?: if (result != "passed" && values.isEmpty()) "the case's result is $result" else null
        return CaseOutcome(name, values, message, (entry["durationMs"] as Number).toLong())
    }

    /**
     * Adds the entry of [test] to the part: [result] is the framework's outcome as a word of
     * `docs/test-report.md` section 3, [why] the failure's text when the case runner gave none.
     */
    @Synchronized
    fun record(test: Test, outcome: CaseOutcome, result: String, why: String?) {
        val previous = CasesPart.read(partFile)
        check(previous == null || previous.commit == commit) { "$partFile is of the commit ${previous?.commit}, this run of $commit" }
        val cases = LinkedHashMap<String, Map<String, Any?>>()
        val scenarios = LinkedHashMap<String, Map<String, Any?>>()
        previous?.cases?.forEach { cases[it["name"] as String] = it }
        previous?.scenarios?.forEach { scenarios["${it["capability"]}\u0000${it["name"]}"] = it }
        when (test) {
            is Test.OfCase -> cases[test.case] = CasesPart.caseEntry(outcome, result, why)

            is Test.OfScenario -> scenarios["${test.capability}\u0000${test.name}"] =
                CasesPart.scenarioEntry(
                    test.capability,
                    test.name,
                    result,
                    outcome.durationMs,
                    if (outcome.passed) why else outcome.sentence()
                )
        }
        CasesPart.write(partFile, CasesPart.part(commit, cases.values, scenarios.values))
    }

    companion object {
        /**
         * The suite's tests, in order: the selected cases, then their case scenarios. [case] selects
         * one case (`--case`), [failed] the cases that failed in the last part and their scenarios
         * (`--failed`). Removes the previous part, after [failed] has read it.
         */
        fun selection(root: File, case: String?, failed: Boolean): List<Test> {
            val catalog = CaseCatalog(root)
            val all = catalog.cases()
            val caseScenarios = catalog.caseScenarios()
            val chosen: List<String> = when {
                case != null -> {
                    require(case in all) { "no case $case of Android in spec/cases/ or spec/extra-cases/" }
                    listOf(case)
                }

                failed -> {
                    val last =
                        CasesPart.read(CasesPart.file(root))
                            ?: throw IllegalStateException(
                                "--failed: there is no last part ${CasesPart.file(root)} to take the failed cases from"
                            )
                    val names = last.cases.filter { it["result"] != "passed" }.map { it["name"] as String }.toMutableSet()
                    val scenarioCases = caseScenarios.associateBy({ "${it.capability}\u0000${it.name}" }, { it.case })
                    last.scenarios.filter {
                        it["result"] != "passed"
                    }.forEach { s -> scenarioCases["${s["capability"]}\u0000${s["name"]}"]?.let(names::add) }
                    val chosen = all.filter { it in names }
                    check(chosen.isNotEmpty()) { "--failed: the last part holds no failed case or case scenario: nothing to run again" }
                    chosen
                }

                else -> all
            }
            val scenarios = caseScenarios.filter { it.case in chosen }
            CasesPart.file(root).delete()
            return chosen.map { Test.OfCase(it) } + scenarios.map { Test.OfScenario(it.capability, it.name, it.case) }
        }
    }
}
