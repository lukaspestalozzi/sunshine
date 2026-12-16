package sunshine.harness.ui

import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import sunshine.harness.run.ScenarioRun
import sunshine.harness.run.StepFailed

/**
 * Contrast ratios of text and icons against their background (step 137, LOOK-5): WCAG 2's ratio
 * (L1 + 0.05) / (L2 + 0.05) of the relative luminances of the foreground and the background that
 * step 136 reads from the shot ([Ink]), the lighter over the darker.
 */
class Contrast(private val run: ScenarioRun) {
    /** The contrast ratio of [node]'s foreground against its background; fails when it has no foreground. */
    fun ratio(node: Node): Double {
        val ink = Pixels(run).ink(node)
        val fg = ink.foreground
            ?: throw StepFailed("$node has no foreground: all of its pixels are its background ${Colours.hex(ink.background)}")
        return ratio(fg, ink.background)
    }

    companion object {
        /** WCAG 2's contrast ratio of two colours (0xRRGGBB), from 1 to 21. */
        fun ratio(a: Int, b: Int): Double {
            val la = luminance(a)
            val lb = luminance(b)
            return (max(la, lb) + 0.05) / (min(la, lb) + 0.05)
        }

        /** WCAG 2's relative luminance of an sRGB colour. */
        fun luminance(c: Int): Double = 0.2126 * linear(Colours.r(c)) + 0.7152 * linear(Colours.g(c)) + 0.0722 * linear(Colours.b(c))

        private fun linear(channel: Int): Double {
            val v = channel / 255.0
            return if (v <= 0.04045) v / 12.92 else ((v + 0.055) / 1.055).pow(2.4)
        }
    }
}
