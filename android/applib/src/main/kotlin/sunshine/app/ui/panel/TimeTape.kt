package sunshine.app.ui.panel

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import sunshine.app.AppGraph
import sunshine.app.testhook.TestIds
import sunshine.app.testhook.hourLabels
import sunshine.app.testhook.needleTime

/**
 * The time tape (INFO-5): the selected day's strip under a fixed needle, with its hour labels;
 * drag, fling and snap on the toolkit's clock; an adjustable control `Timeline` (the website's
 * decision 10). Package 23 writes it; 26 the strip.
 */
@Composable
fun TimeTape(graph: AppGraph, modifier: Modifier = Modifier) {
    val instant = graph.selection.instant.value
    Box(
        modifier
            .fillMaxWidth()
            .height(56.dp)
            .testTag(TestIds.TIME_TAPE)
            .semantics {
                contentDescription = "Timeline"
                needleTime = instant
                hourLabels = emptyList()
            },
        contentAlignment = Alignment.Center
    ) {
        Strip(graph, Modifier.fillMaxWidth().height(24.dp))
        TapeNeedle(graph, Modifier.align(Alignment.Center))
    }
}

/** The tape's needle, fixed at its centre (INFO-5). */
@Composable
fun TapeNeedle(graph: AppGraph, modifier: Modifier = Modifier) {
    Box(
        modifier
            .width(2.dp)
            .height(40.dp)
            .background(Color(0xFF14202B))
            .testTag(TestIds.TIME_TAPE_NEEDLE)
            .semantics { contentDescription = "Selected time" }
    )
}
