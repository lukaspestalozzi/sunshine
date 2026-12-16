package sunshine.app.ui.look

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.LinearGradientShader
import androidx.compose.ui.graphics.ShaderBrush
import androidx.compose.ui.graphics.TileMode
import kotlin.math.floor
import kotlin.math.sqrt

/**
 * The unknown hatching of LOOK-3 and the website's decision 11: stripes of [Palette.Hatch] on
 * [Palette.Fog], 2 pt of stripe in every 8 pt measured across the stripes, at 45°, the same on the
 * map, in the legend and on the tape's strip. The stripes run from the lower left to the upper
 * right: a point (x, y) in pt, y down, lies on a stripe when the distance (x + y) / √2 from the
 * line through the pattern's origin, taken modulo [PERIOD_PT], is below [STRIPE_PT].
 *
 * The edges are hard: every pixel is either Hatch or Fog, so that no antialiased edge comes
 * within reach of Fog alone (package 13's note on step 146). On the map the pattern is fixed to
 * the terrain: the map passes the screen position of a world point that does not move, so the
 * stripes run on across cells and steps.
 */
object Hatching {
    /** The period across the stripes, in pt. */
    const val PERIOD_PT = 8f

    /** The width of a stripe across it, in pt. */
    const val STRIPE_PT = 2f

    /** Whether the point at ([xPt], [yPt]) pt from the pattern's origin lies on a stripe. */
    fun stripeAt(xPt: Double, yPt: Double): Boolean {
        val across = (xPt + yPt) / SQRT2
        val phase = across - floor(across / PERIOD_PT) * PERIOD_PT
        return phase < STRIPE_PT
    }

    /** The colour at ([xPt], [yPt]) pt from the pattern's origin, for images drawn pixel by pixel. */
    fun colourAt(xPt: Double, yPt: Double, stripes: Color = Palette.Hatch, ground: Color = Palette.Fog): Color =
        if (stripeAt(xPt, yPt)) stripes else ground

    /**
     * The hatching as a brush for a density of [density] px per pt, its origin at [originPx] on
     * the canvas: a linear gradient along the diagonal (1, 1) of one period's length, with hard
     * stops, repeated. [stripes] and [ground] change the colours where a layer's opacity asks for
     * it; the pattern stays.
     */
    fun brush(density: Float, originPx: Offset = Offset.Zero, stripes: Color = Palette.Hatch, ground: Color = Palette.Fog): Brush {
        val leg = PERIOD_PT * density / SQRT2.toFloat()
        val stop = STRIPE_PT / PERIOD_PT
        return ShaderBrush(
            LinearGradientShader(
                from = originPx,
                to = Offset(originPx.x + leg, originPx.y + leg),
                colors = listOf(stripes, stripes, ground, ground),
                colorStops = listOf(0f, stop, stop, 1f),
                tileMode = TileMode.Repeated
            )
        )
    }

    private val SQRT2 = sqrt(2.0)
}
