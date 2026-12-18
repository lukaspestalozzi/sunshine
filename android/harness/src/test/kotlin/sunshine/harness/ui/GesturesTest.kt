package sunshine.harness.ui

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneOffset
import kotlin.math.sqrt
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import sunshine.harness.geo.Position
import sunshine.harness.run.WallTime

/** The pure parts of the gestures (package 09): the paths, the reach, the pinch's line, the tape's arithmetic, the texts. */
class GesturesTest {
    private fun assertNear(expected: Offset, actual: Offset) {
        assertEquals(expected.x, actual.x, 1e-3f)
        assertEquals(expected.y, actual.y, 1e-3f)
    }

    private fun assertPath(expected: List<Offset>, actual: List<Offset>) {
        assertEquals(expected.size, actual.size)
        expected.zip(actual).forEach { (e, a) -> assertNear(e, a) }
    }

    @Test
    fun aLongEnoughDragKeepsItsPath() {
        val corners = listOf(Offset(0f, 0f), Offset(10f, 0f), Offset(10f, 40f))
        assertEquals(corners, Gestures.stroke(corners, 48f))
        assertEquals(listOf(Offset(0f, 0f), Offset(100f, 0f)), Gestures.stroke(listOf(Offset(0f, 0f), Offset(100f, 0f)), 48f))
    }

    @Test
    fun aShortDragGoesBeyondItsEndAndBack() {
        assertPath(
            listOf(Offset(0f, 0f), Offset(0f, 20f), Offset(0f, 68f), Offset(0f, 20f)),
            Gestures.stroke(listOf(Offset(0f, 0f), Offset(0f, 20f)), 48f)
        )
        // A drag to its own start goes to the right and back.
        assertPath(
            listOf(Offset(5f, 5f), Offset(5f, 5f), Offset(53f, 5f), Offset(5f, 5f)),
            Gestures.stroke(listOf(Offset(5f, 5f), Offset(5f, 5f)), 48f)
        )
    }

    @Test
    fun aDragIsCutToWhatFitsInTheArea() {
        val area = Rect(0f, 0f, 200f, 200f)
        val from = Offset(100f, 100f)
        assertEquals(1f, Gestures.reach(from, Offset(50f, 0f), area), 1e-6f)
        assertEquals(0.5f, Gestures.reach(from, Offset(200f, 0f), area), 1e-6f)
        assertEquals(1f / 3, Gestures.reach(from, Offset(-300f, 0f), area), 1e-6f)
        assertEquals(0.25f, Gestures.reach(from, Offset(0f, 400f), area), 1e-6f)
        assertEquals(0.25f, Gestures.reach(from, Offset(100f, -400f), area), 1e-6f)
        // From outside the area, nothing fits.
        assertTrue(Gestures.reach(Offset(250f, 100f), Offset(10f, 0f), area) <= 0f)
    }

    @Test
    fun aPinchIsHorizontalWhereItFitsElseOnTheLineWithTheMostRoom() {
        val screen = Rect(8f, 8f, 392f, 842f)
        val centre = Offset(200f, 425f)
        val (horizontal, roomH) = Gestures.axisFor(centre, screen, 320f)
        assertNear(Offset(1f, 0f), horizontal)
        assertEquals(192f, roomH, 1e-3f)
        val (vertical, roomV) = Gestures.axisFor(centre, screen, 640f)
        assertNear(Offset(0f, 1f), vertical)
        assertEquals(417f, roomV, 1e-3f)
        // In a corner, a diagonal has the most room.
        val s = sqrt(0.5).toFloat()
        val (diagonal, roomD) = Gestures.axisFor(Offset(50f, 50f), Rect(0f, 0f, 400f, 400f), 320f)
        assertNear(Offset(s, s), diagonal)
        assertEquals(50f / s, roomD, 1e-2f)
        // No room outside the box.
        assertEquals(0f, Gestures.roomAlong(Offset(-5f, 50f), Offset(1f, 0f), Rect(0f, 0f, 400f, 400f)), 0f)
        assertPath(listOf(Offset(0f, 10f), Offset(20f, 10f)), Gestures.pair(Offset(10f, 10f), Offset(1f, 0f), 20f))
    }

    @Test
    fun longitudesDifferAcrossTheAntimeridian() {
        assertEquals(-2.0, Gestures.lonDiff(179.0, -179.0), 1e-9)
        assertEquals(2.0, Gestures.lonDiff(-179.0, 179.0), 1e-9)
        assertEquals(0.0, Gestures.lonDiff(10.0, 10.0), 1e-9)
        assertEquals(-180.0, Gestures.lonDiff(180.0, 0.0), 1e-9)
    }

    @Test
    fun theTapeMapsTimesToTheScreen() {
        val tape = Gestures.TapeView(
            needlePx = 200f,
            middlePx = 728f,
            needleMs = 1_200_000,
            stepsMs = (0 until 12).map { it * 300_000L },
            dayEndMs = 3_600_000,
            pxPerMs = 2.0 / 60_000,
            visiblePx = Rect(0f, 716f, 400f, 740f),
            date = LocalDate.of(2025, 12, 21)
        )
        assertEquals(200f, tape.x(1_200_000), 1e-3f)
        assertEquals(202f, tape.x(1_260_000), 1e-3f)
        assertEquals(160f, tape.x(0), 1e-3f)
        assertEquals(300_000L, tape.stepMs)
        assertNull(tape.stepHolding(-1))
        assertEquals(0, tape.stepHolding(0))
        assertEquals(11, tape.stepHolding(3_599_999))
        assertNull(tape.stepHolding(3_600_000))
        assertEquals(150_000L, tape.middleOf(0))
        assertEquals(3_450_000L, tape.middleOf(11))
        assertFalse(tape.atAnEnd)
        val atLast = Gestures.TapeView(200f, 728f, 3_300_000, tape.stepsMs, 3_600_000, tape.pxPerMs, tape.visiblePx, tape.date)
        assertTrue(atLast.atAnEnd)
        val single = Gestures.TapeView(200f, 728f, 0, listOf(0L), 60_000, tape.pxPerMs, tape.visiblePx, tape.date)
        assertEquals(60_000L, single.stepMs)
        assertTrue(single.atAnEnd)
    }

    @Test
    fun theTextsOfTheFailures() {
        assertEquals("384", Gestures.fmt(384.0))
        assertEquals("2.5", Gestures.fmt(2.5))
        assertEquals("1.23", Gestures.fmt(1.234))
        assertEquals("-12.35", Gestures.fmt(-12.345678))
        assertEquals("0", Gestures.fmt(-0.001))
        assertEquals("46.6863° N, 7.8632° E", Gestures.deg(Position(46.6863, 7.8632)))
        assertEquals("33.123457° S, 70.5° W", Gestures.deg(Position(-33.123456789, -70.5)))
        assertEquals("Lauterbrunnen", Gestures.deg(Position(46.5935, 7.9091, "Lauterbrunnen")))
        assertEquals("18:00", Gestures.show(WallTime(LocalTime.of(18, 0), null, false)))
        assertEquals("12:00:05", Gestures.show(WallTime(LocalTime.of(12, 0, 5), null, true)))
        assertEquals("18:00+01:00", Gestures.show(WallTime(LocalTime.of(18, 0), ZoneOffset.ofHours(1), false)))
    }
}
