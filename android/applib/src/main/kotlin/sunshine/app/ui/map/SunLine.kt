package sunshine.app.ui.map

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.State
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sin
import sunshine.app.AppGraph
import sunshine.app.testhook.SunshineValues
import sunshine.app.testhook.TestIds
import sunshine.app.testhook.sunLineAzimuth
import sunshine.app.testhook.sunLineLength
import sunshine.app.testhook.sunLineStyle
import sunshine.app.testhook.symbolFill
import sunshine.app.ui.look.Hatching
import sunshine.app.ui.look.Palette
import sunshine.core.StepState

/**
 * The boxes of the floating elements over the map as the chrome last placed them, in px of the map
 * screen, which the map view shares (`MapScreen`): the sun line stops before them (INFO-10). The
 * chrome's layout writes them (`ChromePolicy`); the sun line reads them.
 */
class ChromeBoxes {
    private val current = mutableStateOf<List<Rect>>(emptyList())

    /** The boxes; empty before the first layout of the chrome. */
    val boxes: State<List<Rect>> = current

    /** The chrome placed its elements at [rects]: a change reaches the sun line. Main thread. */
    fun placed(rects: List<Rect>) {
        if (rects != current.value) current.value = rects
    }
}

/** The chrome's boxes for the sun line, provided by the map screen; null where no chrome is shown. */
val LocalChromeBoxes = staticCompositionLocalOf<ChromeBoxes?> { null }

/** The sun symbol's diameter, and the room kept between it and a floating element or the map's edge, in pt. */
const val SUN_SYMBOL_PT = 16f

const val SUN_LINE_CLEARANCE_PT = 4f

/** The sun line's length as a part of the map's shorter side, where nothing is in the way: two ninths (INFO-10). */
const val SUN_LINE_FRACTION = 2.0 / 9.0

/** The line's Ink width and its Paper halo's whole width, in pt: the halo is at most 3 pt from the line's axis. */
private const val LINE_PT = 2f

private const val HALO_PT = 5f

/** The sun line's style for the badge's state (INFO-10): solid in sun, dashed in shade and at night, dotted when unknown or not computed. */
fun sunLineStyle(state: StepState): String = when (state) {
    StepState.SUN -> SunshineValues.SOLID
    StepState.SHADE, StepState.NIGHT -> SunshineValues.DASHED
    StepState.UNKNOWN, StepState.NOT_COMPUTED -> SunshineValues.DOTTED
}

/** The sun symbol's fill for the badge's state (INFO-10): Sun, empty (Paper), Night, hatched or Fog. */
fun symbolFillOf(state: StepState): String = when (state) {
    StepState.SUN -> SunshineValues.SUN
    StepState.SHADE -> SunshineValues.EMPTY
    StepState.NIGHT -> SunshineValues.NIGHT
    StepState.UNKNOWN -> SunshineValues.HATCHED
    StepState.NOT_COMPUTED -> SunshineValues.FOG
}

/**
 * The sun line's length in px from the crosshair, the centre of a map of [widthPx] × [heightPx],
 * to the centre of the sun symbol, towards [azimuthDeg] with north up (INFO-10): two ninths of
 * the shorter side, shortened so that the symbol and [clearancePx] around it stay off every box of
 * [obstacles] and inside the map. A box that already holds the crosshair within that clearance
 * cannot be avoided and is left out. Never negative.
 */
fun sunLineLengthPx(
    widthPx: Float,
    heightPx: Float,
    azimuthDeg: Double,
    obstacles: List<Rect>,
    symbolRadiusPx: Float,
    clearancePx: Float
): Float {
    val a = Math.toRadians(azimuthDeg)
    val dx = sin(a)
    val dy = -cos(a)
    val cx = widthPx / 2.0
    val cy = heightPx / 2.0
    val reach = symbolRadiusPx + clearancePx
    var length = min(widthPx, heightPx) * SUN_LINE_FRACTION
    // The map's edges.
    if (abs(dx) > EPSILON) length = min(length, ((if (dx > 0) widthPx - cx else cx) - reach) / abs(dx))
    if (abs(dy) > EPSILON) length = min(length, ((if (dy > 0) heightPx - cy else cy) - reach) / abs(dy))
    // The floating elements, each grown by the symbol's reach: where the ray from the crosshair enters it.
    for (box in obstacles) {
        val entry = entryOf(cx, cy, dx, dy, box.left - reach, box.top - reach, box.right + reach, box.bottom + reach) ?: continue
        length = min(length, entry)
    }
    return max(0.0, length).toFloat()
}

/** Where the ray from (cx, cy) along (dx, dy) enters the box, as a distance ≥ 0; null where it misses it or starts inside. */
private fun entryOf(cx: Double, cy: Double, dx: Double, dy: Double, left: Float, top: Float, right: Float, bottom: Float): Double? {
    var near = Double.NEGATIVE_INFINITY
    var far = Double.POSITIVE_INFINITY
    for ((c, d, lo, hi) in listOf(Slab(cx, dx, left.toDouble(), right.toDouble()), Slab(cy, dy, top.toDouble(), bottom.toDouble()))) {
        if (abs(d) <= EPSILON) {
            if (c < lo || c > hi) return null
            continue
        }
        val t1 = (lo - c) / d
        val t2 = (hi - c) / d
        near = max(near, min(t1, t2))
        far = min(far, max(t1, t2))
    }
    if (near > far || far < 0.0 || near < 0.0) return null
    return near
}

