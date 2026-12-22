package sunshine.emulator

import androidx.test.ext.junit.runners.AndroidJUnit4
import java.io.File
import org.junit.Assert.fail
import org.junit.Test
import org.junit.runner.RunWith
import sunshine.app.platform.PlatformDecoder
import sunshine.harness.cases.CaseCatalog
import sunshine.harness.cases.CaseOutcome
import sunshine.harness.cases.CaseRunner
import sunshine.harness.cases.CasesPart
import sunshine.harness.cases.Json

/**
 * The cases on the emulator (design D6.1, D7: a part of the job `android-timing`): the same case
 * runner as the JVM's suite `Cases`, with the app's calculations and the app's tile decoder, on
 * ART and the platform's own libwebp, over the files that the host pushed to `sunshine.root`
 * (`spec/cases/`, `spec/extra-cases/`, `spec/testdata/`). It proves the decoder and the arithmetic
 * on a device as on the JVM (`spec/notes.md`; spike S3 could only show the JVM).
 *
 * One instrumentation for all cases: a case is a pure calculation and leaves no state behind.
 * Each case's entry, and the entry of each case scenario that names it with the case's result
 * (STEPS.md 2.5), goes to the host as an instrumentation status; the host joins them into the part
 * `device-cases`, which the report check holds complete with `--only cases`. It is a check of CI,
 * not a part of the platform's report (D6.1). The case scenarios come from the listing that the
 * host pushed (`android/build/case-scenarios.json`, `tools/spec/list.mjs --kind case`): the device
 * has no Node. `sunshine.case` runs one case (DX-2). Nothing is retried (QA-3).
 *
 * The test APK and the driver hold it alike (change emulator-driver 4.8: `emulator-run.mjs
 * --driver --cases` runs it with the driver's runner, in the driver's process, which holds the
 * same calculations and decoder; a case never needs the app's process).
 */
@RunWith(AndroidJUnit4::class)
class CasesOnDevice {
    @Test
    fun cases() {
        val root = OnDevice.root
        val catalog = CaseCatalog(root)
        val one = OnDevice.arg("case")
        val names = if (one != null) listOf(one) else catalog.cases()
        if (names.isEmpty()) return fail("no case of Android under ${File(root, "spec/cases")}: the host pushes them")
        val scenarios = caseScenarios(root)
        val runner = CaseRunner(root, decoder = { PlatformDecoder() })
        val failed = ArrayList<String>()
        for (name in names) {
            Status.send("caseStarted", linkedMapOf("name" to name))
            val outcome =
                try {
                    runner.run(name)
                } catch (e: Throwable) {
                    CaseOutcome(name, emptyList(), "the case runner failed: $e", 0)
                }
            val result = if (outcome.passed) "passed" else "failed"
            Status.sendText("case", Json.write(CasesPart.caseEntry(outcome, result)))
            for (s in scenarios.filter { it.case == name }) {
                val entry = CasesPart.scenarioEntry(
                    s.capability,
                    s.name,
                    result,
                    outcome.durationMs,
                    if (outcome.passed) null else outcome.sentence()
                )
                Status.sendText("entry", Json.write(entry))
            }
            if (!outcome.passed) failed.add(outcome.sentence())
        }
        if (failed.isNotEmpty()) fail("${failed.size} of ${names.size} cases failed on the device:\n" + failed.joinToString("\n"))
    }

    /** The case scenarios of Android, from the host's listing. */
    private fun caseScenarios(root: File): List<CaseCatalog.CaseScenario> {
        val file = File(root, "android/build/case-scenarios.json")
        if (!file.isFile) throw IllegalStateException("$file is missing: emulator-run.mjs pushes the listing of the case scenarios")
        val listing = Json.read(file.readText()) as? List<*> ?: throw IllegalStateException("$file holds no list")
        return listing.map {
            val s = it as Map<*, *>
            CaseCatalog.CaseScenario(s["capability"] as String, s["name"] as String, s["case"] as String)
        }
    }
}
