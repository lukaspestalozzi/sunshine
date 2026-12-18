package sunshine.harness.cases

import java.io.File
import java.nio.file.Files
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

/** What the suite `cases` must run (QA-3, `docs/test-report.md` section 5). */
class CaseCatalogTest {
    @get:Rule
    val temporary = TemporaryFolder()

    @Test
    fun everyApprovedCaseIsOneOfAndroids() {
        val catalog = CaseCatalog(TestRoot.dir)
        assertEquals(TestRoot.approved, catalog.cases())
        assertEquals(96, catalog.cases().size)
        assertEquals(File(TestRoot.dir, "spec/cases/ref-25"), catalog.folder("ref-25"))
        assertNull(catalog.folder("ref-0"))
    }

    @Test
    fun theCaseScenariosAreTheSharedListings() {
        val scenarios = CaseCatalog(TestRoot.dir).caseScenarios()
        assertEquals(185, scenarios.size)
        assertEquals(scenarios.sortedWith(compareBy({ it.capability }, { it.name })), scenarios)
        assertEquals(scenarios.size, scenarios.map { it.capability to it.name }.toSet().size)
        val cases = TestRoot.approved.toSet()
        for (s in scenarios) {
            assertTrue(
                "${s.capability}: ${s.name} names the case ${s.case}, which spec/cases does not hold",
                s.case in cases
            )
        }
        // Every approved case has at least one scenario of Android.
        assertEquals(cases, scenarios.map { it.case }.toSet())
    }

    @Test
    fun extraCasesCountAndAPlatformsFieldSelects() {
        val root = temporary.newFolder("repository")
        val cases = File(root, "spec/cases").apply { mkdirs() }
        val extra = File(root, "spec/extra-cases").apply { mkdirs() }
        val ref1 = File(TestRoot.dir, "spec/cases/ref-1/case.toml").readText()
        fun case(dir: File, name: String, text: String) = File(dir, name).apply { mkdirs() }.let { File(it, "case.toml").writeText(text) }
        case(cases, "ref-1", ref1)
        case(cases, "web-only", ref1.replace("dem = []", "dem = []\nplatforms = [\"web\"]"))
        case(extra, "x-android", ref1.replace("dem = []", "dem = []\nplatforms = [\"android\"]"))
        case(extra, "x-unreadable", "this is no TOML =")
        assertEquals(listOf("ref-1", "x-android", "x-unreadable"), CaseCatalog(root).cases())
        assertEquals(listOf("ref-1", "web-only", "x-unreadable"), CaseCatalog(root).cases("web"))
        // A case in both folders is an error, not a silent choice.
        case(extra, "ref-1", ref1)
        assertThrows(IllegalStateException::class.java) { CaseCatalog(root).cases() }
    }

    companion object {
        /** A repository of links to the real spec, openspec and tools, whose reports go to a folder of its own. */
        fun linkedRoot(temporary: TemporaryFolder): File {
            val root = temporary.newFolder("linked")
            for (name in listOf("spec", "openspec", "tools", "package.json")) {
                Files.createSymbolicLink(File(root, name).toPath(), File(TestRoot.dir, name).toPath())
            }
            return root
        }
    }
}
