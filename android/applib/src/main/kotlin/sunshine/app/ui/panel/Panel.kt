package sunshine.app.ui.panel

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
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

/**
 * The information panel (INFO-3), top to bottom: the chips, the badge and the headline, the time
 * tape, a footer with the `Details` toggle and the progress, and the details when expanded. Package
 * 23 writes the compact and wide layouts; 26 fills the badge, headline and strip.
 */
@Composable
fun Panel(graph: AppGraph, modifier: Modifier = Modifier) {
    Column(
        modifier
            .fillMaxWidth()
            .background(Color.White)
            .testTag(TestIds.SUN_PANEL)
            .semantics { contentDescription = "Sun information" }
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            DateChip(graph)
            TimeChip(graph)
            NowButton(graph)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Badge(graph)
            Headline(graph)
        }
        TimeTape(graph)
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            DetailsToggle(graph)
            TapeProgress(graph)
        }
        if (graph.settings.values.value.detailsExpanded) Details(graph)
    }
}
