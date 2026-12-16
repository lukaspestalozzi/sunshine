package sunshine.app.ui.panel

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import sunshine.app.AppGraph
import sunshine.app.engine.altitudeValue
import sunshine.app.testhook.TestIds

/** The `Details` toggle in the panel's footer (INFO-3, INFO-9): expands and collapses the details, remembered. Package 23 writes it. */
@Composable
fun DetailsToggle(graph: AppGraph, modifier: Modifier = Modifier) {
    Box(
        modifier
            .heightIn(min = 48.dp)
            .testTag(TestIds.DETAILS_TOGGLE)
            .clickable(role = Role.Button) {}
            .padding(horizontal = 8.dp),
        contentAlignment = Alignment.Center
    ) {
        Text("Details")
    }
}

/** The details (INFO-9): label and value, astronomical, for the crosshair and the selected day and time. */
@Composable
fun Details(graph: AppGraph, modifier: Modifier = Modifier) {
    Column(modifier.fillMaxWidth().testTag(TestIds.DETAILS), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        AltitudeDetail(graph)
        DayLengthDetail(graph)
        AzimuthDetail(graph)
        ElevationDetail(graph)
        SunriseDetail(graph)
        SunsetDetail(graph)
        CivilDawnDetail(graph)
        CivilDuskDetail(graph)
        WholeDayDetail(graph)
        TimeZoneDetail(graph)
    }
}

/** `Altitude` (INFO-1). */
@Composable
fun AltitudeDetail(graph: AppGraph, modifier: Modifier = Modifier) {
    Detail("Altitude", altitudeValue(graph.altitude.metres.value), modifier.testTag(TestIds.DETAILS_ALTITUDE))
}

/** `Day length` (`<h> h <m> min`). */
@Composable
fun DayLengthDetail(graph: AppGraph, modifier: Modifier = Modifier) {
    Detail("Day length", "…", modifier.testTag(TestIds.DETAILS_DAY_LENGTH))
}

/** `Azimuth` (`127° SE`). */
@Composable
fun AzimuthDetail(graph: AppGraph, modifier: Modifier = Modifier) {
    Detail("Azimuth", "…", modifier.testTag(TestIds.DETAILS_AZIMUTH))
}

/** `Elevation`, apparent (`23.4°`). */
@Composable
fun ElevationDetail(graph: AppGraph, modifier: Modifier = Modifier) {
    Detail("Elevation", "…", modifier.testTag(TestIds.DETAILS_ELEVATION))
}

/** `Sunrise`. */
@Composable
fun SunriseDetail(graph: AppGraph, modifier: Modifier = Modifier) {
    Detail("Sunrise", "…", modifier.testTag(TestIds.DETAILS_SUNRISE))
}

/** `Sunset`. */
@Composable
fun SunsetDetail(graph: AppGraph, modifier: Modifier = Modifier) {
    Detail("Sunset", "…", modifier.testTag(TestIds.DETAILS_SUNSET))
}

/** `Civil dawn`. */
@Composable
fun CivilDawnDetail(graph: AppGraph, modifier: Modifier = Modifier) {
    Detail("Civil dawn", "…", modifier.testTag(TestIds.DETAILS_CIVIL_DAWN))
}

/** `Civil dusk`. */
@Composable
fun CivilDuskDetail(graph: AppGraph, modifier: Modifier = Modifier) {
    Detail("Civil dusk", "…", modifier.testTag(TestIds.DETAILS_CIVIL_DUSK))
}

/** `Sun above the horizon all day` or `Sun below the horizon all day`, where neither sunrise nor sunset occurs; package 23 shows it only then. */
@Composable
fun WholeDayDetail(graph: AppGraph, modifier: Modifier = Modifier) {
    Text("…", modifier.testTag(TestIds.DETAILS_WHOLE_DAY))
}

/** `Time zone` with the zone's IANA id. */
@Composable
fun TimeZoneDetail(graph: AppGraph, modifier: Modifier = Modifier) {
    Detail("Time zone", graph.selection.day.value.zone.id, modifier.testTag(TestIds.DETAILS_TIME_ZONE))
}

@Composable
private fun Detail(label: String, value: String, modifier: Modifier) {
    Row(modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        Text(label)
        Text(value)
    }
}
