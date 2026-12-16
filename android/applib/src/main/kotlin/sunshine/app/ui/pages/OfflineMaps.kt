package sunshine.app.ui.pages

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.testTagsAsResourceId
import androidx.compose.ui.unit.dp
import sunshine.app.AppGraph
import sunshine.app.data.Region
import sunshine.app.state.Dialog
import sunshine.app.state.Page
import sunshine.app.testhook.TestIds

/** The first entry of `Settings`, `Offline maps`, with its line (REG-2): opens the page. Package 31 writes it. */
@Composable
fun OfflineMapsEntry(graph: AppGraph, modifier: Modifier = Modifier) {
    Entry("Offline maps", "Download areas to use without a connection", modifier.testTag(TestIds.SETTINGS_OFFLINE_MAPS)) {
        graph.router.open(Page.OFFLINE_MAPS)
    }
}

/**
 * The `Offline maps` page (REG-2, REG-3, REG-6): `Download visible area` with its line, the list
 * `Regions`, and the storage used. Package 31 writes it.
 */
@Composable
fun OfflineMapsPage(graph: AppGraph, modifier: Modifier = Modifier) {
    val regions = graph.downloader.regionList.value
    PageFrame(
        modifier.testTag(TestIds.OFFLINE_PAGE),
        back = { OfflineBack(graph) },
        title = { OfflineTitle() }
    ) {
        DownloadButton(graph)
        DownloadInfo(graph)
        RegionsHeading()
        if (regions.isEmpty()) NoRegions()
        regions.forEachIndexed { index, region -> RegionEntry(graph, index + 1, region) }
        StorageMap(graph)
        StorageElevation(graph)
    }
}

/** The page's back arrow (VIEW-2): up to `Settings`. */
@Composable
fun OfflineBack(graph: AppGraph, modifier: Modifier = Modifier) {
    BackArrow(modifier.testTag(TestIds.OFFLINE_BACK)) { graph.router.back() }
}

/** The page's title `Offline maps`. */
@Composable
fun OfflineTitle(modifier: Modifier = Modifier) {
    Text("Offline maps", modifier.testTag(TestIds.OFFLINE_TITLE).semantics { heading() })
}

/** The button `Download visible area` (REG-3). */
@Composable
fun DownloadButton(graph: AppGraph, modifier: Modifier = Modifier) {
    Entry("Download visible area", null, modifier.testTag(TestIds.DOWNLOAD_BUTTON)) {}
}

/** The button's information line (REG-3): the estimate, or why the button is disabled. */
@Composable
fun DownloadInfo(graph: AppGraph, modifier: Modifier = Modifier) {
    Text("…", modifier.testTag(TestIds.DOWNLOAD_INFO))
}

/** The heading `Regions` (REG-2). */
@Composable
fun RegionsHeading(modifier: Modifier = Modifier) {
    Text("Regions", modifier.testTag(TestIds.REGIONS_HEADING).semantics { heading() })
}

/** `No offline regions yet` (REG-2). */
@Composable
fun NoRegions(modifier: Modifier = Modifier) {
    Text("No offline regions yet", modifier.testTag(TestIds.NO_REGIONS))
}

/** The [n]-th region of the list, `region-<n>` (REG-6): its name, its status line and its delete button. */
@Composable
fun RegionEntry(graph: AppGraph, n: Int, region: Region, modifier: Modifier = Modifier) {
    Row(modifier.fillMaxWidth().testTag(TestIds.region(n)), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            RegionName(graph, n, region)
            RegionStatus(graph, n, region)
        }
        RegionDelete(graph, n, region)
    }
}

/** A region's name: the map centre when `Settings` was opened, in the current `Coordinates` format (REG-6). */
@Composable
fun RegionName(graph: AppGraph, n: Int, region: Region, modifier: Modifier = Modifier) {
    Text("…", modifier.testTag(TestIds.regionName(n)))
}

/** A region's status line (REG-6). */
@Composable
fun RegionStatus(graph: AppGraph, n: Int, region: Region, modifier: Modifier = Modifier) {
    Text("…", modifier.testTag(TestIds.regionStatus(n)))
}

/** A region's delete button, `Delete region` (REG-6, LOOK-5): asks first. */
@Composable
fun RegionDelete(graph: AppGraph, n: Int, region: Region, modifier: Modifier = Modifier) {
    Box(
        modifier
            .size(48.dp)
            .testTag(TestIds.regionDelete(n))
            .clickable(role = Role.Button) { graph.router.openDialog(Dialog.DeleteRegion(region.id)) }
            .semantics { contentDescription = "Delete region" },
        contentAlignment = Alignment.Center
    ) {
        Text("×", Modifier.clearAndSetSemantics {})
    }
}

/** The confirmation of a deletion (REG-6): `Delete the offline region <name>?` with `Cancel` and `Delete`. */
@OptIn(ExperimentalComposeUiApi::class)
@Composable
fun DeleteDialog(graph: AppGraph, regionId: Long, modifier: Modifier = Modifier) {
    AlertDialog(
        onDismissRequest = { graph.router.closeDialog() },
        confirmButton = { DeleteDialogConfirm(graph, regionId) },
        dismissButton = { DeleteDialogCancel(graph) },
        text = { DeleteDialogText(graph, regionId) },
        modifier = modifier.semantics { testTagsAsResourceId = true }.testTag(TestIds.DELETE_DIALOG)
    )
}

/** The question of the confirmation. */
@Composable
fun DeleteDialogText(graph: AppGraph, regionId: Long, modifier: Modifier = Modifier) {
    Text("Delete the offline region …?", modifier.testTag(TestIds.DELETE_DIALOG_TEXT))
}

/** `Delete`: removes the region at once (REG-6). */
@Composable
fun DeleteDialogConfirm(graph: AppGraph, regionId: Long, modifier: Modifier = Modifier) {
    TextButton(onClick = { graph.router.closeDialog() }, modifier = modifier.heightIn(min = 48.dp).testTag(TestIds.DELETE_DIALOG_CONFIRM)) {
        Text("Delete")
    }
}

/** `Cancel`: changes nothing. */
@Composable
fun DeleteDialogCancel(graph: AppGraph, modifier: Modifier = Modifier) {
    TextButton(onClick = { graph.router.closeDialog() }, modifier = modifier.heightIn(min = 48.dp).testTag(TestIds.DELETE_DIALOG_CANCEL)) {
        Text("Cancel")
    }
}
