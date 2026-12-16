package sunshine.app.ui.map

import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import sunshine.app.AppGraph
import sunshine.app.testhook.TestIds

/**
 * The `Sun & shade` overlay on the map (OVL-3, OVL-5): one image a step, one pixel a pt of the
 * lattice, nearest neighbour, at the stored opacity, unknown hatched. Package 27 writes it.
 */
@Composable
fun OverlayLayer(graph: AppGraph, modifier: Modifier = Modifier) {
    Box(
        modifier
            .testTag(TestIds.OVERLAY_LAYER)
            .semantics { contentDescription = "Sun and shade" }
    )
}
