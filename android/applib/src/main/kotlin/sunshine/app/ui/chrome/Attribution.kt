package sunshine.app.ui.chrome

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import sunshine.app.AppGraph
import sunshine.app.testhook.TestIds

/** The attribution card (VIEW-13, SRC-2): expanded at every launch, collapsing after 5 s or at the first gesture. Package 25 writes it. */
@Composable
fun AttributionCard(graph: AppGraph, modifier: Modifier = Modifier) {
    Column(
        modifier
            .background(Color.White, RoundedCornerShape(8.dp))
            .testTag(TestIds.ATTRIBUTION)
            .semantics { contentDescription = "Map attribution" }
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        AttributionMap(graph)
        AttributionElevation(graph)
    }
}

/** The attribution line of the map (SRC-2), in the attribution card or in the first-run hint. Its links are package 25's. */
@Composable
fun AttributionMap(graph: AppGraph, modifier: Modifier = Modifier) {
    Text(
        "Map data: © OpenStreetMap contributors, SRTM | Map style: © OpenTopoMap (CC-BY-SA)",
        modifier.testTag(TestIds.ATTRIBUTION_MAP)
    )
}

/** The attribution line of the elevation data (SRC-2). */
@Composable
fun AttributionElevation(graph: AppGraph, modifier: Modifier = Modifier) {
    Text("Elevation: © Mapterhorn and its sources", modifier.testTag(TestIds.ATTRIBUTION_ELEVATION))
}
