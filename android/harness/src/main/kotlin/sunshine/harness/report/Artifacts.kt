package sunshine.harness.report

import android.graphics.Bitmap
import java.io.File
import java.io.FileOutputStream
import sunshine.harness.run.Scenario
import sunshine.harness.run.ScenarioRun
import sunshine.harness.world.Seed

/**
 * What a failed scenario keeps (DX-5, design D6.2), under `android/reports/artifacts/<scenario>/`:
 * the screenshot of the whole screen (`screenshot.png`), the semantics tree (`tree.txt`), the
 * request log (`requests.txt`), the app's log (`log.txt`), the failure with the steps that ran
 * (`failure.txt`) and, on the emulator, what the platform holds for the app (`platform.txt`). The report names them by their paths below `android/reports/`.
 */
object Artifacts {
    /** Keeps the artifacts of [run], which failed at [failed]; returns their paths below [reports]. */
    fun keep(reports: File, scenario: Scenario, run: ScenarioRun, failed: ScenarioRun.FailedStep): List<String> {
        val slug = slug(scenario)
        val dir = File(reports, "artifacts/$slug")
        dir.deleteRecursively()
        dir.mkdirs()
        val kept = ArrayList<String>()
        fun keep(name: String, write: (File) -> Unit) {
            val file = File(dir, name)
            try {
                write(file)
                kept.add("artifacts/$slug/$name")
            } catch (e: Throwable) {
                File(dir, "$name.error.txt").writeText("could not keep $name: $e\n")
            }
        }
        keep("failure.txt") { file ->
            file.writeText(
                buildString {
                    appendLine("${scenario.capability}: ${scenario.name}")
                    appendLine("${scenario.file}:${scenario.line}")
                    for (step in scenario.steps) {
                        val mark = when {
                            step.index < failed.index -> "passed"
                            step.index == failed.index -> "FAILED"
                            else -> "not run"
                        }
                        appendLine("  ${step.index}. [$mark] ${step.keyword} ${step.text}")
                    }
                    appendLine()
                    appendLine(failed.message)
                    appendLine("S at the end: ${run.world.clock.s.nowMs()} ms (start ${run.world.clock.startMs} ms)")
                }
            )
        }
        keep("screenshot.png") { file ->
            val shot = run.device.screen.shot()
            FileOutputStream(file).use { check(shot.compress(Bitmap.CompressFormat.PNG, 100, it)) { "the shot did not compress" } }
        }
        keep("tree.txt") { it.writeText(run.tree.describe()) }
        keep("requests.txt") { it.writeText(run.world.log.describe().joinToString("\n", postfix = "\n")) }
        keep("log.txt") { it.writeText(run.device.process.log().joinToString("\n", postfix = "\n")) }
        run.device.evidence()?.let { text -> keep("platform.txt") { it.writeText(text) } }
        return kept
    }

    /** The folder's name: the capability and the name in lower-case words, and a hash that keeps it unique. */
    fun slug(scenario: Scenario): String {
        val words = "${scenario.capability}-${scenario.name}".lowercase().replace(Regex("[^a-z0-9]+"), "-").trim('-').take(80).trimEnd('-')
        val hash = java.lang.Long.toHexString(Seed.fnv1a(scenario.id)).takeLast(8)
        return "$words-$hash"
    }
}
