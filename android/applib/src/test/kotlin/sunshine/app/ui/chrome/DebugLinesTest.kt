package sunshine.app.ui.chrome

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import sunshine.app.data.DebugSwitches
import sunshine.app.data.MemoryUse
import sunshine.app.data.Resolution
import sunshine.app.data.TileSource
import sunshine.app.engine.AgreementResult
import sunshine.app.engine.Duration
import sunshine.app.engine.OverlayDayState
import sunshine.core.LatLon
import sunshine.core.ViewArea

/**
 * The debug box's lines (CFG-4, the website's decision 15): the groups of the switches that are on
 * in CFG-4's order, each line's format, the format that step 225 reads, and which lines give way
 * when the box is cut (VIEW-11).
 */
class DebugLinesTest {
    private val all = DebugSwitches(timings = true, tiles = true, dayState = true, agreement = true)
    private val area = ViewArea(LatLon(46.6863, 7.8632), 12.0, 400.0, 850.0)
    private val day = OverlayDayState(12, 144, Resolution.NORMAL, area, 35.27, 3)

    private fun ms(ms: Double): Long = (ms * 1_000_000).toLong()

    @Test
    fun everyGroupInCfg4sOrderEachLineWithoutAValueYet() {
        val lines = debugLines(all, DebugValues())
        assertEquals(
            listOf(
                "Horizon", "Sun periods", "Overlay", "Whole day",
                "Overlay tiles", "Horizon tiles", "Memory",
                "Steps ready", "Cell and step", "Area and zoom", "Reused cells", "Kept days",
                "Agreement"
            ),
            lines.map { it.label }
        )
        for (line in lines) {
            assertNull(line.value)
            assertEquals("${line.label}: –", line.text)
        }
    }

    @Test
    fun onlyTheGroupsWhoseSwitchIsOn() {
        assertEquals(emptyList<DebugLine>(), debugLines(DebugSwitches(), DebugValues()))
        assertEquals(
            listOf("Overlay tiles", "Horizon tiles", "Memory"),
            debugLines(DebugSwitches(tiles = true), DebugValues()).map { it.label }
        )
        assertEquals(
            listOf("Horizon", "Sun periods", "Overlay", "Whole day", "Agreement"),
            debugLines(DebugSwitches(timings = true, agreement = true), DebugValues()).map { it.label }
        )
        assertEquals(
            listOf("Steps ready", "Cell and step", "Area and zoom", "Reused cells", "Kept days"),
            debugLines(DebugSwitches(dayState = true), DebugValues()).map { it.label }
        )
    }

    @Test
    fun timingsInWholeMsTenthsBelow10MsWithThePartSpentOnTiles() {
        val values =
            DebugValues(
                horizon = Duration(ms(152.4), ms(40.6)),
                periods = Duration(ms(3.24)),
                overlay = Duration(ms(9.96), ms(0.04)),
                wholeDay = Duration(ms(31_234.5), ms(1_200.0))
            )
        assertEquals(
            listOf(
                "Horizon: 152 ms (tiles 41 ms)",
                "Sun periods: 3.2 ms",
                "Overlay: 10 ms (tiles 0.0 ms)",
                "Whole day: 31235 ms (tiles 1200 ms)"
            ),
            debugLines(DebugSwitches(timings = true), values).map { it.text }
        )
    }

    @Test
    fun tilesBySourceInTheFormatThatStep225Reads() {
        val values =
            DebugValues(
                overlayTiles = mapOf(TileSource.MEMORY to 42, TileSource.NETWORK to 3),
                horizonTiles = TileSource.entries.associateWith { 0 } + (TileSource.UNAVAILABLE to 57),
                memory = MemoryUse(45L * 768 * 1024, 45)
            )
        val lines = debugLines(DebugSwitches(tiles = true), values).map { it.text }
        assertEquals(
            listOf(
                "Overlay tiles: network 3, storage 0, memory 42, unavailable 0",
                "Horizon tiles: network 0, storage 0, memory 0, unavailable 57",
                "Memory: 33.8 MiB in 45 elevation tiles"
            ),
            lines
        )
        // Step 225's reading (harness `ElementRules.tileCounts`): the line by its heading, then each source and its count.
        val counts = Regex("\\b(network|storage|memory|unavailable):? (\\d+)")
            .findAll(lines[0].removePrefix("Overlay tiles"))
            .associate { it.groupValues[1] to it.groupValues[2].toInt() }
        assertEquals(mapOf("network" to 3, "storage" to 0, "memory" to 42, "unavailable" to 0), counts)
    }

    @Test
    fun theMemoryInMibWithOneDecimalAndTheNumberOfTiles() {
        assertEquals("0.0 MiB in 0 elevation tiles", memoryText(MemoryUse(0, 0)))
        assertEquals("0.8 MiB in 1 elevation tile", memoryText(MemoryUse(768L * 1024, 1)))
        assertEquals("2.3 MiB in 3 elevation tiles", memoryText(MemoryUse(3L * 768 * 1024, 3)))
        assertEquals("96.0 MiB in 128 elevation tiles", memoryText(MemoryUse(128L * 768 * 1024, 128)))
    }

