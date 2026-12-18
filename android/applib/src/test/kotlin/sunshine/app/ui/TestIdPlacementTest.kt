package sunshine.app.ui

import java.io.File
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import sunshine.app.testhook.TestIds

/**
 * Every Android test id of STEPS 10.2 is set by exactly one composable of the user interface, and
 * no composable sets two (design D3, D4.11): read from the sources of `sunshine.app.ui`, where each
 * id is named through `TestIds`. The ids with a part that varies are named by their functions.
 */
class TestIdPlacementTest {
    private val ui =
        File(System.getProperty("sunshine.root") ?: error("sunshine.root is not set"), "android/applib/src/main/kotlin/sunshine/app/ui")

    /** A top-level function of a file: its name and its text up to the next top-level declaration. */
    private data class Function(val file: String, val name: String, val text: String)

    private val declaration = Regex("""^(?:(?:internal|private) )?fun (?:[\w.<>]+\.)?(\w+)\(""")

    private fun functions(): List<Function> = ui.walkTopDown().filter {
        it.isFile && it.name.endsWith(".kt")
    }.sortedBy { it.path }.flatMap { file ->
        val found = ArrayList<Function>()
        var name: String? = null
        val text = StringBuilder()
        fun close() {
            name?.let { found += Function(file.relativeTo(ui).path, it, text.toString()) }
            text.clear()
        }
        for (line in file.readLines()) {
            val match = declaration.find(line)
            val topLevel = line.isNotEmpty() && !line[0].isWhitespace() && line[0] != '}' && line[0] != ')'
            if (match != null) {
                close()
                name = match.groupValues[1]
            } else if (topLevel && !line.startsWith("@") && !line.startsWith("/") && !line.startsWith("*")) {
                close()
                name = null
            }
            if (name != null) text.appendLine(line)
        }
        close()
        found
    }.toList()

    /** The names of TestIds' members that a text names: `TestIds.MAP`, `TestIds.region(`. */
    private val reference = Regex("""\bTestIds\.(\w+)""")

    /** Each Android id's member of TestIds: the constants by their field names, the functions by theirs. */
    private val members: Map<String, String> =
        TestIds::class.java.declaredFields
            .filter { java.lang.reflect.Modifier.isStatic(it.modifiers) && it.type == String::class.java }
            .associate { it.name to it.get(null) as String } +
            mapOf(
                "choiceOption" to "choice-option-<option>",
                "region" to "region-<n>",
                "regionName" to "region-<n>-name",
                "regionStatus" to "region-<n>-status",
                "regionDelete" to "region-<n>-delete",
                "searchResult" to "search-result-<n>",
                "searchResultTitle" to "search-result-<n>-title",
                "searchResultLine" to "search-result-<n>-line",
                "searchResultDistance" to "search-result-<n>-distance",
                "searchRecent" to "search-recent-<n>",
                "searchRecentTitle" to "search-recent-<n>-title",
                "searchRecentLine" to "search-recent-<n>-line",
                "searchRecentDistance" to "search-recent-<n>-distance"
            )

    @Test
    fun everyAndroidIdIsSetByExactlyOneComposableAndNoComposableSetsTwo() {
        assertEquals(TestIds.PATTERNED.toSet(), members.values.filter { '<' in it }.toSet())
        val functions = functions()
        assertTrue("the sources were read: ${functions.size} functions", functions.size > 100)
        val setters = HashMap<String, MutableList<String>>()
        for (function in functions) {
            val ids = reference.findAll(function.text).map { it.groupValues[1] }.filter { it != "PATTERNED" }.toSet()
            for (member in ids) {
                val id = members[member] ?: error("${function.file}: ${function.name} names TestIds.$member, which is no id")
                setters.getOrPut(id) { ArrayList() } += "${function.file}: ${function.name}"
            }
            assertTrue("${function.file}: ${function.name} sets ${ids.size} ids: $ids", ids.size <= 1)
        }
        val missing = members.values.filter { it !in setters }.sorted()
        assertEquals("ids that no composable sets", emptyList<String>(), missing)
        val twice = setters.filterValues { it.size > 1 }
        assertEquals("ids that several composables set", emptyMap<String, List<String>>(), twice)
        assertEquals(members.size, setters.size)
        println("test ids: ${setters.size}, each set by exactly one composable")
    }
}
