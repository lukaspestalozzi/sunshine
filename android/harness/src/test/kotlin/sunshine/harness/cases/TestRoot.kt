package sunshine.harness.cases

import java.io.File

/** The repository, as the build gives it to every test JVM (`sunshine.root`). */
object TestRoot {
    val dir: File by lazy {
        val path =
            System.getProperty("sunshine.root")
                ?: error("the system property sunshine.root is not set: run the tests through android/scripts/run.mjs")
        File(path).also { check(File(it, "spec/cases").isDirectory) { "$it holds no spec/cases" } }
    }

    /** The approved cases of `spec/cases/` (every folder). */
    val approved: List<String> by lazy { File(dir, "spec/cases").listFiles()!!.filter { it.isDirectory }.map { it.name }.sorted() }

    /** The text of an approved case's `case.toml`. */
    fun text(name: String) = File(dir, "spec/cases/$name/case.toml").readText()
}
