package sunshine.app.ui.map

import androidx.compose.ui.Modifier
import sunshine.app.AppGraph

/**
 * The map's gestures (VIEW-6, VIEW-8, design D8 10): drag, fling, pinch about its focus, the app's
 * own double tap (250 ms, 24 pt), the single tap that centres, the two-finger tap, and the zoom
 * actions of LOOK-5. Package 21 writes them; until then the map does not move.
 */
fun Modifier.mapGestures(graph: AppGraph): Modifier = this
