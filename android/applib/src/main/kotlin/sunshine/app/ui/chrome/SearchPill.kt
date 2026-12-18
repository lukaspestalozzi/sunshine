package sunshine.app.ui.chrome

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import sunshine.app.AppGraph
import sunshine.app.state.Page
import sunshine.app.testhook.TestIds
import sunshine.app.ui.look.Elevation
import sunshine.app.ui.look.MinTouch
import sunshine.app.ui.look.Palette
import sunshine.app.ui.look.Symbol
import sunshine.app.ui.look.SymbolIcon
import sunshine.app.ui.look.TypeScale
import sunshine.core.formatCoords

/** The search pill's shape: fully rounded at its least height. */
private val PillShape = RoundedCornerShape(MinTouch / 2)

/**
 * The search pill (VIEW-10, VIEW-2): a magnifier and the crosshair's coordinates on a floating
 * pill, named `Search places`; a tap opens `Search`. It is as wide as the layout makes it and
 * grows in height when the coordinates wrap.
 */
@Composable
fun SearchPill(graph: AppGraph, modifier: Modifier = Modifier) {
    Row(
        modifier
            .heightIn(min = MinTouch)
            .shadow(Elevation.FLOATING, PillShape)
            .clip(PillShape)
            .background(Palette.Paper)
            .testTag(TestIds.COORDINATES_LABEL)
            .clickable(role = Role.Button) { graph.router.open(Page.SEARCH) }
            .semantics { contentDescription = "Search places" }
            .padding(start = 12.dp, end = 16.dp, top = 12.dp, bottom = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        SymbolIcon(Symbol.SEARCH)
        CoordinatesText(graph)
    }
}

/**
 * The crosshair's coordinates in the `Coordinates` format (VIEW-10, EARTH-5), following the
 * camera every frame; the text wraps rather than being cut off.
 */
@Composable
fun CoordinatesText(graph: AppGraph, modifier: Modifier = Modifier) {
    val format = graph.settings.values.value.coordinates
    val centre = graph.camera.camera.value.center
    Text(formatCoords(centre, format), modifier.testTag(TestIds.COORDINATES_TEXT), style = TypeScale.bodyLarge, color = Palette.Ink)
}
