package sunshine.app.ui.panel

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import kotlin.math.ceil
import kotlin.math.max
import sunshine.app.AppGraph
import sunshine.app.testhook.SunshineValues
import sunshine.app.testhook.TestIds
import sunshine.app.testhook.sunState
import sunshine.app.ui.look.Hatching
import sunshine.app.ui.look.Palette
import sunshine.app.ui.look.TypeScale
import sunshine.core.StepState

/** The badge's word for a state (INFO-7). */
fun badgeText(state: StepState): String = when (state) {
    StepState.SUN -> "Sun"
    StepState.SHADE -> "Shade"
    StepState.NIGHT -> "Night"
    StepState.UNKNOWN -> "Unknown"
    StepState.NOT_COMPUTED -> "…"
}

/** The readable state of a step or of the badge (STEPS 10.3): `sun`, `shade`, `night`, `unknown` or `not computed`. */
fun stateValue(state: StepState): String = when (state) {
    StepState.SUN -> SunshineValues.SUN
    StepState.SHADE -> SunshineValues.SHADE
    StepState.NIGHT -> SunshineValues.NIGHT
    StepState.UNKNOWN -> SunshineValues.UNKNOWN
    StepState.NOT_COMPUTED -> SunshineValues.NOT_COMPUTED
}

/**
 * The badge's colours for a state (LOOK-1): Sun with Ink text, Shade and Night with Paper text
 * (white on Shade 6.1:1, on Night 17:1), Fog with Ink text for unknown (hatched ends, LOOK-3)
 * and for not computed yet.
 */
class BadgeLook(val fill: Color, val text: Color, val hatchedEnds: Boolean)

fun badgeLook(state: StepState): BadgeLook = when (state) {
    StepState.SUN -> BadgeLook(Palette.Sun, Palette.Ink, false)
    StepState.SHADE -> BadgeLook(Palette.Shade, Palette.Paper, false)
    StepState.NIGHT -> BadgeLook(Palette.Night, Palette.Paper, false)
    StepState.UNKNOWN -> BadgeLook(Palette.Fog, Palette.Ink, true)
    StepState.NOT_COMPUTED -> BadgeLook(Palette.Fog, Palette.Ink, false)
}

/** Every word the badge can show: its width is that of the widest, so that it never changes (INFO-7). */
private val BADGE_WORDS = StepState.entries.map(::badgeText)

/** The badge's padding on each side, and the hatched end of the unknown badge, in dp. */
private const val BADGE_PADDING_DP = 10

private const val HATCHED_END_DP = 6

/**
 * The state badge (INFO-7): `Sun`, `Shade`, `Night`, `Unknown` or `…` for the state at the
 * crosshair at the selected time (`Point.state`), in the state's colour. Its width is that of the
 * widest word at the current text size, so that it keeps its bounds from one state to the next.
 */
@Composable
fun Badge(graph: AppGraph, modifier: Modifier = Modifier) {
    val state = graph.point.state.value
    val look = badgeLook(state)
    val style = TypeScale.labelLarge
    val measurer = rememberTextMeasurer()
    val shape = RoundedCornerShape(4.dp)
    Box(
        modifier
            // The widest word is measured in layout, not in composition (the measurer keeps its layouts).
            .layout { measurable, constraints ->
                val widest = BADGE_WORDS.maxOf { lineWidth(measurer.measure(it, style)) } + 2 * BADGE_PADDING_DP.dp.roundToPx()
                val width = widest.coerceIn(constraints.minWidth, constraints.maxWidth)
                val placeable = measurable.measure(constraints.copy(minWidth = width, maxWidth = width))
                layout(placeable.width, placeable.height) { placeable.place(0, 0) }
            }
            .clip(shape)
            .background(look.fill, shape)
            .drawBehind {
                if (look.hatchedEnds) {
                    val end = HATCHED_END_DP.dp.toPx()
                    val brush = Hatching.brush(density)
                    drawRect(brush, Offset.Zero, Size(end, size.height))
                    drawRect(brush, Offset(size.width - end, 0f), Size(end, size.height))
                }
            }
            .testTag(TestIds.SUN_STATE)
            .semantics { sunState = stateValue(state) },
        contentAlignment = Alignment.Center
    ) {
        // The word takes the whole width inside the padding, centred: the widest word's line fits.
        Text(
            badgeText(state),
            Modifier.fillMaxWidth().padding(horizontal = BADGE_PADDING_DP.dp, vertical = 4.dp),
            color = look.text,
            style = style,
            textAlign = TextAlign.Center,
            maxLines = 1
        )
    }
}

/** The width that a one-line text needs: its box, or its line's extent where that passes the box by a fraction of a pixel. */
private fun lineWidth(text: TextLayoutResult): Int =
    max(text.size.width, ceil(text.getLineRight(0) - minOf(0f, text.getLineLeft(0))).toInt())