private data class Slab(val c: Double, val d: Double, val lo: Double, val hi: Double)

private const val EPSILON = 1e-9

/**
 * The sun line from the crosshair towards the sun's azimuth, north up, with the sun symbol at its
 * end (INFO-10, INFO-11): about two ninths of the map's shorter side long, stopping before the
 * floating elements ([LocalChromeBoxes]); solid in sun, dashed in shade and at night, dotted when
 * unknown or not computed yet (`Point.state`, the badge's state). It follows the crosshair and the
 * selected time at once (`Point.sun`). Ink on a Paper halo, so that it reads on any map.
 */
@Composable
fun SunLine(graph: AppGraph, modifier: Modifier = Modifier) {
    val sun = graph.point.sun.value ?: return
    val state = graph.point.state.value
    val obstacles = LocalChromeBoxes.current?.boxes?.value ?: emptyList()
    val density = LocalDensity.current.density
    BoxWithConstraints(modifier.fillMaxSize()) {
        val widthPx = constraints.maxWidth.toFloat()
        val heightPx = constraints.maxHeight.toFloat()
        val lengthPx = sunLineLengthPx(
            widthPx,
            heightPx,
            sun.azimuthDeg,
            obstacles,
            SUN_SYMBOL_PT / 2 * density,
            SUN_LINE_CLEARANCE_PT * density
        )
        val a = Math.toRadians(sun.azimuthDeg)
        val start = Offset(widthPx / 2, heightPx / 2)
        val end = start + Offset((sin(a) * lengthPx).toFloat(), (-cos(a) * lengthPx).toFloat())
        val halfPx = HALO_PT / 2 * density
        val left = (min(start.x, end.x) - halfPx).roundToInt()
        val top = (min(start.y, end.y) - halfPx).roundToInt()
        val right = (max(start.x, end.x) + halfPx).roundToInt()
        val bottom = (max(start.y, end.y) + halfPx).roundToInt()
        val style = sunLineStyle(state)
        Canvas(
            Modifier
                .offset { IntOffset(left, top) }
                .size(((right - left) / density).dp, ((bottom - top) / density).dp)
                .testTag(TestIds.SUN_LINE)
                .semantics {
                    contentDescription = "Sun direction"
                    sunLineStyle = style
                    sunLineAzimuth = sun.azimuthDeg
                    sunLineLength = (lengthPx / density).toDouble()
                }
        ) {
            val from = start - Offset(left.toFloat(), top.toFloat())
            val to = end - Offset(left.toFloat(), top.toFloat())
            line(Palette.Paper, from, to, HALO_PT.dp.toPx(), style)
            line(Palette.Ink, from, to, LINE_PT.dp.toPx(), style)
        }
        val radiusPx = SUN_SYMBOL_PT / 2 * density
        SunSymbol(graph, Modifier.offset { IntOffset((end.x - radiusPx).roundToInt(), (end.y - radiusPx).roundToInt()) })
    }
}

/** One stroke of the line in [style]: dashes 8 pt with gaps of 6 pt, dots every 6 pt. */
private fun DrawScope.line(colour: Color, from: Offset, to: Offset, width: Float, style: String) {
    when (style) {
        SunshineValues.SOLID -> drawLine(colour, from, to, width, StrokeCap.Butt)

        SunshineValues.DASHED ->
            drawLine(colour, from, to, width, StrokeCap.Butt, PathEffect.dashPathEffect(floatArrayOf(8.dp.toPx(), 6.dp.toPx())))

        else ->
            drawLine(colour, from, to, width, StrokeCap.Round, PathEffect.dashPathEffect(floatArrayOf(0.01f, 6.dp.toPx())))
    }
}

/**
 * The sun symbol at the end of the sun line (INFO-10): a disc with an Ink edge, filled Sun where
 * the badge reads `Sun`, empty for `Shade`, Night for `Night`, hatched for `Unknown` (LOOK-3) and
 * Fog for `…`.
 */
@Composable
fun SunSymbol(graph: AppGraph, modifier: Modifier = Modifier) {
    val state = graph.point.state.value
    val fill = symbolFillOf(state)
    Canvas(
        modifier
            .size(SUN_SYMBOL_PT.dp)
            .testTag(TestIds.SUN_SYMBOL)
            .semantics {
                contentDescription = "Sun"
                symbolFill = fill
            }
    ) {
        when (state) {
            StepState.SUN -> drawCircle(Palette.Sun)
            StepState.SHADE -> drawCircle(Palette.Paper)
            StepState.NIGHT -> drawCircle(Palette.Night)
            StepState.UNKNOWN -> drawCircle(Hatching.brush(density))
            StepState.NOT_COMPUTED -> drawCircle(Palette.Fog)
        }
        drawCircle(Palette.Ink, radius = size.minDimension / 2 - 0.75.dp.toPx(), style = Stroke(1.5.dp.toPx()))
    }
}
