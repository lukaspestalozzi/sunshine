package sunshine.app.ui.panel

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.wrapContentHeight
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import sunshine.app.AppGraph
import sunshine.app.testhook.TestIds
import sunshine.app.ui.look.Palette

/**
 * The information panel (INFO-3), the region `Sun information` (the website's decision 14), top to
 * bottom: the row of the date chip, the time chip and `Now`, which stays in place while the rest
 * scrolls; the badge and the headline; the time tape; a footer with the `Details` toggle and the
 * progress; and, when expanded, the details. It takes the width that the layout gives it (the
 * compact and the wide layouts, package 25) and as much height as its content needs, scrolling
 * below the row where the layout gives it less. The row always takes the height that its chips
 * need, also where the layout gives the whole panel less (a window in split screen, whose narrow
 * panel wraps the chips onto three rows): no chip is ever left out (INFO-3, VIEW-11), and the rest
 * scrolls in what is left, which may be nothing (emulator round 9, `Now` left out by the row).
 * Package 26 fills the badge, the headline, the strip and the progress.
 *
 * - **Following** (INFO-11): the chips, the tape and the details follow the selected time and the
 *   crosshair at once, every frame of a move; what waits for rest (the horizon, the periods, the
 *   strip's states) is the engine's.
 * - **A launch** (INFO-4, VIEW-5): the panel's first showing in an activity selects the current
 *   time, unless the platform restored the activity's state ([sunshine.app.state.Selection.shownIn]).
 * - **The step** follows the overlay's choice and the resolution
 *   ([sunshine.app.state.Selection.follow]), bound here, where both exist, once per graph.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun Panel(graph: AppGraph, modifier: Modifier = Modifier) {
    DisposableEffect(graph) {
        graph.selection.follow(graph.overlay.enabled, graph.settings.values)
        onDispose {}
    }
    val host = LocalContext.current
    SideEffect { graph.selection.shownIn(host) }

    Column(
        modifier
            .fillMaxWidth()
            .background(Palette.Paper)
            .testTag(TestIds.SUN_PANEL)
            .semantics { contentDescription = "Sun information" }
            .padding(horizontal = 12.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        FlowRow(
            Modifier.fillMaxWidth().wrapContentHeight(Alignment.Top, unbounded = true),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            DateChip(graph)
            TimeChip(graph)
            NowButton(graph)
        }
        Column(
            Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            BadgeAndHeadline(graph)
            TimeTape(graph)
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                DetailsToggle(graph)
                TapeProgress(graph)
            }
            ExpandableDetails(graph)
        }
    }
}
