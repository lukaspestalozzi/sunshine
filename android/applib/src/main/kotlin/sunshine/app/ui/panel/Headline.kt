package sunshine.app.ui.panel

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.semantics
import java.time.ZoneId
import sunshine.app.AppGraph
import sunshine.app.testhook.TestIds
import sunshine.app.ui.look.Palette
import sunshine.app.ui.look.TypeScale
import sunshine.core.Periods
import sunshine.core.formatClock

/**
 * The headline's parts (INFO-8), each kept on one line where it fits: `Sunshine`, then each
 * period `10:09–14:51` with a comma after all but the last, or `…` while the periods load (null),
 * `unknown` where they are unknown, `none this day` where there are none. Each time is `HH:mm` in
 * [zone], with its UTC offset where that differs from the selected time's ([selectedMs]); a period
 * that runs to the end of the day ends at `00:00`.
 */
fun headlineParts(periods: Periods?, zone: ZoneId, selectedMs: Long): List<String> {
    if (periods == null) return listOf("Sunshine", "…")
    val list = periods.list ?: return listOf("Sunshine", "unknown")
    if (list.isEmpty()) return listOf("Sunshine", "none this day")
    return listOf("Sunshine") +
        list.mapIndexed { k, range ->
            val period = "${formatClock(range.first, zone, selectedMs)}–${formatClock(range.last, zone, selectedMs)}"
            if (k < list.size - 1) "$period," else period
        }
}

/** The headline's text as one line: its parts joined by spaces. */
fun headlineText(periods: Periods?, zone: ZoneId, selectedMs: Long): String = headlineParts(periods, zone, selectedMs).joinToString(" ")

/** The space between the headline's parts, as a share of the text size: about one space of the face. */
private const val SPACE_EM = 0.28f

/**
 * The headline (INFO-8): the day's sun periods at the crosshair (`Point.periods`), `Sunshine …`
 * while they load. Its parts flow from line to line, so that it wraps between periods, never
 * inside one, and is never cut off; a part wider than the whole line wraps inside, as it must to
 * be read whole. One element for the screen reader.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun Headline(graph: AppGraph, modifier: Modifier = Modifier) {
    val periods = graph.point.periods.value
    val selection = graph.selection
    val parts = headlineParts(periods, selection.day.value.zone, selection.instant.value)
    val style = TypeScale.titleSmall
    val space = with(LocalDensity.current) { (style.fontSize * SPACE_EM).toDp() }
    FlowRow(
        modifier
            .testTag(TestIds.SUNSHINE_HEADLINE)
            .semantics(mergeDescendants = true) {},
        horizontalArrangement = Arrangement.spacedBy(space)
    ) {
        for (part in parts) Text(part, color = Palette.Ink, style = style)
    }
}
