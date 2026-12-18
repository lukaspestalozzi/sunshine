package sunshine.app.ui.chrome

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import sunshine.app.AppGraph
import sunshine.app.testhook.TestIds
import sunshine.app.ui.look.Elevation
import sunshine.app.ui.look.Hatching
import sunshine.app.ui.look.Palette
import sunshine.app.ui.look.SunshineShapes
import sunshine.app.ui.look.TypeScale

/**
 * The status card under the toggle while `Sun & shade` is selected and the overlay has a notice
 * (VIEW-10, OVL-5): the notice on a floating card; without a notice the map screen shows no status
 * card. Where the layout gives it less than its natural height (VIEW-11's giving way), it scrolls
 * its own content. The legend is in the attribution card (VIEW-13).
 */
@Composable
fun StatusCard(graph: AppGraph, modifier: Modifier = Modifier) {
    Column(
        modifier
            .shadow(Elevation.FLOATING, SunshineShapes.medium)
            .clip(SunshineShapes.medium)
            .background(Palette.Paper)
            .testTag(TestIds.OVERLAY_STATUS_CARD)
            .naturalHeightWhereUnbounded()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        OverlayNotice(graph)
    }
}

/** The overlay's notice (OVL-2, OVL-6; the website's decision 14), announced politely; nothing while there is none. */
@Composable
fun OverlayNotice(graph: AppGraph, modifier: Modifier = Modifier) {
    val text = graph.overlay.notice.value ?: return
    Text(
        text,
        modifier
            .testTag(TestIds.OVERLAY_NOTICE)
            .semantics { liveRegion = LiveRegionMode.Polite },
        color = Palette.Ink,
        style = TypeScale.bodyMedium
    )
}

/** The legend of `Shade` and `Unknown` (OVL-5, VIEW-13), in the attribution card, labelled `Legend` (the website's decision 14). */
@Composable
fun OverlayLegend(graph: AppGraph, modifier: Modifier = Modifier) {
    Column(
        modifier
            .testTag(TestIds.OVERLAY_LEGEND)
            .semantics { contentDescription = "Legend" },
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        LegendShade()
        LegendUnknown()
    }
}

/** The legend's row `Shade`. */
@Composable
fun LegendShade(modifier: Modifier = Modifier) {
    Row(
        modifier.testTag(TestIds.LEGEND_SHADE),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        LegendShadeSwatch()
        Text("Shade", color = Palette.Ink, style = TypeScale.bodyMedium)
    }
}

/** The swatch of the row `Shade`: Shade (LOOK-1). */
@Composable
fun LegendShadeSwatch(modifier: Modifier = Modifier) {
    Box(modifier.size(SWATCH).background(Palette.Shade).testTag(TestIds.LEGEND_SHADE_SWATCH))
}

/** The legend's row `Unknown`. */
@Composable
fun LegendUnknown(modifier: Modifier = Modifier) {
    Row(
        modifier.testTag(TestIds.LEGEND_UNKNOWN),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        LegendUnknownSwatch()
        Text("Unknown", color = Palette.Ink, style = TypeScale.bodyMedium)
    }
}

/** The swatch of the row `Unknown`: the hatching of LOOK-3, Hatch on Fog, the same pattern as on the map and the tape. */
@Composable
fun LegendUnknownSwatch(modifier: Modifier = Modifier) {
    val density = LocalDensity.current.density
    Box(modifier.size(SWATCH).background(Hatching.brush(density)).testTag(TestIds.LEGEND_UNKNOWN_SWATCH))
}

private val SWATCH = 24.dp

/**
 * Gives the scrolling content a finite height where the incoming constraints have none (a parent
 * that scrolls itself): its natural height. Bounded constraints pass unchanged, so that the card
 * scrolls where the layout gives it less than its natural height.
 */
private fun Modifier.naturalHeightWhereUnbounded(): Modifier = layout { measurable, constraints ->
    val bounded = if (constraints.hasBoundedHeight) {
        constraints
    } else {
        constraints.copy(maxHeight = measurable.maxIntrinsicHeight(constraints.maxWidth).coerceAtLeast(constraints.minHeight))
    }
    val placeable = measurable.measure(bounded)
    layout(placeable.width, placeable.height) { placeable.place(0, 0) }
}
