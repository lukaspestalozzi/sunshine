package sunshine.app.ui.chrome

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import sunshine.app.AppGraph
import sunshine.app.testhook.TestIds
import sunshine.app.ui.look.FloatingCard
import sunshine.app.ui.look.Palette
import sunshine.app.ui.look.TextAction
import sunshine.app.ui.look.TypeScale

/** The first-run hint's text (VIEW-12). */
const val FIRST_RUN_HINT_TEXT = "Drag the map or tap a point to place the crosshair. Drag the timeline to change the time."

/**
 * The first-run hint (VIEW-12): the top card from the first launch until `Got it`, a card
 * labelled `Getting started` (the website's decision 14) with the hint's text, the attribution
 * lines with their links and `Got it`. It is not modal: the map, the timeline and the other
 * controls work while it shows. Its content scrolls when the layout gives it less than its height
 * (VIEW-11). [onDismiss] runs after `Got it` has dismissed it.
 */
@Composable
fun FirstRunHint(graph: AppGraph, modifier: Modifier = Modifier, onDismiss: () -> Unit = {}) {
    FloatingCard(modifier.testTag(TestIds.FIRST_RUN_HINT).semantics { contentDescription = "Getting started" }) {
        Column(
            Modifier.heightIn(
                max = CardMaxHeight
            ).verticalScroll(rememberScrollState()).padding(start = 16.dp, end = 8.dp, top = 12.dp, bottom = 4.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            FirstRunHintText(Modifier.padding(end = 8.dp))
            Column(Modifier.padding(end = 8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                AttributionMap(graph)
                AttributionElevation(graph)
            }
            FirstRunHintGotIt(graph, Modifier.align(Alignment.End), onDismiss)
        }
    }
}

/** The hint's text (VIEW-12): body text, wrapping, never cut off. */
@Composable
fun FirstRunHintText(modifier: Modifier = Modifier) {
    Text(FIRST_RUN_HINT_TEXT, modifier.testTag(TestIds.FIRST_RUN_HINT_TEXT), style = TypeScale.bodyLarge, color = Palette.Ink)
}

/** The hint's button `Got it`: dismisses the hint for good (VIEW-12, STATE-4), then runs [onDismiss]. */
@Composable
fun FirstRunHintGotIt(graph: AppGraph, modifier: Modifier = Modifier, onDismiss: () -> Unit = {}) {
    TextAction(
        "Got it",
        onClick = {
            graph.settings.update { it.copy(hintDismissed = true) }
            onDismiss()
        },
        modifier = modifier.testTag(TestIds.FIRST_RUN_HINT_GOT_IT)
    )
}
