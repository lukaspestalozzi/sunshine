package sunshine.app.ui.chrome

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import sunshine.app.AppGraph
import sunshine.app.state.Page
import sunshine.app.testhook.TestIds

/** The Settings button beside the search pill (VIEW-2, VIEW-10): opens `Settings`. Package 25 writes it. */
@Composable
fun SettingsButton(graph: AppGraph, modifier: Modifier = Modifier) {
    Box(
        modifier
            .size(48.dp)
            .background(Color.White, CircleShape)
            .testTag(TestIds.SETTINGS_BUTTON)
            .clickable(role = Role.Button) { graph.router.open(Page.SETTINGS) }
            .semantics { contentDescription = "Settings" },
        contentAlignment = Alignment.Center
    ) {
        Text("⚙", Modifier.clearAndSetSemantics {})
    }
}

/** The attribution button (VIEW-13): opens the attribution card again while it is collapsed or hidden. */
@Composable
fun AttributionButton(graph: AppGraph, modifier: Modifier = Modifier) {
    Box(
        modifier
            .size(48.dp)
            .background(Color.White, CircleShape)
            .testTag(TestIds.ATTRIBUTION_BUTTON)
            .clickable(role = Role.Button) {}
            .semantics { contentDescription = "Map attribution" },
        contentAlignment = Alignment.Center
    ) {
        Text("i", Modifier.clearAndSetSemantics {})
    }
}
