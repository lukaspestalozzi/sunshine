package sunshine.app.ui.map

import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import sunshine.app.AppGraph

/**
 * OpenTopoMap's tiles (VIEW-6, SRC-1): the zoom that fits, parents or children while a tile loads,
 * a failed tile as Fog, each frame reported to the hook. Package 21 writes it; until then no tile
 * is drawn.
 */
@Composable
fun TileLayer(graph: AppGraph, modifier: Modifier = Modifier) {
    Box(modifier)
}
