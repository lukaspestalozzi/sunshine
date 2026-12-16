package sunshine.app.ui.panel

import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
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
import sunshine.app.state.Dialog
import sunshine.app.testhook.TestIds

/** The date chip (INFO-4): `Sunday 21 Dec`; a tap opens the date dialog. Package 23 writes it. */
@Composable
fun DateChip(graph: AppGraph, modifier: Modifier = Modifier) {
    Chip("…", modifier.testTag(TestIds.DATE_BUTTON)) { graph.router.openDialog(Dialog.Date) }
}

/** The time chip (INFO-4): `HH:mm`, with the UTC offset on a day whose offset changes; a tap opens the clock dialog. */
@Composable
fun TimeChip(graph: AppGraph, modifier: Modifier = Modifier) {
    Chip("…", modifier.testTag(TestIds.SELECTED_TIME)) { graph.router.openDialog(Dialog.Time) }
}

/** `Now` (INFO-4): selects the current time, truncated to the minute. */
@Composable
fun NowButton(graph: AppGraph, modifier: Modifier = Modifier) {
    Chip("Now", modifier.testTag(TestIds.NOW_BUTTON)) {}
}

@Composable
private fun Chip(text: String, modifier: Modifier, onClick: () -> Unit) {
    Box(
        modifier
            .heightIn(min = 48.dp)
            .border(1.dp, Color(0xFF14202B), RoundedCornerShape(24.dp))
            .clickable(role = Role.Button, onClick = onClick)
            .padding(horizontal = 16.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(text)
    }
}
