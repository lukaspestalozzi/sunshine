package sunshine.app.ui.panel

import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.testTagsAsResourceId
import sunshine.app.AppGraph
import sunshine.app.testhook.TestIds

/**
 * The date dialog (INFO-4, design D8 2): Material 3's date picker in its calendar form, 2000-01-01
 * to 2100-12-31; `OK` sets the date and keeps the wall-clock time. Package 23 writes it; until then
 * it is an empty dialog whose buttons close it.
 */
@OptIn(ExperimentalComposeUiApi::class)
@Composable
fun DateDialog(graph: AppGraph, modifier: Modifier = Modifier) {
    AlertDialog(
        onDismissRequest = { graph.router.closeDialog() },
        confirmButton = { DateDialogOk(graph) },
        dismissButton = { DateDialogCancel(graph) },
        title = { Text("Select date") },
        modifier = modifier.semantics { testTagsAsResourceId = true }.testTag(TestIds.DATE_DIALOG)
    )
}

/** The date dialog's `OK`. */
@Composable
fun DateDialogOk(graph: AppGraph, modifier: Modifier = Modifier) {
    TextButton(onClick = { graph.router.closeDialog() }, modifier = modifier.testTag(TestIds.DATE_DIALOG_OK)) { Text("OK") }
}

/** The date dialog's `Cancel`: changes nothing. */
@Composable
fun DateDialogCancel(graph: AppGraph, modifier: Modifier = Modifier) {
    TextButton(onClick = { graph.router.closeDialog() }, modifier = modifier.testTag(TestIds.DATE_DIALOG_CANCEL)) { Text("Cancel") }
}

/**
 * The clock dialog (INFO-4, design D8 2): Material 3's time picker as a 24-hour dial with the
 * keyboard form available; `OK` sets the wall-clock time on the selected date. Package 23 writes it.
 */
@OptIn(ExperimentalComposeUiApi::class)
@Composable
fun TimeDialog(graph: AppGraph, modifier: Modifier = Modifier) {
    AlertDialog(
        onDismissRequest = { graph.router.closeDialog() },
        confirmButton = { TimeDialogOk(graph) },
        dismissButton = { TimeDialogCancel(graph) },
        title = { Text("Select time") },
        modifier = modifier.semantics { testTagsAsResourceId = true }.testTag(TestIds.TIME_DIALOG)
    )
}

/** The clock dialog's `OK`. */
@Composable
fun TimeDialogOk(graph: AppGraph, modifier: Modifier = Modifier) {
    TextButton(onClick = { graph.router.closeDialog() }, modifier = modifier.testTag(TestIds.TIME_DIALOG_OK)) { Text("OK") }
}

/** The clock dialog's `Cancel`: changes nothing. */
@Composable
fun TimeDialogCancel(graph: AppGraph, modifier: Modifier = Modifier) {
    TextButton(onClick = { graph.router.closeDialog() }, modifier = modifier.testTag(TestIds.TIME_DIALOG_CANCEL)) { Text("Cancel") }
}
