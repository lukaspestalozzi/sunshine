package sunshine.app.ui.panel

import android.content.Context
import androidx.compose.runtime.mutableStateOf
import androidx.test.core.app.ApplicationProvider
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import sunshine.app.data.FakeClock
import sunshine.app.data.Settings
import sunshine.app.data.ShadeResolution
import sunshine.app.data.StoredSettings
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Clock
import sunshine.app.platform.Platform
import sunshine.app.platform.RealPlatform
import sunshine.app.state.CameraState
import sunshine.app.state.LocationState
import sunshine.app.state.Selection
import sunshine.core.MINUTE_MS
import sunshine.core.dayOf

/**
 * What the time tape does with the selection (INFO-5): the needle at rest, the drag on the nearest
 * step at every move, the stops at the day's first and last step, the release, the fling that ends
 * on a step, a tap, `Earlier` and `Later`; and the hour labels of the days with a clock change.
 */
@RunWith(RobolectricTestRunner::class)
class TapeMotionTest {
    private val context: Context = ApplicationProvider.getApplicationContext()
    private val zurich = ZoneId.of("Europe/Zurich")
    private val clock = FakeClock(at("2025-12-21T12:00"))
    private val platform: Platform = object : Platform by RealPlatform(context) {
        override val clock: Clock = this@TapeMotionTest.clock
    }
    private val overlayOn = mutableStateOf(false)
    private val stored = mutableStateOf(StoredSettings())
    private val selection = Selection(platform, CameraState(platform, Settings(platform), LocationState(platform))).also {
        it.onForeground()
        it.follow(overlayOn, stored)
    }

    /** A fling's motion that runs only when the test says so. */
    private class Flings : TapeMotions {
        class Run(val durationMs: Int, val frame: (Float) -> Unit, val done: () -> Unit) {
            var cancelled = false
        }

        val runs = ArrayList<Run>()

        override fun run(durationMs: Int, frame: (Float) -> Unit, done: () -> Unit): Cancellable {
            val run = Run(durationMs, frame, done)
            runs += run
            return Cancellable { run.cancelled = true }
        }
    }

    private val flings = Flings()

    /** 2 dp a minute at density 2: 4 px a minute. */
    private val scale = 4.0 / MINUTE_MS

    private val tape = TapeMotion(selection).also { it.updateNow() }

    private fun TapeMotion.updateNow() = update(selection.day.value, selection.steps.value, selection.stepMinutes.value, scale, 2f, flings)

    @After
    fun close() = selection.close()

    private fun at(local: String, zone: ZoneId = zurich): Long = LocalDateTime.parse(local).atZone(zone).toInstant().toEpochMilli()

    private fun assertSelected(local: String) = assertEquals(local, at(local), selection.instant.value)

    @Test
    fun theNeedleShowsATimeBetweenStepsAtItsPlaceAndATimeAfterTheLastStepAtTheLast() {
        selection.select(at("2025-12-21T12:02"))
        tape.updateNow()
        assertEquals(at("2025-12-21T12:02").toDouble(), tape.shownMs(selection.instant.value), 0.0)
        selection.select(at("2025-12-21T23:58"))
        tape.updateNow()
        assertEquals(at("2025-12-21T23:55").toDouble(), tape.shownMs(selection.instant.value), 0.0)
    }

    @Test
    fun duringADragTheSelectedTimeIsTheStepNearestTheNeedle() {
        tape.press()
        tape.dragTo(at("2025-12-21T12:22").toDouble())
        assertSelected("2025-12-21T12:20")
        assertEquals(at("2025-12-21T12:22").toDouble(), tape.shownMs(selection.instant.value), 0.0)
        tape.dragTo(at("2025-12-21T12:23").toDouble())
        assertSelected("2025-12-21T12:25")
        tape.release(0f)
        assertSelected("2025-12-21T12:25")
        assertFalse(tape.held)
        assertEquals(at("2025-12-21T12:25").toDouble(), tape.shownMs(selection.instant.value), 0.0)
    }

    @Test
    fun theNeedleStopsAtTheDaysFirstAndLastStep() {
        tape.press()
        tape.dragTo(at("2025-12-22T03:00").toDouble())
        assertSelected("2025-12-21T23:55")
        assertEquals(at("2025-12-21T23:55").toDouble(), tape.shownMs(selection.instant.value), 0.0)
        tape.dragTo(at("2025-12-20T20:00").toDouble())
        assertSelected("2025-12-21T00:00")
        tape.release(0f)
        assertSelected("2025-12-21T00:00")
    }

    @Test
    fun aSlowReleaseStopsOnTheNearestStepAtOnce() {
        tape.press()
        tape.dragTo(at("2025-12-21T13:02:20").toDouble())
        tape.release(49f)
        assertTrue(flings.runs.isEmpty())
        assertSelected("2025-12-21T13:00")
        assertFalse(tape.held)
    }

