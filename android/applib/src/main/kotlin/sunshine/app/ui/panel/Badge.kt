package sunshine.app.ui.panel

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import sunshine.app.AppGraph
import sunshine.app.testhook.SunshineValues
import sunshine.app.testhook.TestIds
import sunshine.app.testhook.sunState

/** The state badge (INFO-7): `Sun`, `Shade`, `Night`, `Unknown` or `…`. Package 26 writes it. */
@Composable
fun Badge(graph: AppGraph, modifier: Modifier = Modifier) {
    Text(
        "…",
        modifier
            .background(Color(0xFFE1E6EB), RoundedCornerShape(4.dp))
            .testTag(TestIds.SUN_STATE)
            .semantics { sunState = SunshineValues.NOT_COMPUTED }
            .padding(horizontal = 8.dp, vertical = 4.dp)
    )
}
