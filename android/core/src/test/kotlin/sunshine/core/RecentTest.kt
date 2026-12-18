package sunshine.core

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The recent entries of FIND-8: what is recorded, the move to the top, the limit. */
class RecentTest {
    private fun place(key: String, title: String) = Place(key, title, "peak", null, null, "CH", LatLon(46.5, 8.0), null)

    private fun titles(list: List<RecentEntry>): List<String> = list.map {
        when (it) {
            is RecentEntry.Chosen -> it.place.title
            is RecentEntry.Typed -> it.text
        }
    }

    @Test
    fun aTextIsTrimmedAndCollapsedAndNeitherEmptyTextNorCoordinatesAreRecorded() {
        assertEquals(RecentEntry.Typed("jungfrau joch"), recentTextOf(" jungfrau   joch "))
        assertNull(recentTextOf(""))
        assertNull(recentTextOf("   "))
        assertNull(recentTextOf("46.6863, 7.8632"))
        assertNull(recentTextOf("2'632'479, 1'170'652"))
    }

    @Test
    fun theEntryOfTypedCoordinatesIsNotRecorded() {
        val coordinates = coordinatesPlace(parseCoords("46.6863, 7.8632")!!)
        assertNull(recentPlaceOf(coordinates))
        assertEquals(RecentEntry.Chosen(place("N1", "Eiger")), recentPlaceOf(place("N1", "Eiger")))
    }

    @Test
    fun theMostRecentIsFirstARepeatedOneMovesToTheTopAndFiveAreKept() {
        var list = emptyList<RecentEntry>()
        for (t in listOf("alpha", "bravo", "charlie", "delta", "echo", "foxtrot", "bravo")) list = withRecent(list, recentTextOf(t)!!)
        assertEquals(listOf("bravo", "foxtrot", "echo", "delta", "charlie"), titles(list))
    }

    @Test
    fun theSameTextInAnotherCaseMovesUpAsItWasFirstRecorded() {
        var list = emptyList<RecentEntry>()
        for (t in listOf("Eiger", "grindelwald", "EIGER")) list = withRecent(list, recentTextOf(t)!!)
        assertEquals(listOf("Eiger", "grindelwald"), titles(list))
    }

    @Test
    fun theSameMapObjectIsOneEntryAndATextOfItsNameIsAnother() {
        var list = emptyList<RecentEntry>()
        list = withRecent(list, RecentEntry.Chosen(place("N1", "Eiger")))
        list = withRecent(list, recentTextOf("Eiger")!!)
        list = withRecent(list, RecentEntry.Chosen(place("N1", "Eiger (renamed)")))
        assertEquals(listOf("Eiger", "Eiger"), titles(list))
        assertEquals(RecentEntry.Chosen(place("N1", "Eiger")), list[0])
    }
}
