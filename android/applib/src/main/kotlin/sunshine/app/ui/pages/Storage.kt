package sunshine.app.ui.pages

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import sunshine.app.AppGraph
import sunshine.app.data.SettingsFormat
import sunshine.app.state.Choice
import sunshine.app.state.Dialog
import sunshine.app.state.Page
import sunshine.app.state.RegionsState
import sunshine.app.testhook.TestIds
import sunshine.app.ui.look.ListRow
import sunshine.app.ui.look.MinTouch
import sunshine.app.ui.look.Palette
import sunshine.app.ui.look.TypeScale

// The storage entries of `Settings` and the storage lines of `Offline maps` (KEEP-3, KEEP-4, REG-2,
// REG-7).

/** `Browsed tiles limit` (REG-7), for map and for elevation tiles each: a new limit trims at once (Settings' `choose`). */
@Composable
fun BrowsedLimitSetting(graph: AppGraph, modifier: Modifier = Modifier) {
    val value = SettingsFormat.mib(graph.settings.values.value.browsedLimitMiB)
    ListRow(
        SettingsFormat.LABEL_BROWSED_LIMIT,
        value,
        modifier.testTag(TestIds.SETTING_BROWSED_LIMIT),
        onClick = { graph.router.openDialog(Dialog.ChoiceOf(Choice.BROWSED_TILES_LIMIT)) }
    )
}

/**
 * The button `Clear browsed tiles` (REG-7): removes every browsed tile at once, without asking.
 * Disabled while a region downloads; available while a download only waits for the network or for
 * storage, so that the user can free space.
 */
@Composable
fun ClearBrowsedButton(graph: AppGraph, modifier: Modifier = Modifier) {
    val state = graph.regionsState
    val enabled = state.clearAvailable
    Row(
        modifier
            .fillMaxWidth()
            .heightIn(min = MinTouch)
            .testTag(TestIds.CLEAR_BROWSED_BUTTON)
            .clickable(enabled = enabled, role = Role.Button) { state.clearBrowsed() }
            .padding(vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text("Clear browsed tiles", style = TypeScale.bodyLarge, color = if (enabled) Palette.Ink else Palette.Disabled)
    }
}

/**
 * The line of `Clear browsed tiles` (REG-7): `Not available while a region is downloading` while it
 * is disabled, else the last result, `Browsed tiles cleared` or `Browsed tiles could not be
 * cleared`, a polite status message (LOOK-5); an empty element before the first. The result is
 * forgotten when `Settings` is left for the map.
 */
@Composable
fun ClearBrowsedMessage(graph: AppGraph, modifier: Modifier = Modifier) {
    val state = graph.regionsState
    DisposableEffect(state) {
        onDispose { if (graph.router.page.value == Page.MAP) state.forgetClearResult() }
    }
    val text = state.clearMessage()
    if (text == null) {
        Box(modifier.testTag(TestIds.CLEAR_BROWSED_MESSAGE))
        return
    }
    Text(
        text,
        modifier.fillMaxWidth().testTag(TestIds.CLEAR_BROWSED_MESSAGE).semantics { liveRegion = LiveRegionMode.Polite },
        style = TypeScale.bodyMedium,
        color = if (text == RegionsState.NOT_AVAILABLE) Palette.Slate else Palette.Ink
    )
}

/** `Map tiles: <n> MiB` on `Offline maps` (REG-2, KEEP-4): all kept map tiles' data, browsed and of regions. */
@Composable
fun StorageMap(graph: AppGraph, modifier: Modifier = Modifier) {
    val bytes = graph.regionsState.sizes.value?.map
    Text(
        "Map tiles: ${bytes?.let { RegionsState.mibText(it) } ?: "… MiB"}",
        modifier.fillMaxWidth().testTag(TestIds.STORAGE_MAP),
        style = TypeScale.bodyLarge
    )
}

/** `Elevation tiles: <n> MiB` on `Offline maps` (REG-2, KEEP-4): all kept elevation tiles' data. */
@Composable
fun StorageElevation(graph: AppGraph, modifier: Modifier = Modifier) {
    val bytes = graph.regionsState.sizes.value?.elevation
    Text(
        "Elevation tiles: ${bytes?.let { RegionsState.mibText(it) } ?: "… MiB"}",
        modifier.fillMaxWidth().testTag(TestIds.STORAGE_ELEVATION),
        style = TypeScale.bodyLarge
    )
}