    @Test
    fun theDayState() {
        assertEquals(
            listOf(
                "Steps ready: 12 of 144",
                "Cell and step: 2 pt, 5 min",
                "Area and zoom: 400 × 850 pt, zoom 12",
                "Reused cells: 35.2 %",
                "Kept days: 3"
            ),
            debugLines(DebugSwitches(dayState = true), DebugValues(day = day)).map { it.text }
        )
        // No cell decided yet: no share of reused cells yet.
        val fresh = debugLines(DebugSwitches(dayState = true), DebugValues(day = day.copy(reusedPercent = null)))
        assertEquals("Reused cells: –", fresh[3].text)
        assertEquals("Kept days: 3", fresh[4].text)
    }

    @Test
    fun theAreaInWholePtAndTheZoomWithAtMostTwoDecimals() {
        assertEquals("400 × 850 pt, zoom 12", areaText(area))
        assertEquals("850 × 376 pt, zoom 11.5", areaText(ViewArea(area.center, 11.5, 849.6, 376.4)))
        assertEquals("400 × 850 pt, zoom 12.35", areaText(area.copy(zoom = 12.3456)))
        assertEquals("400 × 850 pt, zoom 10", areaText(area.copy(zoom = 9.999)))
    }

    @Test
    fun theAgreementAsAShareOfTheCheckedCells() {
        assertEquals(
            "Agreement: 98.4 % of 64 cells",
            debugLines(DebugSwitches(agreement = true), DebugValues(agreement = AgreementResult(63, 64)))[0].text
        )
        assertEquals("100.0 % of 64 cells", agreementText(AgreementResult(64, 64)))
        assertEquals("0.0 % of 50 cells", agreementText(AgreementResult(0, 50)))
        assertEquals("no cells to check", agreementText(AgreementResult(0, 0)))
        // Rounded down: 100.0 only where every cell agrees.
        assertEquals("99.9", percentText(99.99))
    }

    @Test
    fun noLineUsesTheMarksThatTheMonoCutLacks() {
        val values =
            DebugValues(
                Duration(ms(1.0), ms(0.5)), Duration(ms(2.0)), Duration(ms(3.0)), Duration(ms(4.0)),
                mapOf(TileSource.NETWORK to 1), mapOf(TileSource.STORAGE to 2), MemoryUse(1, 1), day, AgreementResult(1, 2)
            )
        for (line in debugLines(all, values) + debugLines(all, DebugValues())) {
            assertEquals(line.text, -1, line.text.indexOfAny(charArrayOf('′', '″')))
        }
    }

    @Test
    fun allLinesShowWhereTheyFit() {
        assertEquals(listOf(0, 1, 2), shownLines(listOf(20, 20, 20), listOf(true, false, true), 60))
        assertEquals(listOf(0, 1, 2), shownLines(listOf(20, 20, 20), listOf(true, false, true), Int.MAX_VALUE))
    }

    @Test
    fun theLinesWithoutAValueGiveWayFirstTheLastFirst() {
        val valued = listOf(true, false, true, false, true)
        assertEquals(listOf(0, 1, 2, 4), shownLines(listOf(20, 20, 20, 20, 20), valued, 80))
        assertEquals(listOf(0, 2, 4), shownLines(listOf(20, 20, 20, 20, 20), valued, 79))
        assertEquals(listOf(0, 2, 4), shownLines(listOf(20, 20, 20, 20, 20), valued, 60))
    }

    @Test
    fun thenTheLinesWithAValueTheLastFirstKeepingCfg4sOrder() {
        val valued = listOf(true, false, true, false, true)
        assertEquals(listOf(0, 2), shownLines(listOf(20, 20, 20, 20, 20), valued, 59))
        assertEquals(listOf(0), shownLines(listOf(20, 20, 20, 20, 20), valued, 20))
        assertEquals(emptyList<Int>(), shownLines(listOf(20, 20, 20, 20, 20), valued, 19))
        assertEquals(emptyList<Int>(), shownLines(listOf(20, 20, 20), listOf(true, true, true), 0))
        // A line that wraps is as tall as its text: it gives way whole, and the lines before it stay.
        assertEquals(listOf(0, 1), shownLines(listOf(20, 40, 20), listOf(true, true, true), 60))
    }

    @Test
    fun aLineTooTallForWhatIsLeftGivesWayToALaterOneThatFits() {
        assertEquals(listOf(0, 2), shownLines(listOf(20, 40, 20), listOf(true, true, true), 59))
        assertEquals(listOf(2), shownLines(listOf(40, 40, 20), listOf(true, true, true), 39))
        // A line without a value comes after every line with one, even when it is shorter.
        assertEquals(listOf(1), shownLines(listOf(20, 40), listOf(false, true), 59))
        assertEquals(listOf(0, 1), shownLines(listOf(20, 40), listOf(false, true), 60))
    }

    @Test
    fun theDayStateSurvivesTheSavedState() {
        assertEquals(day, decodeDayState(encodeDayState(day)))
        val fresh = day.copy(reusedPercent = null, area = ViewArea(LatLon(-12.5, 170.25), 11.25, 1.5, 2.5))
        assertEquals(fresh, decodeDayState(encodeDayState(fresh)))
        assertNull(decodeDayState(DoubleArray(0)))
        assertArrayEquals(encodeDayState(day), encodeDayState(decodeDayState(encodeDayState(day))!!), 0.0)
    }
}
