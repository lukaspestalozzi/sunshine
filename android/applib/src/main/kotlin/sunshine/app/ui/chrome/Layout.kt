package sunshine.app.ui.chrome

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import sunshine.app.AppGraph
import sunshine.app.ui.panel.Panel

/**
 * The floating elements of the map screen (VIEW-10, VIEW-11), inside the safe area: in a column at
 * the top the search pill with the Settings button, the overlay toggle and its status card, the
 * offline notice, the top card and the debug box; at the bottom the location button and the
 * attribution button over the information panel, which is docked to the bottom edge. Package 25
 * writes the layouts of every window (the website's decision 2); until then it is the compact one.
 */
@Composable
fun MapChrome(graph: AppGraph, modifier: Modifier = Modifier) {
    val settings = graph.settings.values.value
    Box(modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing)) {
        Column(
            Modifier.fillMaxWidth().padding(8.dp).align(Alignment.TopCenter),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                SearchPill(graph, Modifier.weight(1f))
                SettingsButton(graph)
            }
            OverlayToggle(graph)
            if (graph.overlay.enabled.value) StatusCard(graph)
            if (!graph.connectivity.online.value) OfflineNotice(graph)
            if (!settings.hintDismissed) FirstRunHint(graph) else AttributionCard(graph)
            if (settings.debug.any) DebugBox(graph)
        }
        Column(Modifier.fillMaxWidth().align(Alignment.BottomCenter)) {
            Row(
                Modifier.fillMaxWidth().padding(8.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End),
                verticalAlignment = Alignment.CenterVertically
            ) {
                LocationButton(graph)
            }
            Panel(graph)
        }
    }
}
