package sunshine.harness.cases

import java.io.File
import java.util.concurrent.TimeUnit

/**
 * What the platform's case runner must run (QA-3, `docs/test-report.md` section 5): every folder of
 * `spec/cases/` and `spec/extra-cases/` whose `platforms` names Android or is absent, and every
 * Android case scenario of `openspec/specs/` (STEPS.md 2.5). Trust-critical (QA-8): an entry that
 * this leaves out is missing from the report.
 */
class CaseCatalog(private val root: File) {
    /** A case scenario: its capability and name (STEPS.md 2.3) and the case it names. */
    data class CaseScenario(val capability: String, val name: String, val case: String)

    private val folders: Map<String, File> by lazy {
        val found = LinkedHashMap<String, File>()
        for (dir in listOf("spec/cases", "spec/extra-cases")) {
            val base = File(root, dir)
            val children = base.listFiles()?.filter { it.isDirectory }?.sortedBy { it.name } ?: continue
            for (folder in children) {
                val earlier = found.put(folder.name, folder)
                check(earlier == null) {
                    "the case ${folder.name} is in spec/cases/ and in spec/extra-cases/ (docs/test-report.md section 5)"
                }
            }
        }
        found
    }

    /** The folder of the case [name], or null. */
    fun folder(name: String): File? = folders[name]

    /**
     * The names of the cases of [platform], sorted. A case whose `platforms` cannot be read is kept:
     * it runs and fails as malformed, and is never left out.
     */
    fun cases(platform: String = PLATFORM): List<String> = folders.filter { (_, folder) ->
        try {
            CaseFile.platforms(folder)?.contains(platform) ?: true
        } catch (e: Exception) {
            true
        }
    }.keys.sorted()

    /** The case scenarios of [platform], as the shared listing gives them (`tools/spec/list.mjs`), sorted by capability and name. */
    fun caseScenarios(platform: String = PLATFORM): List<CaseScenario> {
        val listing = Json.read(listCaseScenarios(platform)) as? List<*> ?: error("tools/spec/list.mjs printed no list")
        return listing.map { entry ->
            val s = entry as Map<*, *>
            CaseScenario(
                s["capability"] as String,
                s["name"] as String,
                s["case"] as? String ?: error("a case scenario without its case: ${s["name"]}")
            )
        }.sortedWith(compareBy({ it.capability }, { it.name }))
    }

    private fun listCaseScenarios(platform: String): String {
        val command = listOf(node(), "tools/spec/list.mjs", "--platform", platform, "--kind", "case", "--root", root.absolutePath)
        val out = File.createTempFile("case-scenarios", ".json")
        try {
            val process = ProcessBuilder(command).directory(root).redirectOutput(out).redirectError(ProcessBuilder.Redirect.INHERIT).start()
            check(process.waitFor(2, TimeUnit.MINUTES)) { "${command.joinToString(" ")} did not end within 2 min" }
            check(process.exitValue() == 0) { "${command.joinToString(" ")} exited with ${process.exitValue()}" }
            return out.readText()
        } finally {
            out.delete()
        }
    }

    companion object {
        const val PLATFORM = "android"

        /** Node, as the build's environment names it: `NODE` if set, else `node` on the PATH. */
        fun node(): String = System.getenv("NODE")?.takeIf { it.isNotBlank() } ?: "node"
    }
}
