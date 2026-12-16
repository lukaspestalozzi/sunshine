package sunshine.app.ui.pages

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import sunshine.app.AppGraph
import sunshine.app.data.SettingsFormat
import sunshine.app.state.Choice
import sunshine.app.state.Dialog
import sunshine.app.testhook.TestIds

// The storage entries of `Settings` and the storage lines of `Offline maps` (KEEP-3, KEEP-4, REG-2,
// REG-7). Package 31 writes them.

/** `Browsed tiles limit` (REG-7), for map and for elevation tiles each. */
@Composable
fun BrowsedLimitSetting(graph: AppGraph, modifier: Modifier = Modifier) {
    val value = SettingsFormat.mib(graph.settings.values.value.browsedLimitMiB)
    Entry("Browsed tiles limit", value, modifier.testTag(TestIds.SETTING_BROWSED_LIMIT)) {
        graph.router.openDialog(Dialog.ChoiceOf(Choice.BROWSED_TILES_LIMIT))
    }
}

/** The button `Clear browsed tiles` (REG-7). */
@Composable
fun ClearBrowsedButton(graph: AppGraph, modifier: Modifier = Modifier) {
    Entry("Clear browsed tiles", null, modifier.testTag(TestIds.CLEAR_BROWSED_BUTTON)) {}
}

/** The line of `Clear browsed tiles`: its result, or why it is disabled (REG-7). */
@Composable
fun ClearBrowsedMessage(graph: AppGraph, modifier: Modifier = Modifier) {
    Text("", modifier.testTag(TestIds.CLEAR_BROWSED_MESSAGE))
}

/** `Map tiles: <n> MiB` on `Offline maps` (REG-2, KEEP-4). */
@Composable
fun StorageMap(graph: AppGraph, modifier: Modifier = Modifier) {
    Text("Map tiles: … MiB", modifier.testTag(TestIds.STORAGE_MAP))
}

/** `Elevation tiles: <n> MiB` on `Offline maps` (REG-2, KEEP-4). */
@Composable
fun StorageElevation(graph: AppGraph, modifier: Modifier = Modifier) {
    Text("Elevation tiles: … MiB", modifier.testTag(TestIds.STORAGE_ELEVATION))
}
