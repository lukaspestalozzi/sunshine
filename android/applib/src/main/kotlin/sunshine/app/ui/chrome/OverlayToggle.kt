package sunshine.app.ui.chrome

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import sunshine.app.AppGraph
import sunshine.app.testhook.TestIds
import sunshine.app.ui.look.Elevation
import sunshine.app.ui.look.MinTouch
import sunshine.app.ui.look.Palette
import sunshine.app.ui.look.TypeScale

/**
 * The overlay toggle `Off | Sun & shade` (OVL-1): two segments of one group, each at least 48 pt
 * square, the selected one Sun with Ink text, the other Paper (LOOK-1), on a floating pill.
 *
 * A launch (STATE-3) starts with `Off`: at the toggle's first showing in an activity that the
 * platform did not restore, the overlay is set `Off` (`OverlayEngine.launch`). A return after the
 * platform ended the app finds the toggle's saved state and keeps the choice that `Saved` put back
 * (VIEW-4); so does a change of the layout, which keeps the toggle in its slot.
 */
@Composable
fun OverlayToggle(graph: AppGraph, modifier: Modifier = Modifier) {
    val shown = rememberSaveable { booleanArrayOf(false) }
    if (!shown[0]) {
        SideEffect {
            if (!shown[0]) {
                shown[0] = true
                graph.overlay.launch()
            }
        }
    }
    Row(
        modifier
            .shadow(Elevation.FLOATING, ToggleShape)
            .clip(ToggleShape)
            .background(Palette.Paper)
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
    Segment("Off", !graph.overlay.enabled.value, modifier.testTag(TestIds.OVERLAY_OPTION_OFF)) { graph.overlay.setEnabled(false) }
}

/** The toggle's segment `Sun & shade`. */
@Composable
fun OverlayOptionSunShade(graph: AppGraph, modifier: Modifier = Modifier) {
    Segment("Sun & shade", graph.overlay.enabled.value, modifier.testTag(TestIds.OVERLAY_OPTION_SUN_SHADE)) {
        graph.overlay.setEnabled(true)
    }
}

/** One segment: a radio button of the group, Sun when [selected]. */
@Composable
private fun Segment(label: String, selected: Boolean, modifier: Modifier, onSelect: () -> Unit) {
    Box(
        modifier
            .heightIn(min = MinTouch)
            .widthIn(min = MinTouch)
            .background(if (selected) Palette.Sun else Palette.Paper)
            .selectable(selected = selected, role = Role.RadioButton, onClick = onSelect)
            .padding(horizontal = 16.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(label, color = Palette.Ink, style = TypeScale.labelLarge)
    }
}

private val ToggleShape = RoundedCornerShape(24.dp)
