package sunshine.app.ui.pages

import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import sunshine.app.AppGraph
import sunshine.app.state.Dialog
import sunshine.app.testhook.TestIds

/** The About section of `Settings` (CFG-3). Package 22 writes the links. */
@Composable
fun AboutSection(graph: AppGraph, modifier: Modifier = Modifier) {
    Column(modifier) {
        AboutVersion()
        AboutLicence(graph)
        AboutMapAttribution(graph)
        AboutElevationAttribution(graph)
        AboutSearchAttribution(graph)
        AboutIcons()
        AboutFont()
        AboutOpenSourceLicences(graph)
    }
}

/** `Sunshine <version>` (CFG-3, design D8 1). */
@Composable
fun AboutVersion(modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val version = context.packageManager.getPackageInfo(context.packageName, 0).versionName.orEmpty()
    Text("Sunshine $version".trim(), modifier.testTag(TestIds.ABOUT_VERSION))
}

/** `Licence: Apache-2.0`, linked to the licence text. */
@Composable
fun AboutLicence(graph: AppGraph, modifier: Modifier = Modifier) {
    Text("Licence: Apache-2.0", modifier.testTag(TestIds.ABOUT_LICENCE))
}

/** The map's attribution (SRC-2), one link (the website's decision 32). */
@Composable
fun AboutMapAttribution(graph: AppGraph, modifier: Modifier = Modifier) {
    Text(
        "Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)",
        modifier.testTag(TestIds.ABOUT_MAP_ATTRIBUTION)
    )
}

/** The elevation data's attribution (SRC-2). */
@Composable
fun AboutElevationAttribution(graph: AppGraph, modifier: Modifier = Modifier) {
    Text("Elevation: © Mapterhorn and its sources", modifier.testTag(TestIds.ABOUT_ELEVATION_ATTRIBUTION))
}

/** The search's attribution (SRC-2). */
@Composable
fun AboutSearchAttribution(graph: AppGraph, modifier: Modifier = Modifier) {
    Text("Search: Photon by komoot, © OpenStreetMap contributors", modifier.testTag(TestIds.ABOUT_SEARCH_ATTRIBUTION))
}

/** The icons' credit (CFG-3). */
@Composable
fun AboutIcons(modifier: Modifier = Modifier) {
    Text("Icons: Material Symbols (Apache License 2.0)", modifier.testTag(TestIds.ABOUT_ICONS))
}

/** The font's credit (CFG-3). */
@Composable
fun AboutFont(modifier: Modifier = Modifier) {
    Text("Font: Atkinson Hyperlegible Next and Mono (SIL Open Font License 1.1)", modifier.testTag(TestIds.ABOUT_FONT))
}

/** The entry `Open-source licences`: opens the notices of the bundled libraries (CFG-3; the website's decision 9). */
@Composable
fun AboutOpenSourceLicences(graph: AppGraph, modifier: Modifier = Modifier) {
    Entry("Open-source licences", null, modifier.testTag(TestIds.ABOUT_OPEN_SOURCE_LICENCES)) { graph.router.openDialog(Dialog.Licences) }
}
