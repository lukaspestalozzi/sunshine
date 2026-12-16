package sunshine.app.ui.chrome

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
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
import sunshine.app.state.Page
import sunshine.app.testhook.TestIds

/** The search pill (VIEW-10, VIEW-2): the crosshair's coordinates; a tap opens `Search`. Package 25 writes it. */
@Composable
fun SearchPill(graph: AppGraph, modifier: Modifier = Modifier) {
    Box(
        modifier
            .heightIn(min = 48.dp)
            .background(Color.White, RoundedCornerShape(24.dp))
            .testTag(TestIds.COORDINATES_LABEL)
            .clickable(role = Role.Button) { graph.router.open(Page.SEARCH) }
            .semantics { contentDescription = "Search places" }
            .padding(horizontal = 16.dp),
        contentAlignment = Alignment.CenterStart
    ) {
        CoordinatesText(graph)
    }
}

/** The crosshair's coordinates in the `Coordinates` format (VIEW-10, EARTH-5), every frame. */
@Composable
fun CoordinatesText(graph: AppGraph, modifier: Modifier = Modifier) {
    Text("…", modifier.testTag(TestIds.COORDINATES_TEXT))
}
