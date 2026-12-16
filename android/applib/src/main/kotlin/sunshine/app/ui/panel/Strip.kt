package sunshine.app.ui.panel

import androidx.compose.foundation.layout.Box
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import sunshine.app.AppGraph
import sunshine.app.engine.progressPercent
import sunshine.app.testhook.TapeStep
import sunshine.app.testhook.TestIds
import sunshine.app.testhook.tapeSteps
import sunshine.app.ui.look.Hatching
import sunshine.app.ui.look.Palette
import sunshine.app.ui.look.TypeScale
import sunshine.core.Day
import sunshine.core.StepState

/**
 * The bands of the strip (INFO-6): each run of steps in one state, from the first step's start to
 * the start of the step after the run (the day's end after the last), in the order of [starts].
 */
data class StripBand(val state: StepState, val fromMs: Long, val toMs: Long)

fun stripBands(day: Day, starts: LongArray, states: List<StepState>): List<StripBand> {
    val bands = ArrayList<StripBand>()
    var k = 0
    while (k < starts.size) {
        var next = k + 1
        while (next < starts.size && states[next] == states[k]) next++
        bands += StripBand(states[k], starts[k], if (next < starts.size) starts[next] else day.endMs)
        k = next
    }
    return bands
}

/** The Ink edge above and below the strip, in dp: Sun is always drawn with an Ink edge (LOOK-1). */
private const val EDGE_DP = 1

/**
 * The tape's strip (INFO-6): each step of the selected day in its state's colour, Sun, Shade,
 * Night, hatched for unknown (LOOK-3) and Fog for not computed yet, between Ink edges. The time
 * tape gives it the whole day's width and moves it under the needle; each step lies at its
 * start's place on the day. Its steps are the selected steps (`Selection.steps`), their states
 * those of `Point.stripStates`.
 */
@Composable
fun Strip(graph: AppGraph, modifier: Modifier = Modifier) {
    val day = graph.selection.day.value
    val starts = graph.selection.steps.value
    val states = graph.point.stripStates(day, starts)
    val bands = stripBands(day, starts, states)
    Box(
        modifier
            .testTag(TestIds.TIME_TAPE_STRIP)
            .semantics {
                contentDescription = "Sun and shade of the day"
                tapeSteps = List(starts.size) { TapeStep(starts[it], stateValue(states[it])) }
            }
            .drawBehind { drawBands(day, bands) }
    )
}

private fun DrawScope.drawBands(day: Day, bands: List<StripBand>) {
    val span = (day.endMs - day.startMs).toFloat()
    if (span <= 0f) return
    val pxPerMs = size.width / span
    val hatch = Hatching.brush(density)
    for (band in bands) {
        val left = (band.fromMs - day.startMs) * pxPerMs
        val right = (band.toMs - day.startMs) * pxPerMs
        val topLeft = Offset(left, 0f)
        val extent = Size(right - left, size.height)
        when (band.state) {
            StepState.SUN -> drawRect(Palette.Sun, topLeft, extent)
            StepState.SHADE -> drawRect(Palette.Shade, topLeft, extent)
            StepState.NIGHT -> drawRect(Palette.Night, topLeft, extent)
            StepState.UNKNOWN -> drawRect(hatch, topLeft, extent)
            StepState.NOT_COMPUTED -> drawRect(Palette.Fog, topLeft, extent)
        }
    }
    val edge = EDGE_DP.dp.toPx()
    drawRect(Palette.Ink, Offset.Zero, Size(size.width, edge))
    drawRect(Palette.Ink, Offset(0f, size.height - edge), Size(size.width, edge))
}

/** The progress of the day's steps in the panel's footer (INFO-6): `<p> %` of the strip's steps that are ready, rounded down. */
@Composable
fun TapeProgress(graph: AppGraph, modifier: Modifier = Modifier) {
    val day = graph.selection.day.value
    val states = graph.point.stripStates(day, graph.selection.steps.value)
    Text("${progressPercent(states)} %", modifier.testTag(TestIds.TAPE_PROGRESS), color = Palette.Ink, style = TypeScale.labelMedium)
}
