package sunshine.app.ui.panel

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.expandVertically
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import java.math.BigDecimal
import java.math.RoundingMode
import java.time.ZoneId
import sunshine.app.AppGraph
import sunshine.app.engine.altitudeValue
import sunshine.app.testhook.TestIds
import sunshine.app.ui.look.MinTouch
import sunshine.app.ui.look.Motion
import sunshine.app.ui.look.Palette
import sunshine.app.ui.look.Symbol
import sunshine.app.ui.look.SymbolIcon
import sunshine.app.ui.look.TypeScale
import sunshine.app.ui.look.motion
import sunshine.core.Day
import sunshine.core.LatLon
import sunshine.core.MINUTE_MS
import sunshine.core.SunAllDay
import sunshine.core.SunPosition
import sunshine.core.apparentElevation
import sunshine.core.formatClock
import sunshine.core.sunEvents
import sunshine.core.sunPosition

/**
 * The `Details` toggle in the panel's footer (INFO-3, INFO-9): shows `Details`, is named `Show
 * details` (LOOK-5) whether the details are expanded or not, and says which in its value. The
 * choice is stored (STATE-4): the details are collapsed at the first launch.
 */
@Composable
fun DetailsToggle(graph: AppGraph, modifier: Modifier = Modifier) {
    val expanded = graph.settings.values.value.detailsExpanded
    Row(
        modifier
            .heightIn(min = MinTouch)
            .widthIn(min = MinTouch)
            .testTag(TestIds.DETAILS_TOGGLE)
            .clickable(role = Role.Button) { graph.settings.update { it.copy(detailsExpanded = !it.detailsExpanded) } }
            .semantics {
                contentDescription = "Show details"
                stateDescription = if (expanded) "Expanded" else "Collapsed"
            }
            .padding(start = 4.dp, end = 8.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        SymbolIcon(if (expanded) Symbol.EXPAND_LESS else Symbol.EXPAND_MORE)
        Text("Details", style = TypeScale.labelLarge)
    }
}

/**
 * The details when expanded (INFO-9), below the footer, opening and closing with the motion of
 * [Motion.EXPAND_MS] (LOOK-4; at once with reduced motion).
 */
@Composable
fun ExpandableDetails(graph: AppGraph, modifier: Modifier = Modifier) {
    val expanded = graph.settings.values.value.detailsExpanded
    AnimatedVisibility(
        visible = expanded,
        modifier = modifier,
        enter = expandVertically(motion(Motion.EXPAND_MS), expandFrom = Alignment.Top),
        exit = shrinkVertically(motion(Motion.EXPAND_MS), shrinkTowards = Alignment.Top)
    ) {
        Details(graph)
    }
}

/**
 * The details (INFO-9): label and value, astronomical (SKY-3), for the crosshair and the selected
 * day and time, following both continuously (INFO-11): the camera's every frame and the tape's
 * every step. The sun's position is the stated one where a scenario states it (step 202).
 */
@Composable
fun Details(graph: AppGraph, modifier: Modifier = Modifier) {
    val centre = graph.camera.camera.value.center
    val instant = graph.selection.instant.value
    val day = graph.selection.day.value
    val stated = graph.overrides.sun
    val texts = remember(centre, instant, day, stated) { detailTexts(instant, day, centre, stated) }
    Column(modifier.fillMaxWidth().testTag(TestIds.DETAILS), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        AltitudeDetail(graph)
        DayLengthDetail(texts)
        AzimuthDetail(texts)
        ElevationDetail(texts)
        SunriseDetail(texts)
        SunsetDetail(texts)
        CivilDawnDetail(texts)
        CivilDuskDetail(texts)
        texts.wholeDay?.let { WholeDayDetail(it) }
        TimeZoneDetail(day.zone)
    }
}

/** `Altitude` (INFO-1). */
@Composable
fun AltitudeDetail(graph: AppGraph, modifier: Modifier = Modifier) {
    Detail("Altitude", altitudeValue(graph.altitude.metres.value), modifier.testTag(TestIds.DETAILS_ALTITUDE))
}

/** `Day length` (`<h> h <m> min`). */
@Composable
fun DayLengthDetail(texts: DetailTexts, modifier: Modifier = Modifier) {
    Detail("Day length", texts.dayLength, modifier.testTag(TestIds.DETAILS_DAY_LENGTH))
}

/** `Azimuth` (`127° SE`). */
@Composable
fun AzimuthDetail(texts: DetailTexts, modifier: Modifier = Modifier) {
    Detail("Azimuth", texts.azimuth, modifier.testTag(TestIds.DETAILS_AZIMUTH))
}

/** `Elevation`, apparent (`23.4°`). */
@Composable
fun ElevationDetail(texts: DetailTexts, modifier: Modifier = Modifier) {
    Detail("Elevation", texts.elevation, modifier.testTag(TestIds.DETAILS_ELEVATION))
}

/** `Sunrise`. */
@Composable
fun SunriseDetail(texts: DetailTexts, modifier: Modifier = Modifier) {
    Detail("Sunrise", texts.sunrise, modifier.testTag(TestIds.DETAILS_SUNRISE))
}

/** `Sunset`. */
@Composable
fun SunsetDetail(texts: DetailTexts, modifier: Modifier = Modifier) {
    Detail("Sunset", texts.sunset, modifier.testTag(TestIds.DETAILS_SUNSET))
}

/** `Civil dawn`. */
@Composable
fun CivilDawnDetail(texts: DetailTexts, modifier: Modifier = Modifier) {
    Detail("Civil dawn", texts.civilDawn, modifier.testTag(TestIds.DETAILS_CIVIL_DAWN))
}

/** `Civil dusk`. */
@Composable
fun CivilDuskDetail(texts: DetailTexts, modifier: Modifier = Modifier) {
    Detail("Civil dusk", texts.civilDusk, modifier.testTag(TestIds.DETAILS_CIVIL_DUSK))
}

/** `Sun above the horizon all day` or `Sun below the horizon all day`, shown only where neither sunrise nor sunset occurs. */
@Composable
fun WholeDayDetail(text: String, modifier: Modifier = Modifier) {
    Text(text, modifier.fillMaxWidth().testTag(TestIds.DETAILS_WHOLE_DAY), style = TypeScale.bodyMedium)
}

/** `Time zone` with the zone's IANA id (CLOCK-1: the app's zone). */
@Composable
fun TimeZoneDetail(zone: ZoneId, modifier: Modifier = Modifier) {
    Detail("Time zone", zone.id, modifier.testTag(TestIds.DETAILS_TIME_ZONE))
}

@Composable
private fun Detail(label: String, value: String, modifier: Modifier) {
    Row(modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(label, Modifier.weight(1f), color = Palette.Slate, style = TypeScale.bodyMedium)
        Text(value, style = TypeScale.bodyMedium, textAlign = TextAlign.End)
    }
}

// --- The texts --------------------------------------------------------------------------------

/** The values of the details other than the altitude and the zone (INFO-9). */
data class DetailTexts(
    val dayLength: String,
    val azimuth: String,
    val elevation: String,
    val sunrise: String,
    val sunset: String,
    val civilDawn: String,
    val civilDusk: String,
    /** `Sun above the horizon all day` or `Sun below the horizon all day`; null where sunrise or sunset occurs. */
    val wholeDay: String?
)

/**
 * The details' values for the crosshair at [centre], the selected time [instantMs] and its [day]
 * (INFO-9, SKY-1 to SKY-3): the sun's position, [stated] where a scenario states it (step 202), and
 * the day's events with their UTC offset where it differs from the selected time's.
 */
fun detailTexts(instantMs: Long, day: Day, centre: LatLon, stated: SunPosition? = null): DetailTexts {
    val sun = stated ?: sunPosition(instantMs, centre)
    val events = sunEvents(day, centre)
    val clock = { ms: Long? -> if (ms == null) NONE_THIS_DAY else formatClock(ms, day.zone, instantMs) }
    return DetailTexts(
        dayLength = dayLengthText(events.dayLengthMs),
        azimuth = azimuthText(sun.azimuthDeg),
        elevation = elevationText(apparentElevation(sun.elevationDeg)),
        sunrise = clock(events.sunriseMs),
        sunset = clock(events.sunsetMs),
        civilDawn = clock(events.civilDawnMs),
        civilDusk = clock(events.civilDuskMs),
        wholeDay = when (events.allDay) {
            SunAllDay.ABOVE -> "Sun above the horizon all day"
            SunAllDay.BELOW -> "Sun below the horizon all day"
            null -> null
        }
    )
}

/** What an event that does not occur on the selected day shows (INFO-9). */
const val NONE_THIS_DAY = "none this day"

/** `<h> h <m> min` of a length, rounded to the nearest minute (INFO-9, SPEC 0.2). */
fun dayLengthText(lengthMs: Long): String {
    val minutes = Math.floorDiv(lengthMs + MINUTE_MS / 2, MINUTE_MS)
    return "${minutes / 60} h ${minutes % 60} min"
}

/** Whole degrees, rounded half away from zero, 360 shown as 0, with the 8-point compass direction: `127° SE` (INFO-9). */
fun azimuthText(azimuthDeg: Double): String {
    val whole = Math.floorMod(rounded(azimuthDeg, 0).toInt(), 360)
    return "$whole° ${compass(whole)}"
}

/** The 8-point compass direction of whole degrees: N from 338° to 22°, NE from 23° to 67°, and so on. */
fun compass(wholeDeg: Int): String = COMPASS[Math.floorMod(Math.floorDiv(Math.floorMod(wholeDeg, 360) * 2 + 45, 90), 8)]

private val COMPASS = listOf("N", "NE", "E", "SE", "S", "SW", "W", "NW")

/** An apparent elevation with one decimal, rounded half away from zero, `-` as its minus sign: `23.4°`, `-12.3°` (INFO-9, SPEC 0.2). */
fun elevationText(apparentDeg: Double): String {
    val value = rounded(apparentDeg, 1)
    // A value that rounds to zero has no sign.
    val shown = if (value.signum() == 0) BigDecimal.ZERO.setScale(1) else value
    return "${shown.toPlainString()}°"
}

/** [value] rounded half away from zero to [decimals] places (SPEC 0.2). */
private fun rounded(value: Double, decimals: Int): BigDecimal = BigDecimal.valueOf(value).setScale(decimals, RoundingMode.HALF_UP)
