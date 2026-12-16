package sunshine.app.ui.chrome

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import sunshine.app.AppGraph
import sunshine.app.testhook.SunshineValues
import sunshine.app.testhook.TestIds
import sunshine.app.testhook.iconState
import sunshine.app.testhook.symbol

/** The location button (POS-1): idle, waiting with its pulse, ready. Package 28 writes it. */
@Composable
fun LocationButton(graph: AppGraph, modifier: Modifier = Modifier) {
    Box(
        modifier
            .size(48.dp)
            .background(Color.White, CircleShape)
            .testTag(TestIds.LOCATION_BUTTON)
            .clickable(role = Role.Button) {}
            .semantics {
                contentDescription = "My location"
                symbol = SunshineValues.LOCATION_SEARCHING
                iconState = SunshineValues.STEADY
            },
        contentAlignment = Alignment.Center
    ) {
        Text("◎", Modifier.clearAndSetSemantics {})
    }
}

/** A location notice (POS-2, POS-3) above the panel: a short notice, no dialog, announced politely. */
@Composable
fun LocationNotice(graph: AppGraph, modifier: Modifier = Modifier) {
    Row(
        modifier
            .background(Color.White, RoundedCornerShape(8.dp))
            .testTag(TestIds.LOCATION_NOTICE)
            .semantics { liveRegion = LiveRegionMode.Polite }
            .padding(horizontal = 12.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text("…")
        LocationNoticeAction(graph)
    }
}

/** The notice's action `Settings` (POS-2): opens the system settings. */
@Composable
fun LocationNoticeAction(graph: AppGraph, modifier: Modifier = Modifier) {
    Box(
        modifier
            .heightIn(min = 48.dp)
            .testTag(TestIds.LOCATION_NOTICE_ACTION)
            .clickable(role = Role.Button) {}
            .padding(horizontal = 12.dp),
        contentAlignment = Alignment.Center
    ) {
        Text("Settings")
    }
}
