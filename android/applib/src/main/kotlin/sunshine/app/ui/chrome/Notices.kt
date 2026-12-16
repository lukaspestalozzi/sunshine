package sunshine.app.ui.chrome

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import sunshine.app.AppGraph
import sunshine.app.testhook.TestIds

/** The offline notice (STATE-2): not an error, blocks nothing, announced politely. Package 25 writes it. */
@Composable
fun OfflineNotice(graph: AppGraph, modifier: Modifier = Modifier) {
    Text(
        "You are offline. Map tiles may be missing.",
        modifier
            .background(Color.White, RoundedCornerShape(8.dp))
            .testTag(TestIds.OFFLINE_NOTICE)
            .semantics { liveRegion = LiveRegionMode.Polite }
            .padding(12.dp)
    )
}
