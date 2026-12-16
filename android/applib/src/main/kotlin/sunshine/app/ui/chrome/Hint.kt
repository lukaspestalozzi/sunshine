package sunshine.app.ui.chrome

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import sunshine.app.AppGraph
import sunshine.app.testhook.TestIds

/** The first-run hint (VIEW-12): the top card until `Got it`; not modal. Package 25 writes it. */
@Composable
fun FirstRunHint(graph: AppGraph, modifier: Modifier = Modifier) {
    Column(
        modifier
            .background(Color.White, RoundedCornerShape(8.dp))
            .testTag(TestIds.FIRST_RUN_HINT)
            .semantics { contentDescription = "Getting started" }
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        FirstRunHintText()
        AttributionMap(graph)
        AttributionElevation(graph)
        FirstRunHintGotIt(graph)
    }
}

/** The hint's text (VIEW-12). */
@Composable
fun FirstRunHintText(modifier: Modifier = Modifier) {
    Text(
        "Drag the map or tap a point to place the crosshair. Drag the timeline to change the time.",
        modifier.testTag(TestIds.FIRST_RUN_HINT_TEXT)
    )
}

/** The hint's button `Got it`: dismisses it for good (VIEW-12). */
@Composable
fun FirstRunHintGotIt(graph: AppGraph, modifier: Modifier = Modifier) {
    Box(
        modifier
            .heightIn(min = 48.dp)
            .testTag(TestIds.FIRST_RUN_HINT_GOT_IT)
            .clickable(role = Role.Button) {}
            .padding(horizontal = 16.dp),
        contentAlignment = Alignment.Center
    ) {
        Text("Got it")
    }
}
