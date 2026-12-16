package sunshine.app.ui.map

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import sunshine.app.AppGraph
import sunshine.app.testhook.TestIds

/** The crosshair at the centre of the whole map view (VIEW-7). Package 21 draws it. */
@Composable
fun Crosshair(graph: AppGraph, modifier: Modifier = Modifier) {
    Canvas(
        modifier
            .size(24.dp)
            .testTag(TestIds.CROSSHAIR)
            .semantics { contentDescription = "Crosshair" }
    ) {
        val ink = Color(0xFF14202B)
        val width = 2.dp.toPx()
        drawLine(ink, Offset(size.width / 2, 0f), Offset(size.width / 2, size.height), width)
        drawLine(ink, Offset(0f, size.height / 2), Offset(size.width, size.height / 2), width)
    }
}
