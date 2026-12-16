package sunshine.app.ui.chrome

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import sunshine.app.AppGraph
import sunshine.app.testhook.TestIds

/** The overlay toggle `Off | Sun & shade` (OVL-1). Package 27 writes it. */
@Composable
fun OverlayToggle(graph: AppGraph, modifier: Modifier = Modifier) {
    Row(
        modifier
            .background(Color.White, RoundedCornerShape(24.dp))
            .testTag(TestIds.OVERLAY_TOGGLE)
            .selectableGroup()
    ) {
        OverlayOptionOff(graph)
        OverlayOptionSunShade(graph)
    }
}

/** The toggle's segment `Off`. */
@Composable
fun OverlayOptionOff(graph: AppGraph, modifier: Modifier = Modifier) {
    Box(
        modifier
            .heightIn(min = 48.dp)
            .testTag(TestIds.OVERLAY_OPTION_OFF)
            .selectable(selected = !graph.overlay.enabled.value, role = Role.RadioButton) {}
            .padding(horizontal = 16.dp),
        contentAlignment = Alignment.Center
    ) {
        Text("Off")
    }
}

/** The toggle's segment `Sun & shade`. */
@Composable
fun OverlayOptionSunShade(graph: AppGraph, modifier: Modifier = Modifier) {
    Box(
        modifier
            .heightIn(min = 48.dp)
            .testTag(TestIds.OVERLAY_OPTION_SUN_SHADE)
            .selectable(selected = graph.overlay.enabled.value, role = Role.RadioButton) {}
            .padding(horizontal = 16.dp),
        contentAlignment = Alignment.Center
    ) {
        Text("Sun & shade")
    }
}
