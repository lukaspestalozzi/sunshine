package sunshine.app.ui.chrome

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import sunshine.app.AppGraph
import sunshine.app.testhook.TestIds

/** The debug box (CFG-4): the groups of the debug switches that are on; never scrolls, never covers the crosshair. Package 29 writes it. */
@Composable
fun DebugBox(graph: AppGraph, modifier: Modifier = Modifier) {
    Text(
        "…",
        modifier
            .background(Color.White, RoundedCornerShape(8.dp))
            .testTag(TestIds.DEBUG_BOX)
            .padding(8.dp)
    )
}
