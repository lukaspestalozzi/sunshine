package sunshine.app.ui.pages

import androidx.activity.ComponentActivity
import androidx.activity.compose.LocalActivity
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.testTagsAsResourceId
import androidx.compose.ui.unit.dp
import sunshine.app.AppGraph
import sunshine.app.data.Region
import sunshine.app.state.Dialog
import sunshine.app.state.Page
import sunshine.app.state.RegionStatus
import sunshine.app.testhook.TestIds
import sunshine.app.ui.look.DestructiveAction
import sunshine.app.ui.look.ListRow
import sunshine.app.ui.look.MinTouch
import sunshine.app.ui.look.PageScaffold
import sunshine.app.ui.look.Palette
import sunshine.app.ui.look.SectionHeading
import sunshine.app.ui.look.Symbol
import sunshine.app.ui.look.SymbolButton
import sunshine.app.ui.look.SymbolLabelButton
import sunshine.app.ui.look.TextAction
import sunshine.app.ui.look.TypeScale

/** The first entry of `Settings`, `Offline maps`, with its line (REG-2): opens the page. */
@Composable
fun OfflineMapsEntry(graph: AppGraph, modifier: Modifier = Modifier) {
    ListRow(
        OFFLINE_TITLE,
        "Download areas to use without a connection",
        modifier.testTag(TestIds.SETTINGS_OFFLINE_MAPS),
        onClick = { graph.router.open(Page.OFFLINE_MAPS) },
        trailing = Symbol.CHEVRON_RIGHT
    )
}

private const val OFFLINE_TITLE = "Offline maps"

/**
 * The `Offline maps` page (REG-2, REG-3, REG-6, KEEP-4), on the page scaffold of the look
 * (VIEW-1): `Download visible area` with its line, the list `Regions` (or `No offline regions
 * yet`), and the storage used. It works on the map view of `Settings` (VIEW-3: the router's area).
 *
 * After a tap on the button the page holds, in its saved state, that a region was added: the
 * button stays disabled with `Added to the list below.` until the page is opened again (REG-3),
 * also through a rotation or a return after the platform ended the app (VIEW-4); the shell forgets
 * a page's saved state when it is left upwards. The tap adds the region at once and asks for the
 * permission to notify (REG-5, design D8 6), without waiting for the answer. Leaving the page
 * stops nothing (REG-2). The storage used is read when the page opens and whenever a region
 * changes.
 */
@Composable
fun OfflineMapsPage(graph: AppGraph, modifier: Modifier = Modifier) {
    val state = graph.regionsState
    val area = state.area
    var added by rememberSaveable { mutableStateOf(false) }
    val regions = state.regions
    val statuses = state.statuses()
    val activity = LocalActivity.current as? ComponentActivity
    LaunchedEffect(area) { state.prepare(area) }
    LaunchedEffect(regions) { state.refreshSizes() }
    PageScaffold(
        title = OFFLINE_TITLE,
        onBack = { graph.router.back() },
        modifier = modifier.testTag(TestIds.OFFLINE_PAGE),
        backModifier = Modifier.offlineBack(),
        titleModifier = Modifier.offlineTitle()
    ) {
        val line = state.downloadLine(area, added)
        DownloadButton(graph, enabled = line.enabled) {
            val chosen = state.area
            if (chosen != null && !added) {
                state.add(chosen)
                added = true
                activity?.let { graph.platform.device.askNotifications(it) }
            }
        }
        DownloadInfo(graph, text = line.text)
        RegionsHeading()
        if (regions.isEmpty()) NoRegions()
        regions.forEachIndexed { index, region ->
            RegionEntry(graph, index + 1, region, status = statuses.getOrNull(index))
        }
        StorageHeading()
        StorageMap(graph)
        StorageElevation(graph)
    }
}

/** The page's back arrow (VIEW-2): the scaffold's arrow, up to `Settings`. */
fun Modifier.offlineBack(): Modifier = testTag(TestIds.OFFLINE_BACK)

/** The page's title `Offline maps`: the scaffold's title, a heading. */
fun Modifier.offlineTitle(): Modifier = testTag(TestIds.OFFLINE_TITLE)

/** The button `Download visible area` (REG-3), the page's primary action; disabled with its reason on its line. */
@Composable
fun DownloadButton(graph: AppGraph, modifier: Modifier = Modifier, enabled: Boolean = true, onClick: () -> Unit = {}) {
    SymbolLabelButton(
        Symbol.DOWNLOAD,
        "Download visible area",
        onClick,
        modifier.fillMaxWidth().padding(top = 8.dp).testTag(TestIds.DOWNLOAD_BUTTON),
        primary = true,
        enabled = enabled
    )
}

/** The button's information line (REG-3): the estimate, why the button is disabled, or that a region was added. */
@Composable
fun DownloadInfo(graph: AppGraph, modifier: Modifier = Modifier, text: String = "…") {
    Text(
        text,
        modifier.fillMaxWidth().testTag(TestIds.DOWNLOAD_INFO).semantics { liveRegion = LiveRegionMode.Polite },
        style = TypeScale.bodyMedium,
        color = Palette.Slate
    )
}

