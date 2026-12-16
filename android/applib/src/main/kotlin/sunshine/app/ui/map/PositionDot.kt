package sunshine.app.ui.map

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import sunshine.app.AppGraph
import sunshine.app.testhook.SunshineValues
import sunshine.app.testhook.TestIds
import sunshine.app.testhook.positionAge

/** The position dot (POS-4): Here while fresh, Stale while old, no direction. Package 28 draws it at the position. */
@Composable
fun PositionDot(graph: AppGraph, modifier: Modifier = Modifier) {
    Canvas(
        modifier
            .size(16.dp)
            .testTag(TestIds.POSITION_DOT)
            .semantics {
                contentDescription = "Your position"
                positionAge = SunshineValues.FRESH
            }
    ) {
        drawCircle(Color(0xFFD42A20))
    }
}

/** The dot's accuracy circle (POS-4). Package 28 draws it with the position's accuracy. */
@Composable
fun PositionAccuracy(graph: AppGraph, modifier: Modifier = Modifier) {
    Canvas(
        modifier
            .size(48.dp)
            .testTag(TestIds.POSITION_ACCURACY)
            .semantics { contentDescription = "Position accuracy" }
    ) {
        drawCircle(Color(0xFFD42A20), style = Stroke(1.dp.toPx()))
    }
}
