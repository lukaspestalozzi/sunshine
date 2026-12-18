package sunshine.harness.run

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class JsonTest {
    @Test
    fun readsWhatItWritesAndKeepsTheOrderOfKeys() {
        val value = linkedMapOf(
            "z" to 1L,
            "a" to listOf("x", null, true, false, 2.5, -3L),
            "text" to "quote \" backslash \\ line\nend – ünïcode \u0001",
            "empty" to emptyMap<String, Any?>()
        )
        for (indent in listOf(0, 2)) {
            val parsed = Json.parse(Json.write(value, indent))
            assertEquals(value, parsed)
            assertEquals(listOf("z", "a", "text", "empty"), (parsed as Map<*, *>).keys.toList())
        }
    }

    @Test
    fun wholeNumbersAreLongsAndOthersDoubles() {
        assertEquals(listOf(12L, 12.5, -0.25, 1.0E21), Json.parse("[12, 12.5, -0.25, 1e21]"))
    }

    @Test
    fun refusesWhatIsNoJson() {
        for (text in listOf("{", "[1,]", "{\"a\" 1}", "tru", "\"open", "1 2", "{'a': 1}")) {
            assertThrows(text, JsonError::class.java) { Json.parse(text) }
        }
    }

    @Test
    fun anObjectNamesWhereAValueIsWrong() {
        val o = JsonObject.of(Json.parse("{\"n\": \"x\"}"), "file.json")
        val e = assertThrows(IllegalArgumentException::class.java) { o.long("n") }
        assertEquals("file.json.n must be a whole number, found x", e.message)
    }
}
