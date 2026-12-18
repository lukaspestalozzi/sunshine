package sunshine.app.ui.panel

import java.time.LocalDate
import java.time.ZoneId
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import sunshine.app.testhook.SunshineValues
import sunshine.app.ui.look.Palette
import sunshine.core.MINUTE_MS
import sunshine.core.StepState
import sunshine.core.dayOf
import sunshine.core.steps

/**
 * The strip's bands (INFO-6) and the badge's words, readable states and colours (INFO-7, LOOK-1,
 * STEPS 10.3).
 */
class StripTest {
    private val zurich = ZoneId.of("Europe/Zurich")

    @Test
    fun eachRunOfOneStateIsOneBandToTheNextRunOrTheDaysEnd() {
        val day = dayOf(LocalDate.of(2025, 12, 21), zurich)
        val starts = steps(day, 30)
        val states = List(starts.size) { k ->
            when {
                k < 16 || k >= 34 -> StepState.NIGHT
                k < 20 -> StepState.NOT_COMPUTED
                else -> StepState.SUN
            }
        }
        val bands = stripBands(day, starts, states)
        assertEquals(
            listOf(
                StripBand(StepState.NIGHT, day.startMs, day.startMs + 16 * 30 * MINUTE_MS),
                StripBand(StepState.NOT_COMPUTED, day.startMs + 16 * 30 * MINUTE_MS, day.startMs + 20 * 30 * MINUTE_MS),
                StripBand(StepState.SUN, day.startMs + 20 * 30 * MINUTE_MS, day.startMs + 34 * 30 * MINUTE_MS),
                StripBand(StepState.NIGHT, day.startMs + 34 * 30 * MINUTE_MS, day.endMs)
            ),
            bands
        )
    }

    @Test
    fun aDayOf23HoursEndsItsLastBandAtItsEnd() {
        val day = dayOf(LocalDate.of(2025, 3, 30), zurich)
        val starts = steps(day, 5)
        assertEquals(276, starts.size)
        val bands = stripBands(day, starts, List(starts.size) { StepState.UNKNOWN })
        assertEquals(listOf(StripBand(StepState.UNKNOWN, day.startMs, day.endMs)), bands)
        assertTrue(stripBands(day, LongArray(0), emptyList()).isEmpty())
    }

    @Test
    fun theBadgeSaysEachStateInOneWordAndExposesIt() {
        assertEquals(listOf("Night", "Sun", "Shade", "Unknown", "…"), StepState.entries.map(::badgeText))
        assertEquals(
            listOf(SunshineValues.NIGHT, SunshineValues.SUN, SunshineValues.SHADE, SunshineValues.UNKNOWN, SunshineValues.NOT_COMPUTED),
            StepState.entries.map(::stateValue)
        )
    }

    @Test
    fun theBadgeIsSunWithInkTextShadeAndNightWithPaperTextAndFogOtherwise() {
        assertEquals(Palette.Sun, badgeLook(StepState.SUN).fill)
        assertEquals(Palette.Ink, badgeLook(StepState.SUN).text)
        assertEquals(Palette.Shade, badgeLook(StepState.SHADE).fill)
        assertEquals(Palette.Paper, badgeLook(StepState.SHADE).text)
        assertEquals(Palette.Night, badgeLook(StepState.NIGHT).fill)
        assertEquals(Palette.Paper, badgeLook(StepState.NIGHT).text)
        assertEquals(Palette.Fog, badgeLook(StepState.UNKNOWN).fill)
        assertTrue(badgeLook(StepState.UNKNOWN).hatchedEnds)
        assertEquals(Palette.Fog, badgeLook(StepState.NOT_COMPUTED).fill)
        assertNotEquals(true, badgeLook(StepState.NOT_COMPUTED).hatchedEnds)
    }
}
