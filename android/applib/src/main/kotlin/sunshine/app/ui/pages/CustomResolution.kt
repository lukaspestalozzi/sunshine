package sunshine.app.ui.pages

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import kotlin.math.roundToInt
import sunshine.app.AppGraph
import sunshine.app.data.Resolution
import sunshine.app.data.SettingsFormat
import sunshine.app.state.Page
import sunshine.app.testhook.TestIds
import sunshine.app.ui.look.PageScaffold
import sunshine.app.ui.look.SunSlider
import sunshine.app.ui.look.TypeScale

/**
 * The `Custom resolution` page (OVL-9): two sliders, the cell size and the time step, each with
 * its value; the change takes effect when the page is left (CFG-1), by its back arrow or the
 * platform's back, and not before.
 *
 * The values not yet taken over are the page's own, in `remember` (not saved with the page's
 * state): they last while the activity lives, through a change of size (the activity handles it
 * itself), and are lost when the platform ends the app (VIEW-4), or when the app is closed on this
 * page; the page then opens again with the stored values.
 */
@Composable
fun CustomResolutionPage(graph: AppGraph, modifier: Modifier = Modifier) {
    val stored = graph.settings.values.value.customResolution
    val cell = remember { mutableStateOf(stored.cellPt) }
    val step = remember { mutableStateOf(stored.stepMinutes) }
    TakeOverWhenLeft(graph, cell, step)
    PageScaffold(
        title = CUSTOM_RESOLUTION_TITLE,
        onBack = { graph.router.back() },
        modifier = modifier.testTag(TestIds.CUSTOM_RESOLUTION_PAGE),
        backModifier = Modifier.customResolutionBack(),
        titleModifier = Modifier.customResolutionTitle()
    ) {
        CustomCellSlider(graph, cellPt = cell.value, onChange = { cell.value = it })
        CustomStepSlider(graph, stepMinutes = step.value, onChange = { step.value = it })
    }
}

private const val CUSTOM_RESOLUTION_TITLE = "Custom resolution"

/**
 * CFG-1: the values of the sliders take effect once the router has left the page. The page is
 * still drawn while it slides out, and sees the router leave it at once ([SideEffect]); without
 * a transition it is only disposed ([DisposableEffect]). A page disposed with the router still on
 * it (the activity ends) takes nothing over. Taking over the same values again changes nothing.
 */
@Composable
private fun TakeOverWhenLeft(graph: AppGraph, cell: MutableState<Int>, step: MutableState<Int>) {
    val takeOver = {
        val chosen = Resolution(cell.value, step.value)
        graph.settings.update { if (it.customResolution == chosen) it else it.copy(customResolution = chosen) }
    }
    if (graph.router.page.value != Page.CUSTOM_RESOLUTION) SideEffect { takeOver() }
    DisposableEffect(Unit) {
        onDispose { if (graph.router.page.value != Page.CUSTOM_RESOLUTION) takeOver() }
    }
}

/** The page's back arrow (VIEW-2): the scaffold's arrow, up to `Settings`. */
fun Modifier.customResolutionBack(): Modifier = testTag(TestIds.CUSTOM_RESOLUTION_BACK)

/** The page's title `Custom resolution`: the scaffold's title, a heading. */
fun Modifier.customResolutionTitle(): Modifier = testTag(TestIds.CUSTOM_RESOLUTION_TITLE)

/** The slider of the cell size, 1 to 8 pt in steps of 1 pt (OVL-9), with its value; [cellPt] is the page's value. */
@Composable
fun CustomCellSlider(
    graph: AppGraph,
    modifier: Modifier = Modifier,
    cellPt: Int = graph.settings.values.value.customResolution.cellPt,
    onChange: (Int) -> Unit = {}
) {
    val cells = SettingsFormat.CUSTOM_CELLS
    CustomSlider(
        SettingsFormat.LABEL_CUSTOM_CELL,
        SettingsFormat.pt(cellPt),
        value = { CustomCellValue(graph, cellPt = cellPt) },
        position = cells.indexOf(cellPt).coerceAtLeast(0),
        count = cells.size,
        onChange = { onChange(cells[it]) },
        modifier = modifier.testTag(TestIds.CUSTOM_SUN_SHADE_CELL)
    )
}

/** The cell slider's value: `2 pt`. */
@Composable
fun CustomCellValue(graph: AppGraph, modifier: Modifier = Modifier, cellPt: Int = graph.settings.values.value.customResolution.cellPt) {
    Text(SettingsFormat.pt(cellPt), modifier.testTag(TestIds.CUSTOM_SUN_SHADE_CELL_VALUE), style = TypeScale.bodyLarge)
}

/** The slider of the time step, 5, 10, 15, 20 or 30 min (OVL-9), with its value; [stepMinutes] is the page's value. */
@Composable
fun CustomStepSlider(
    graph: AppGraph,
    modifier: Modifier = Modifier,
    stepMinutes: Int = graph.settings.values.value.customResolution.stepMinutes,
    onChange: (Int) -> Unit = {}
) {
    val steps = SettingsFormat.CUSTOM_STEPS
    CustomSlider(
        SettingsFormat.LABEL_CUSTOM_STEP,
        SettingsFormat.minutes(stepMinutes),
        value = { CustomStepValue(graph, stepMinutes = stepMinutes) },
        position = steps.indexOf(stepMinutes).coerceAtLeast(0),
        count = steps.size,
        onChange = { onChange(steps[it]) },
        modifier = modifier.testTag(TestIds.CUSTOM_SUN_SHADE_STEP)
    )
}

/** The step slider's value: `5 min`. */
@Composable
fun CustomStepValue(
    graph: AppGraph,
    modifier: Modifier = Modifier,
    stepMinutes: Int = graph.settings.values.value.customResolution.stepMinutes
) {
    Text(SettingsFormat.minutes(stepMinutes), modifier.testTag(TestIds.CUSTOM_SUN_SHADE_STEP_VALUE), style = TypeScale.bodyLarge)
}

/**
 * A slider over the [count] stops of a list, at [position], under its [label] and its value: the
 * screen reader reads the label and [text] (LOOK-5). The [modifier] carries the slider's test id.
 */
@Composable
private fun CustomSlider(
    label: String,
    text: String,
    value: @Composable () -> Unit,
    position: Int,
    count: Int,
    onChange: (Int) -> Unit,
    modifier: Modifier
) {
    Column(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text(label, Modifier.weight(1f), style = TypeScale.bodyLarge)
            value()
        }
        SliderFrame {
            SunSlider(
                value = position.toFloat(),
                onChange = { onChange(stopIndex(it, count)) },
                range = 0f..(count - 1).toFloat(),
                steps = count - 2,
                modifier = modifier
                    .fillMaxWidth()
                    .semantics {
                        contentDescription = label
                        stateDescription = text
                    }
            )
        }
    }
}

/**
 * The frame of a page's slider: as wide as the page's content, and clipped to it. Material's
 * slider reports bounds 10 dp wider on each side than the track that takes its touches (they hold
 * the thumb at the track's ends); clipped, the slider's visible bounds are those that take the
 * touches, so a touch at either end of what it shows reaches it (the harness's step 89 grabs a
 * slider at its first or last stop there). The thumb lies inside the track, so nothing it draws
 * is cut.
 */
@Composable
internal fun SliderFrame(content: @Composable () -> Unit) {
    Box(Modifier.fillMaxWidth().clipToBounds()) { content() }
}

/** The stop nearest to a slider's position over the indices of a list of [count] stops. */
internal fun stopIndex(value: Float, count: Int): Int = value.roundToInt().coerceIn(0, count - 1)
