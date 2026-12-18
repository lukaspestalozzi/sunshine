package sunshine.harness.steps

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** The word rules of the element steps: step 104's rows, choice options' ids (10.1), step 225's counts. */
class ElementRulesTest {
    @Test
    fun aRowOfStep104MatchesItsPlaceholdersWithAnyText() {
        assertTrue(ElementRules.lineMatches("Horizon <ms> ms", "Horizon 12 ms"))
        assertTrue(ElementRules.lineMatches("Horizon <ms> ms", "Horizon  ms"))
        assertFalse(ElementRules.lineMatches("Horizon <ms> ms", "Horizon 12 ms."))
        assertTrue(ElementRules.lineMatches("Steps ready (1 of 2)", "Steps ready (1 of 2)"))
        assertFalse(ElementRules.lineMatches("Steps ready (1 of 2)", "Steps ready 1 of 2"))
    }

    @Test
    fun anOptionsIdIsItsTextInLowerCaseWithRunsOfOtherCharactersAsOneDash() {
        assertEquals("choice-option-degrees-minutes-seconds", ElementRules.optionId("Degrees, minutes, seconds"))
        assertEquals("choice-option-512-mib", ElementRules.optionId("512 MiB"))
        assertEquals("choice-option-last-position", ElementRules.optionId(" Last position… "))
        assertEquals("choice-option-zürich", ElementRules.optionId("Zürich"))
    }

    @Test
    fun theDebugBoxsTileCountsAreReadBySource() {
        assertEquals(
            mapOf("network" to 3, "storage" to 0, "memory" to 5, "unavailable" to 1),
            ElementRules.tileCounts(" network 3, storage 0, memory 5, unavailable 1")
        )
        assertEquals(mapOf("network" to 1, "storage" to 2), ElementRules.tileCounts(": network: 1, storage: 2"))
        assertEquals(emptyMap<String, Int>(), ElementRules.tileCounts(" none"))
    }
}
