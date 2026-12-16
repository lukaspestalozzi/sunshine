package sunshine.harness.steps

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import sunshine.harness.run.TextTolerance

/** Step 102's tolerances (STEPS.md 3.3 `{text-tolerance}`): every other character exactly. */
class TextCompareTest {
    private val time = TextTolerance(TextTolerance.Kind.TIME_MIN, 2.0)
    private val number = TextTolerance(TextTolerance.Kind.NUMBER, 2.0)
    private val percent = TextTolerance(TextTolerance.Kind.NUMBER_PERCENT, 10.0)

    @Test
    fun eachTimeWithinItsMinutes() {
        assertTrue(TextCompare.equalWithin("Sunshine 10:09–14:51", "Sunshine 10:11–14:49", time))
        assertFalse(TextCompare.equalWithin("Sunshine 10:09–14:51", "Sunshine 10:12–14:51", time))
        // Across midnight.
        assertTrue(TextCompare.equalWithin("Sunset 23:59", "Sunset 0:01", time))
        // The other text exactly, and as many times.
        assertFalse(TextCompare.equalWithin("Sunshine 10:09–14:51", "Sunrise 10:09–14:51", time))
        assertFalse(TextCompare.equalWithin("Sunshine 10:09–14:51", "Sunshine 10:09", time))
    }

    @Test
    fun eachNumberWithinItsValueOrItsPercent() {
        assertTrue(TextCompare.equalWithin("Altitude 568 m", "Altitude 570 m", number))
        assertFalse(TextCompare.equalWithin("Altitude 568 m", "Altitude 571 m", number))
        assertTrue(TextCompare.equalWithin("Altitude -5 m", "Altitude −7 m", number))
        assertTrue(TextCompare.equalWithin("Distance 100 m", "Distance 110 m", percent))
        assertFalse(TextCompare.equalWithin("Distance 100 m", "Distance 111 m", percent))
        assertFalse(TextCompare.equalWithin("Altitude 568 m", "Altitude 568 ft", number))
    }
}