/** The heading `Regions` (REG-2). */
@Composable
fun RegionsHeading(modifier: Modifier = Modifier) {
    SectionHeading("Regions", modifier.testTag(TestIds.REGIONS_HEADING))
}

/** `No offline regions yet` (REG-2, STATE-1: an empty list is said in words). */
@Composable
fun NoRegions(modifier: Modifier = Modifier) {
    Text("No offline regions yet", modifier.fillMaxWidth().testTag(TestIds.NO_REGIONS), style = TypeScale.bodyLarge)
}

/** The heading of the storage used (REG-2), `Storage used`. */
@Composable
fun StorageHeading(modifier: Modifier = Modifier) {
    SectionHeading("Storage used", modifier)
}

/**
 * The [n]-th region of the list, `region-<n>` (REG-6): its name and status line, and its delete
 * button. Nothing else on it can be tapped: regions cannot be renamed (REG-6). [status] is the
 * region's state as the page reads it for the whole list.
 */
@Composable
fun RegionEntry(
    graph: AppGraph,
    n: Int,
    region: Region,
    modifier: Modifier = Modifier,
    status: RegionStatus? = graph.regionsState.statuses().getOrNull(graph.regionsState.regions.indexOfFirst { it.id == region.id })
) {
    Row(
        modifier.fillMaxWidth().heightIn(min = MinTouch).testTag(TestIds.region(n)),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Column(Modifier.weight(1f).padding(vertical = 4.dp)) {
            RegionName(graph, n, region)
            RegionStatusLine(graph, n, status)
        }
        RegionDelete(graph, n, region)
    }
}

/** A region's name: the map centre when `Settings` was opened, in the current `Coordinates` format (REG-6). */
@Composable
fun RegionName(graph: AppGraph, n: Int, region: Region, modifier: Modifier = Modifier) {
    Text(graph.regionsState.name(region), modifier.testTag(TestIds.regionName(n)), style = TypeScale.bodyLarge)
}

/** A region's status line (REG-6): `…` while its state is not known (STATE-1). */
@Composable
fun RegionStatusLine(graph: AppGraph, n: Int, status: RegionStatus?, modifier: Modifier = Modifier) {
    Text(
        status?.let { graph.regionsState.statusText(it) } ?: "…",
        modifier.testTag(TestIds.regionStatus(n)),
        style = TypeScale.bodySmall,
        color = Palette.Slate
    )
}

/** A region's delete button, `Delete region` (REG-6, LOOK-5): asks first. */
@Composable
fun RegionDelete(graph: AppGraph, n: Int, region: Region, modifier: Modifier = Modifier) {
    SymbolButton(
        Symbol.DELETE,
        "Delete region",
        { graph.router.openDialog(Dialog.DeleteRegion(region.id)) },
        modifier.testTag(TestIds.regionDelete(n))
    )
}

/**
 * The confirmation of a deletion (REG-6, VIEW-1): `Delete the offline region <name>?` with
 * `Cancel` and `Delete` (in Here, LOOK-1); back and a tap outside close it as `Cancel` does.
 */
@OptIn(ExperimentalComposeUiApi::class)
@Composable
fun DeleteDialog(graph: AppGraph, regionId: Long, modifier: Modifier = Modifier) {
    AlertDialog(
        onDismissRequest = { graph.router.closeDialog() },
        confirmButton = { DeleteDialogConfirm(graph, regionId) },
        dismissButton = { DeleteDialogCancel(graph) },
        text = { DeleteDialogText(graph, regionId) },
        containerColor = Palette.Paper,
        titleContentColor = Palette.Ink,
        textContentColor = Palette.Ink,
        modifier = modifier.semantics { testTagsAsResourceId = true }.testTag(TestIds.DELETE_DIALOG)
    )
}

/** The question of the confirmation, with the region's name in the current format (`…` where the region is gone). */
@Composable
fun DeleteDialogText(graph: AppGraph, regionId: Long, modifier: Modifier = Modifier) {
    val region = graph.regionsState.region(regionId)
    val name = region?.let { graph.regionsState.name(it) } ?: "…"
    Text(
        "Delete the offline region $name?",
        modifier.testTag(TestIds.DELETE_DIALOG_TEXT),
        style = TypeScale.bodyLarge
    )
}

/** `Delete`: removes the region at once and stops its download (REG-6). */
@Composable
fun DeleteDialogConfirm(graph: AppGraph, regionId: Long, modifier: Modifier = Modifier) {
    DestructiveAction("Delete", {
        graph.router.closeDialog()
        graph.regionsState.remove(regionId)
    }, modifier.testTag(TestIds.DELETE_DIALOG_CONFIRM))
}

/** `Cancel`: changes nothing. */
@Composable
fun DeleteDialogCancel(graph: AppGraph, modifier: Modifier = Modifier) {
    TextAction("Cancel", { graph.router.closeDialog() }, modifier.testTag(TestIds.DELETE_DIALOG_CANCEL))
}
