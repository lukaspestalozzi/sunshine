package sunshine.app.ui.chrome

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import sunshine.app.AppGraph
import sunshine.app.testhook.TestIds

/** The status card under the toggle while `Sun & shade` is selected (VIEW-10, OVL-5): the notice and the legend. Package 27 writes it. */
@Composable
fun StatusCard(graph: AppGraph, modifier: Modifier = Modifier) {
    Column(
        modifier
            .background(Color.White, RoundedCornerShape(8.dp))
            .testTag(TestIds.OVERLAY_STATUS_CARD)
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        OverlayNotice(graph)
        OverlayLegend(graph)
    }
}

/** The overlay's notice (OVL-2, OVL-6), announced politely. */
@Composable
fun OverlayNotice(graph: AppGraph, modifier: Modifier = Modifier) {
    Text(
        "…",
        modifier
            .testTag(TestIds.OVERLAY_NOTICE)
            .semantics { liveRegion = LiveRegionMode.Polite }
    )
}

/** The legend of `Shade` and `Unknown` (OVL-5). */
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
        Text("Shade")
    }
}

/** The swatch of the row `Shade`: Shade (LOOK-1). */
@Composable
fun LegendShadeSwatch(modifier: Modifier = Modifier) {
    Box(modifier.size(16.dp).background(Color(0xFF3A6496)).testTag(TestIds.LEGEND_SHADE_SWATCH))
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
        Text("Unknown")
    }
}

/** The swatch of the row `Unknown`: the hatching of LOOK-3, which package 18 draws. */
@Composable
fun LegendUnknownSwatch(modifier: Modifier = Modifier) {
    Box(modifier.size(16.dp).background(Color(0xFFE1E6EB)).testTag(TestIds.LEGEND_UNKNOWN_SWATCH))
}
