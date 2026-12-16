package sunshine.app.ui.map

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import sunshine.app.AppGraph
import sunshine.app.testhook.SunshineValues
import sunshine.app.testhook.TestIds
import sunshine.app.testhook.sunLineAzimuth
import sunshine.app.testhook.sunLineLength
import sunshine.app.testhook.sunLineStyle
import sunshine.app.testhook.symbolFill

/**
 * The sun line from the crosshair towards the sun, with the sun symbol at its end (INFO-10): solid
 * in sun, dashed in shade and at night, dotted when unknown or not computed yet. Package 26 draws it;
 * until then it is dotted, pointing north, with a Fog symbol.
 */
@Composable
fun SunLine(graph: AppGraph, modifier: Modifier = Modifier) {
    Box(modifier.size(LENGTH_DP.dp * 2), contentAlignment = Alignment.Center) {
        Canvas(
            Modifier
                .size(2.dp, LENGTH_DP.dp)
                .offset(y = -(LENGTH_DP / 2).dp)
                .testTag(TestIds.SUN_LINE)
                .semantics {
                    contentDescription = "Sun direction"
                    sunLineStyle = SunshineValues.DOTTED
                    sunLineAzimuth = 0.0
                    sunLineLength = LENGTH_DP.toDouble()
                }
        ) {
            drawLine(
                Color(0xFF14202B),
                Offset(size.width / 2, 0f),
                Offset(size.width / 2, size.height),
                size.width,
                pathEffect = PathEffect.dashPathEffect(floatArrayOf(2.dp.toPx(), 4.dp.toPx()))
            )
        }
        SunSymbol(graph, Modifier.offset(y = -LENGTH_DP.dp))
    }
}

/** The sun symbol at the end of the sun line (INFO-10). */
@Composable
fun SunSymbol(graph: AppGraph, modifier: Modifier = Modifier) {
    Canvas(
        modifier
            .size(16.dp)
            .testTag(TestIds.SUN_SYMBOL)
            .semantics {
                contentDescription = "Sun"
                symbolFill = SunshineValues.FOG
            }
    ) {
        drawCircle(Color(0xFFE1E6EB))
        drawCircle(Color(0xFF14202B), style = Stroke(1.5.dp.toPx()))
    }
}

/** The sun line's length in dp until package 26 computes it. */
private const val LENGTH_DP = 60
