package sunshine.app.ui.panel

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import java.time.ZoneId
import kotlin.math.max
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

/** The space between the badge and the headline, beside it or above it. */
private val BADGE_GAP: Dp = 8.dp

/**
 * The badge and the headline (INFO-7, INFO-8), as one block of the panel's width: the headline
 * stands beside the badge, centred on it, unless it would be lower there than under the badge at
 * the whole width; then it goes under the badge (the website's decision 20 at large text: the
 * headline wraps under the badge). So the headline takes as few lines as it can and fits in the
 * panel at 200 % text, also with UTC offsets.
 */
@Composable
fun BadgeAndHeadline(graph: AppGraph, modifier: Modifier = Modifier) {
    val badge: @Composable () -> Unit = { Badge(graph) }
    val headline: @Composable () -> Unit = { Headline(graph) }
    Layout(contents = listOf(badge, headline), modifier = modifier) { (badges, headlines), constraints ->
        val gap = BADGE_GAP.roundToPx()
        val b = badges.first().measure(Constraints(maxWidth = constraints.maxWidth))
        val h = headlines.first()
        // Without a bound (a question of intrinsic width) the headline stands beside the badge on one line.
        val width = if (constraints.hasBoundedWidth) constraints.maxWidth else b.width + gap + h.maxIntrinsicWidth(Constraints.Infinity)
        val besideWidth = width - b.width - gap
        val besideHeight = if (besideWidth > 0) max(b.height, h.minIntrinsicHeight(besideWidth)) else Int.MAX_VALUE
        val underHeight = b.height + gap + h.minIntrinsicHeight(width)
        if (besideHeight <= underHeight) {
            val placed = h.measure(Constraints.fixedWidth(besideWidth))
            val height = max(b.height, placed.height)
            layout(width, height) {
                b.place(0, (height - b.height) / 2)
                placed.place(b.width + gap, (height - placed.height) / 2)
            }
        } else {
            val placed = h.measure(Constraints.fixedWidth(width))
            layout(width, b.height + gap + placed.height) {
                b.place(0, 0)
                placed.place(0, b.height + gap)
            }
        }
    }
}