    @Test
    fun aFlingToTheLeftGlidesToALaterStepAndSlowsDown() {
        tape.press()
        tape.dragTo(at("2025-12-21T12:10").toDouble())
        // 1500 pt/s to the left: 0.3 s, 225 pt of 2 pt a minute, about 112 min later.
        tape.release(-1500f)
        val run = flings.runs.single()
        assertEquals(300, run.durationMs)
        run.frame(0.5f)
        assertTrue(tape.held)
        val half = tape.shownMs(selection.instant.value)
        assertTrue(
            "halfway the needle is between the start and the end: $half",
            half > at("2025-12-21T12:10") && half < at("2025-12-21T14:05")
        )
        assertEquals("the selected time follows the needle", 0L, (selection.instant.value - at("2025-12-21T00:00")) % (5 * MINUTE_MS))
        run.frame(1f)
        run.done()
        assertSelected("2025-12-21T14:05")
        assertFalse(tape.held)
    }

    @Test
    fun aFlingStopsAtTheLastStep() {
        selection.select(at("2025-12-21T23:30"))
        tape.updateNow()
        tape.press()
        tape.dragTo(at("2025-12-21T23:40").toDouble())
        tape.release(-8000f)
        flings.runs.single().let {
            it.frame(1f)
            it.done()
        }
        assertSelected("2025-12-21T23:55")
    }

    @Test
    fun aFingerOnAFlingStopsItOnTheNearestStep() {
        tape.press()
        tape.dragTo(at("2025-12-21T12:10").toDouble())
        tape.release(1500f)
        val run = flings.runs.single()
        run.frame(0.4f)
        assertTrue(tape.press())
        assertTrue(run.cancelled)
        tape.letGo()
        assertFalse(tape.held)
        assertEquals(0L, (selection.instant.value - at("2025-12-21T00:00")) % (5 * MINUTE_MS))
        assertTrue(selection.instant.value < at("2025-12-21T12:10"))
    }

    @Test
    fun anotherSelectionStopsAFlingWhereItIs() {
        tape.press()
        tape.dragTo(at("2025-12-21T12:10").toDouble())
        tape.release(-1500f)
        val run = flings.runs.single()
        run.frame(0.2f)
        selection.now()
        tape.selected(selection.instant.value)
        assertTrue(run.cancelled)
        assertFalse(tape.held)
        assertSelected("2025-12-21T12:00")
    }

    @Test
    fun aTapSelectsTheStepNearestTheTappedPoint() {
        tape.tap(at("2025-12-21T12:11").toDouble())
        assertSelected("2025-12-21T12:10")
        tape.tap(at("2025-12-21T12:12:30").toDouble())
        assertSelected("2025-12-21T12:15")
    }

    @Test
    fun earlierAndLaterMoveByOneStep() {
        assertTrue(tape.later())
        assertSelected("2025-12-21T12:05")
        assertTrue(tape.earlier())
        assertTrue(tape.earlier())
        assertSelected("2025-12-21T11:55")
        selection.select(at("2025-12-21T12:02"))
        assertTrue(tape.later())
        assertSelected("2025-12-21T12:05")
        selection.select(at("2025-12-21T12:02"))
        assertTrue(tape.earlier())
        assertSelected("2025-12-21T12:00")
        selection.select(at("2025-12-21T23:58"))
        assertFalse(tape.later())
        assertTrue(tape.earlier())
        assertSelected("2025-12-21T23:50")
        selection.select(at("2025-12-21T00:00"))
        assertFalse(tape.earlier())
    }

    @Test
    fun withSunAndShadeTheTapesStepIsTheResolutions() {
        stored.value = StoredSettings(shadeResolution = ShadeResolution.FAST)
        overlayOn.value = true
        tape.updateNow()
        assertTrue(tape.later())
        assertSelected("2025-12-21T12:10")
        tape.press()
        tape.dragTo(at("2025-12-21T12:44").toDouble())
        assertSelected("2025-12-21T12:40")
        tape.release(0f)
        assertSelected("2025-12-21T12:40")
    }

    @Test
    fun anOrdinaryDayHasTheHourLabels0To23() {
        assertEquals((0..23).map { it.toString() }, hourLabels(dayOf(LocalDate.of(2025, 12, 21), zurich)))
    }

    @Test
    fun theDayTheClocksGoForwardLacksTheLabel2AndTheDayTheyGoBackRepeatsIt() {
        assertEquals(listOf(0, 1) + (3..23), hourLabels(dayOf(LocalDate.of(2025, 3, 30), zurich)).map { it.toInt() })
        assertEquals(listOf(0, 1, 2, 2) + (3..23), hourLabels(dayOf(LocalDate.of(2025, 10, 26), zurich)).map { it.toInt() })
    }

    @Test
    fun theStripIsTheWholeDayAtTwoDpAMinute() {
        assertEquals(1440 * 4, stripWidthPx(dayOf(LocalDate.of(2025, 12, 21), zurich), 2f))
        assertEquals(1380 * 4, stripWidthPx(dayOf(LocalDate.of(2025, 3, 30), zurich), 2f))
        assertEquals(1500 * 4, stripWidthPx(dayOf(LocalDate.of(2025, 10, 26), zurich), 2f))
        assertEquals(400.0, needleCentrePx(800, 4), 0.0)
        assertEquals(400.0, needleCentrePx(801, 4), 0.0)
        assertEquals(399.5, needleCentrePx(800, 3), 0.0)
    }
}
