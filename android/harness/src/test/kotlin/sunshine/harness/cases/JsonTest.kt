package sunshine.harness.cases

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

class JsonTest {
    @Test
    fun valuesGoOutAndComeBackAsTheyWere() {
        val value = linkedMapOf(
            "format" to 1L,
            "text" to "a \"quoted\" \\ line\nand\ttab \u0001",
            "numbers" to listOf(173.5, -0.7, 1e-7, 2.0e20, 0L, -12L),
            "nothing" to null,
            "flags" to listOf(true, false),
            "nested" to linkedMapOf("empty list" to emptyList<Any>(), "empty object" to emptyMap<String, Any>())
        )
        for (indent in listOf(null, "  ")) {
            assertEquals(value, Json.read(Json.write(value, indent)))
        }
        assertEquals("""{"a":[1,2.5],"b":"c"}""", Json.write(linkedMapOf("a" to listOf(1, 2.5), "b" to "c")))
        assertEquals("{\n  \"a\": [\n    1\n  ]\n}", Json.write(mapOf("a" to listOf(1)), "  "))
    }

    @Test
    fun aWholeDoubleIsWrittenWithoutAFractionAndANonFiniteOneAsNull() {
        assertEquals("19", Json.number(19.0))
        assertEquals("19.7", Json.number(19.7))
        assertEquals("null", Json.number(Double.NaN))
        assertEquals("null", Json.write(Double.POSITIVE_INFINITY))
    }

    @Test
    fun anythingThatIsNotJsonIsRefused() {
        for (text in listOf("", "{", "[1,]", "{\"a\":1,}", "{\"a\" 1}", "tru", "01", "1 2", "\"\\x\"", "{\"a\":1,\"a\":2}", "NaN")) {
            assertThrows(text, IllegalArgumentException::class.java) { Json.read(text) }
        }
    }
}
