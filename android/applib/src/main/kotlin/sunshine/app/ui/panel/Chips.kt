package sunshine.app.ui.panel

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import sunshine.app.AppGraph
import sunshine.app.state.Dialog
import sunshine.app.testhook.TestIds
import sunshine.app.ui.look.SecondaryButton
import sunshine.core.formatDateChip
import sunshine.core.formatTimeChip

// The row at the panel's top (INFO-3, INFO-4): the date chip, the time chip and `Now`, each a
// button of at least 48 × 48 dp (LOOK-5) whose label wraps rather than being cut at a large font
// scale. The texts are English whatever the device's language (PRIN-7).

/** The date chip (INFO-4): `Sunday 21 Dec`, with the year where it is not the current one; a tap opens the date dialog. */
@Composable
fun DateChip(graph: AppGraph, modifier: Modifier = Modifier) {
    val text = formatDateChip(graph.selection.day.value, graph.selection.currentYear.value)
    SecondaryButton(text, { graph.router.openDialog(Dialog.Date) }, modifier.testTag(TestIds.DATE_BUTTON))
}

/** The time chip (INFO-4): `HH:mm`, with the UTC offset on a day whose offset changes; a tap opens the clock dialog. */
@Composable
fun TimeChip(graph: AppGraph, modifier: Modifier = Modifier) {
    val text = formatTimeChip(graph.selection.instant.value, graph.selection.day.value)
    SecondaryButton(text, { graph.router.openDialog(Dialog.Time) }, modifier.testTag(TestIds.SELECTED_TIME))
}

/** `Now` (INFO-4): selects the current time, truncated to the minute (on its step with `Sun & shade`, INFO-5). */
@Composable
fun NowButton(graph: AppGraph, modifier: Modifier = Modifier) {
    SecondaryButton("Now", { graph.selection.now() }, modifier.testTag(TestIds.NOW_BUTTON))
}
