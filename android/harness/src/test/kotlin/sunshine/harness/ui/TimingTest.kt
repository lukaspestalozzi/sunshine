package sunshine.harness.ui

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test
import sunshine.app.data.Resolution
import sunshine.app.engine.Work
import sunshine.harness.run.Params
import sunshine.harness.run.StepFailed

/** The pure parts of the timing steps (package 13): the works by their texts, the resolutions, the median. */
class TimingTest {
    @Test
    fun everyWorkOfStepsSection616IsAWorkOfTheApp() {
        assertEquals(Work.entries.size, Params.WORKS.size)
        assertEquals(Work.SUN, Timing.workOf("the sun position, events and day length at the timed view's centre"))
        assertEquals(Work.PERIODS, Timing.workOf("the sun periods at the timed view's centre"))
        assertEquals(Work.DAY_AFTER_PAN, Timing.workOf("the day of the timed view after a pan by half its width to the east"))
        assertEquals(
            Work.FRESH_DAY_AFTER_PAN,
            Timing.workOf("a fresh day of the timed view after a pan by half its width to the east")
        )
        assertThrows(StepFailed::class.java) { Timing.workOf("the weather") }
    }

    @Test
    fun theResolutionIsNormalByDefault() {
        assertEquals(Resolution.NORMAL, Timing.resolution(null))
        assertEquals(Resolution.NORMAL, Timing.resolution("Normal"))
        assertEquals(Resolution.FAST, Timing.resolution("Fast"))
        assertEquals(Resolution.DETAILED, Timing.resolution("Detailed"))
        assertThrows(StepFailed::class.java) { Timing.resolution("Slow") }
    }

    @Test
    fun theMedianIsTheMiddleRun() {
        assertEquals(3L, Timing.median(listOf(5L, 1L, 3L, 9L, 2L)))
        assertEquals(4L, Timing.median(listOf(5L, 3L)))
        assertEquals(7L, Timing.median(listOf(7L)))
        assertEquals(Timing.UNCOUNTED, 2)
        assertEquals(Timing.COUNTED, 5)
    }

    @Test
    fun nanosecondsAreShownAsMilliseconds() {
        assertEquals("0.1", Timing.ms(100_000))
        assertEquals("12.346", Timing.ms(12_345_678))
        assertEquals("0", Timing.ms(0))
    }
}
