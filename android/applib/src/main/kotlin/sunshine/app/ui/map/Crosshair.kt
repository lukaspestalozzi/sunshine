package sunshine.app.ui.map

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import sunshine.app.AppGraph
import sunshine.app.testhook.TestIds
import sunshine.app.ui.look.Palette

/**
 * The crosshair (VIEW-7): fixed at the centre of the whole map view, system bars included (the map
 * view places it there; `#map` is the whole window), marking the selected location. Four arms of
 * Ink with a gap at the centre, so that the point itself stays visible, each edged with Paper so
 * that it shows on light map tiles as on the overlay's Shade (LOOK-1). It takes no touches: a tap
 * on it is a tap on the map.
 */
@Composable
fun Crosshair(graph: AppGraph, modifier: Modifier = Modifier) {
    Canvas(
        modifier
            .size(SIZE_DP.dp)
            .testTag(TestIds.CROSSHAIR)
            .semantics { contentDescription = "Crosshair" }
    ) {
        arms(Palette.Paper, (INK_DP + 2 * EDGE_DP).dp.toPx(), EDGE_DP.dp.toPx())
        arms(Palette.Ink, INK_DP.dp.toPx(), 0f)
    }
}

/** The four arms from the gap to the edge of the box, [width] wide, each longer by [beyond] at both ends. */
private fun DrawScope.arms(colour: Color, width: Float, beyond: Float) {
    val c = center
    val gap = GAP_DP.dp.toPx() - beyond
    val reach = size.width / 2 - (EDGE_DP.dp.toPx() - beyond)
    for ((dx, dy) in listOf(1f to 0f, -1f to 0f, 0f to 1f, 0f to -1f)) {
        drawLine(colour, c + Offset(dx * gap, dy * gap), c + Offset(dx * reach, dy * reach), width, cap = StrokeCap.Butt)
    }
}

/** The crosshair's box, in dp. */
private const val SIZE_DP = 24

/** The width of an arm, in dp. */
private const val INK_DP = 2

/** The Paper edge around each arm, in dp. */
private const val EDGE_DP = 1

/** The gap at the centre, from the centre to each arm, in dp. */
private const val GAP_DP = 3
