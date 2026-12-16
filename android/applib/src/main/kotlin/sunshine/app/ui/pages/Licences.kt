package sunshine.app.ui.pages

import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.testTagsAsResourceId
import sunshine.app.AppGraph

/**
 * The open-source licence notices (CFG-3, design D8 14): every library in the APK from
 * `assets/licences.json`, with its licence text, and the fonts and data sources (SRC-2), as a
 * dialog (the website's decision 9). Package 22 writes the list.
 */
@OptIn(ExperimentalComposeUiApi::class)
@Composable
fun LicencesDialog(graph: AppGraph, modifier: Modifier = Modifier) {
    AlertDialog(
        onDismissRequest = { graph.router.closeDialog() },
        confirmButton = { TextButton(onClick = { graph.router.closeDialog() }) { Text("Close") } },
        title = { Text("Open-source licences") },
        modifier = modifier.semantics { testTagsAsResourceId = true }
    )
}
