package sunshine.app.testhook

import java.lang.reflect.Modifier
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test

class TestIdsTest {
    private val android = Vocabulary.testIds.filter { "android" in it.on }

    private val constants: List<String> =
        TestIds::class.java.declaredFields
            .filter { Modifier.isStatic(it.modifiers) && it.type == String::class.java }
            .map { it.get(null) as String }

    @Test
    fun everyFixedAndroidIdOfTheVocabularyIsAConstantAndNoOther() {
        val expected = android.map { it.id }.filter { '<' !in it }.sorted()
        assertEquals(expected, constants.sorted())
        assertEquals("no id twice", constants.size, constants.toSet().size)
    }

    @Test
    fun theWebsitesOwnIdsAreNotHere() {
        val webOnly = Vocabulary.testIds.filter { "android" !in it.on }.map { it.id }
        assertEquals(listOf("slowed-notice"), webOnly)
        assertTrue(webOnly.none { it in constants })
    }

    @Test
    fun everyPatternedIdHasItsFunction() {
        assertEquals(android.map { it.id }.filter { '<' in it }, TestIds.PATTERNED)
        val made =
            mapOf(
                "choice-option-<option>" to TestIds.choiceOption("Degrees, minutes, seconds"),
                "region-<n>" to TestIds.region(1),
                "region-<n>-name" to TestIds.regionName(2),
                "region-<n>-status" to TestIds.regionStatus(10),
                "region-<n>-delete" to TestIds.regionDelete(3),
                "search-result-<n>" to TestIds.searchResult(1),
                "search-result-<n>-title" to TestIds.searchResultTitle(4),
                "search-result-<n>-line" to TestIds.searchResultLine(5),
                "search-result-<n>-distance" to TestIds.searchResultDistance(12),
                "search-recent-<n>" to TestIds.searchRecent(1),
                "search-recent-<n>-title" to TestIds.searchRecentTitle(2),
                "search-recent-<n>-line" to TestIds.searchRecentLine(3),
                "search-recent-<n>-distance" to TestIds.searchRecentDistance(5)
            )
        for (id in android.filter { '<' in it.id }) {
            val value = made[id.id] ?: error("no function for ${id.id}")
            assertTrue("$value matches ${id.pattern}", id.pattern.matches(value))
        }
    }

    @Test
    fun anOptionsIdFollowsSection10_1() {
        assertEquals("choice-option-degrees-minutes-seconds", TestIds.choiceOption("Degrees, minutes, seconds"))
        assertEquals("choice-option-512-mib", TestIds.choiceOption("512 MiB"))
        assertEquals("choice-option-decimal", TestIds.choiceOption("Decimal"))
        assertEquals("choice-option-ch1903-lv95", TestIds.choiceOption("CH1903+ / LV95"))
        assertEquals("choice-option-1-hour", TestIds.choiceOption("  1 hour… "))
    }

    @Test
    fun positionsCountFromOne() {
        assertEquals("region-1-status", TestIds.regionStatus(1))
        try {
            TestIds.searchResult(0)
            fail("0 is no position")
        } catch (_: IllegalArgumentException) {
        }
    }
}
