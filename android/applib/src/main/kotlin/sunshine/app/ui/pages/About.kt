package sunshine.app.ui.pages

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.withLink
import androidx.compose.ui.unit.dp
import sunshine.app.AppGraph
import sunshine.app.state.Dialog
import sunshine.app.testhook.TestIds
import sunshine.app.ui.look.ListRow
import sunshine.app.ui.look.MinTouch
import sunshine.app.ui.look.Palette
import sunshine.app.ui.look.TypeScale

/**
 * The About section of `Settings` (CFG-3), in the rule's order: the version, the licence, the
 * three attributions of SRC-2, the icons' and the font's credits, and the entry `Open-source
 * licences`. The licence line and each attribution are one link each, to the licence text and to
 * the attribution's first address (the website's decision 32), opened outside the app.
 */
@Composable
fun AboutSection(graph: AppGraph, modifier: Modifier = Modifier) {
    Column(modifier.fillMaxWidth()) {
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

/** The texts and addresses of the About section (CFG-3, SRC-2). */
object AboutTexts {
    const val LICENCE = "Licence: Apache-2.0"
    const val LICENCE_ADDRESS = "https://www.apache.org/licenses/LICENSE-2.0"
    const val MAP = "Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)"
    const val MAP_ADDRESS = "https://www.openstreetmap.org/copyright"
    const val ELEVATION = "Elevation: © Mapterhorn and its sources"
    const val ELEVATION_ADDRESS = "https://mapterhorn.com/attribution/"
    const val SEARCH = "Search: Photon by komoot, © OpenStreetMap contributors"
    const val SEARCH_ADDRESS = "https://photon.komoot.io/"
    const val ICONS = "Icons: Material Symbols (Apache License 2.0)"
    const val FONT = "Font: Atkinson Hyperlegible Next and Mono (SIL Open Font License 1.1)"
    const val OPEN_SOURCE_LICENCES = "Open-source licences"

    /** `Sunshine <version>`, or `Sunshine` alone where the version is not known. */
    fun version(versionName: String?): String = if (versionName.isNullOrBlank()) "Sunshine" else "Sunshine $versionName"
}

/** `Sunshine <version>`: the version of the installed app (CFG-3, design D8 1). */
@Composable
fun AboutVersion(modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val text = remember(context) {
        val name = try {
            context.packageManager.getPackageInfo(context.packageName, 0).versionName
        } catch (_: Exception) {
            null
        }
        AboutTexts.version(name)
    }
    AboutText(text, modifier.testTag(TestIds.ABOUT_VERSION))
}

/** `Licence: Apache-2.0`, a link to the licence text. */
@Composable
fun AboutLicence(graph: AppGraph, modifier: Modifier = Modifier) {
    LinkLine(graph, AboutTexts.LICENCE, AboutTexts.LICENCE_ADDRESS, modifier.testTag(TestIds.ABOUT_LICENCE))
}

/** The map's attribution (SRC-2), one link to its first address. */
@Composable
fun AboutMapAttribution(graph: AppGraph, modifier: Modifier = Modifier) {
    LinkLine(graph, AboutTexts.MAP, AboutTexts.MAP_ADDRESS, modifier.testTag(TestIds.ABOUT_MAP_ATTRIBUTION))
}

/** The elevation data's attribution (SRC-2), one link to its first address. */
@Composable
fun AboutElevationAttribution(graph: AppGraph, modifier: Modifier = Modifier) {
    LinkLine(graph, AboutTexts.ELEVATION, AboutTexts.ELEVATION_ADDRESS, modifier.testTag(TestIds.ABOUT_ELEVATION_ATTRIBUTION))
}

/** The search's attribution (SRC-2), one link to its first address. */
@Composable
fun AboutSearchAttribution(graph: AppGraph, modifier: Modifier = Modifier) {
    LinkLine(graph, AboutTexts.SEARCH, AboutTexts.SEARCH_ADDRESS, modifier.testTag(TestIds.ABOUT_SEARCH_ATTRIBUTION))
}

/** The icons' credit (CFG-3). */
@Composable
fun AboutIcons(modifier: Modifier = Modifier) {
    AboutText(AboutTexts.ICONS, modifier.testTag(TestIds.ABOUT_ICONS))
}

/** The font's credit (CFG-3). */
@Composable
fun AboutFont(modifier: Modifier = Modifier) {
    AboutText(AboutTexts.FONT, modifier.testTag(TestIds.ABOUT_FONT))
}

/** The entry `Open-source licences`: opens the notices of the bundled libraries (CFG-3; the website's decision 9). */
@Composable
fun AboutOpenSourceLicences(graph: AppGraph, modifier: Modifier = Modifier) {
    ListRow(
        AboutTexts.OPEN_SOURCE_LICENCES,
        null,
        modifier.testTag(TestIds.ABOUT_OPEN_SOURCE_LICENCES),
        onClick = { graph.router.openDialog(Dialog.Licences) }
    )
}

/** A line of About that is no link. The modifier carries its test id. */
@Composable
private fun AboutText(text: String, modifier: Modifier) {
    Text(text, modifier.fillMaxWidth().padding(vertical = 8.dp), style = TypeScale.bodyMedium, color = Palette.Ink)
}

/**
 * A line of About that is one link (CFG-3): its whole text, underlined, a link to [address] that
 * the screen reader announces as one; a tap anywhere on the line, at least 48 dp high (LOOK-5),
 * opens the address outside the app (the browser). The modifier carries its test id.
 */
@Composable
private fun LinkLine(graph: AppGraph, text: String, address: String, modifier: Modifier) {
    val open = { graph.platform.device.open(address) }
    val linked = remember(text, address) { linkText(text, address) { graph.platform.device.open(address) } }
    Box(
        modifier.fillMaxWidth().heightIn(min = MinTouch).clickable(onClick = open),
        contentAlignment = Alignment.CenterStart
    ) {
        Text(linked, Modifier.padding(vertical = 4.dp), style = TypeScale.bodyMedium, color = Palette.Ink)
    }
}

/** [text] as one link to [address]: underlined, and [open] when the link itself is activated. */
private fun linkText(text: String, address: String, open: () -> Unit): AnnotatedString = buildAnnotatedString {
    val style = TextLinkStyles(SpanStyle(color = Palette.Ink, textDecoration = TextDecoration.Underline))
    withLink(LinkAnnotation.Clickable(address, style) { open() }) { append(text) }
}
