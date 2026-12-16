package sunshine.app.ui.map

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import sunshine.app.AppGraph
import sunshine.app.testhook.TestIds

/**
 * The map (VIEW-6 to VIEW-8, design D4.11): full screen, edge to edge, north-up and flat. It draws,
 * bottom to top: Fog, the map tiles, the overlay, the position dot and its circle, the sun line
 * with its symbol, the crosshair. Package 21 writes the renderer and the gestures; the packages of
 * the layers fill their own files.
 */
@Composable
fun MapView(graph: AppGraph, modifier: Modifier = Modifier) {
    Box(
        modifier
            .fillMaxSize()
            .testTag(TestIds.MAP)
            .semantics { contentDescription = "Map" }
            .mapGestures(graph)
            .background(FOG)
    ) {
        TileLayer(graph, Modifier.fillMaxSize())
        if (graph.overlay.enabled.value) OverlayLayer(graph, Modifier.fillMaxSize())
        if (graph.location.position.value != null) {
            PositionAccuracy(graph, Modifier.align(Alignment.Center))
            PositionDot(graph, Modifier.align(Alignment.Center))
        }
        SunLine(graph, Modifier.align(Alignment.Center))
        Crosshair(graph, Modifier.align(Alignment.Center))
    }
}

/** Fog (LOOK-1): no tile, not computed yet. Package 18's tokens replace it. */
private val FOG = Color(0xFFE1E6EB)
