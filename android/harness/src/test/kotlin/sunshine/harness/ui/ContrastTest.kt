package sunshine.harness.ui

import org.junit.Assert.assertEquals
import org.junit.Test

/** WCAG 2's contrast ratio of step 137. */
class ContrastTest {
    @Test
    fun whiteOnBlackIs21To1AndTheOrderDoesNotMatter() {
        assertEquals(21.0, Contrast.ratio(0xFFFFFF, 0x000000), 1e-9)
        assertEquals(21.0, Contrast.ratio(0x000000, 0xFFFFFF), 1e-9)
        assertEquals(1.0, Contrast.ratio(0x777777, 0x777777), 1e-9)
    }

    @Test
    fun theLuminanceFollowsWcag() {
        assertEquals(1.0, Contrast.luminance(0xFFFFFF), 1e-9)
        assertEquals(0.0, Contrast.luminance(0x000000), 1e-9)
        assertEquals(0.2126, Contrast.luminance(0xFF0000), 1e-9)
        // The linear part below 0.04045: 10 / 255 / 12.92 in each channel.
        assertEquals(10 / 255.0 / 12.92, Contrast.luminance(0x0A0A0A), 1e-12)
    }

    @Test
    fun theAppsDarkInkOnWhiteIsAbout16To1() {
        assertEquals(16.52, Contrast.ratio(0x14202B, 0xFFFFFF), 0.01)
        // The WCAG example: #767676 on white is just above 4.5:1.
        assertEquals(4.54, Contrast.ratio(0x767676, 0xFFFFFF), 0.01)
    }
}
