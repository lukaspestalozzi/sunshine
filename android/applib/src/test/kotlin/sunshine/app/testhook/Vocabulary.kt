package sunshine.app.testhook

import java.io.File
import java.util.concurrent.TimeUnit

/**
 * The step vocabulary as the shared tool reads it: `node tools/spec/vocabulary.mjs --json`, run in
 * the repository (`sunshine.root`), and flattened by a few lines of Node into tab-separated rows,
 * since a plain JVM test has no JSON reader.
 */
object Vocabulary {
    data class TestId(val id: String, val on: Set<String>, val pattern: Regex)

    val testIds: List<TestId> by lazy {
        rows("for (const t of v.testIds) console.log([t.id, t.on.join(','), t.pattern].join('\\t'));")
            .map { (id, on, pattern) -> TestId(id, on.split(',').toSet(), Regex(pattern)) }
    }

    /** The states of STEPS 10.3, each with the element that carries it. */
    val readableStates: List<Pair<String, String>> by lazy {
        rows("for (const r of v.readableStates) for (const s of r.states) console.log([r.element, s].join('\\t'));")
            .map { (element, state) -> element to state }
    }

    private fun rows(body: String): List<List<String>> {
        val root = System.getProperty("sunshine.root") ?: error("sunshine.root is not set (android/build.gradle.kts sets it)")
        val script =
            "const { execFileSync } = require('node:child_process');" +
                "const v = JSON.parse(execFileSync(process.execPath, ['tools/spec/vocabulary.mjs', '--json'], " +
                "{ encoding: 'utf8', maxBuffer: 1e8 }));" + body
        // The output goes to a file, so that the timed wait runs while node writes.
        val out = File.createTempFile("vocabulary", ".txt")
        try {
            val process =
                ProcessBuilder("node", "-e", script)
                    .directory(File(root))
                    .redirectErrorStream(true)
                    .redirectOutput(out)
                    .start()
            if (!process.waitFor(60, TimeUnit.SECONDS)) {
                process.destroyForcibly()
                error("node tools/spec/vocabulary.mjs --json did not end within 60 s")
            }
            val output = out.readText()
            check(process.exitValue() == 0) { "node tools/spec/vocabulary.mjs --json failed: $output" }
            return output.lines().filter { it.isNotBlank() }.map { it.split('\t') }
        } finally {
            out.delete()
        }
    }
}
