package sunshine.harness.ui

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import sunshine.harness.ui.TextPattern.Row

/** Step 103's patterns (STEPS.md 3.2, 3.8): placeholders, values and tolerances. */
class TextPatternTest {
    private fun match(pattern: String, actual: String, vararg rows: Row, placeholders: Map<String, String> = emptyMap()) =
        TextPattern.mismatch(pattern, actual, rows.toList(), placeholders)

    @Test
    fun aTimeMatchesWithinItsToleranceAndAcrossMidnight() {
        assertNull(match("until <t>", "until 16:42", Row("t", "16:40", "±5 min")))
        assertNull(match("until <t>", "until 16:35", Row("t", "16:40", "±5 min")))
        assertNull(match("at <t>", "at 00:02", Row("t", "23:58", "±5 min")))
        val why = match("until <t>", "until 16:46", Row("t", "16:40", "±5 min"))
        assertEquals("<t> is `16:46`, expected `16:40` ±5 min", why)
    }

    @Test
    fun aTimeWithoutToleranceIsExactAndAnyTimeIsAValidTime() {
        assertNull(match("<t>", "7:05", Row("t", "7:05")))
        assertNotNull(match("<t>", "7:06", Row("t", "7:05")))
        assertNull(match("<t>", "23:59", Row("t", "any time")))
        assertNotNull(match("<t>", "24:00", Row("t", "any time")))
    }

    @Test
    fun numbersTakeBoundsAndAbsoluteOrRelativeTolerances() {
        assertNull(match("<n> km", "12 km", Row("n", "at least 12")))
        assertNotNull(match("<n> km", "11.9 km", Row("n", "at least 12")))
        assertNull(match("<n> km", "12 km", Row("n", "at most 12")))
        assertNull(match("<m> min", "47 min", Row("m", "46", "±1")))
        assertNotNull(match("<m> min", "48 min", Row("m", "46", "±1")))
        assertNull(match("<p> m", "105 m", Row("p", "100", "±5 %")))
        assertNotNull(match("<p> m", "106 m", Row("p", "100", "±5 %")))
        assertNull(match("<d>°", "−3.5°", Row("d", "-3.5")))
        assertNull(match("<n>", "-7", Row("n", "any whole number")))
        assertNotNull(match("<n>", "7.5", Row("n", "any whole number")))
    }

    @Test
    fun durationsAndTextsMatchTheirShapes() {
        assertNull(match("Sun for <d> until 16:42", "Sun for 2 h 15 min until 16:42", Row("d", "any duration")))
        assertNull(match("<d>", "3 days", Row("d", "any duration")))
        assertNotNull(match("<d>", "soon", Row("d", "any duration")))
        assertNull(match("<a>, <b>", "x, y, z", Row("a", "any text"), Row("b", "y, z")))
        assertNull(match("[<a>]", "[]", Row("a", "any text")))
    }

    @Test
    fun aPlaceholderThatTheTableDoesNotNameMatchesAnyText() {
        assertNull(match("Sunshine <v> by <who>", "Sunshine 1.2 by someone", Row("v", "any number")))
    }

    @Test
    fun theTextsPlaceholdersStandForTheirValues() {
        val values = mapOf("<version>" to "0.3.0")
        assertNull(match("Sunshine <version>", "Sunshine 0.3.0", placeholders = values))
        assertNotNull(match("Sunshine <version>", "Sunshine 0.3.1", placeholders = values))
    }

    @Test
    fun aTextOfAnotherShapeIsNamedSo() {
        assertEquals("the text does not have the pattern's shape", match("until <t>", "from 16:42", Row("t", "any time")))
    }

    @Test
    fun aTableThatDoesNotFitThePatternCannotBeRead() {
        val e = assertThrows(TextPattern.Bad::class.java) { match("until <t>", "until 16:42", Row("x", "any time")) }
        assertTrue(e.message!!.contains("<x>"))
        assertThrows(TextPattern.Bad::class.java) { match("<t>", "16:42", Row("t", "any time", "±5 min")) }
        assertThrows(TextPattern.Bad::class.java) { match("<t>", "16:42", Row("t", "16:40", "±5")) }
        assertThrows(TextPattern.Bad::class.java) { match("<t>", "16:42", Row("t", "any time"), Row("t", "any time")) }
    }
}
