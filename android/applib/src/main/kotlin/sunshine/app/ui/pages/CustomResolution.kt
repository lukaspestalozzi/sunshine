package sunshine.app.ui.pages

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import sunshine.app.AppGraph
import sunshine.app.data.SettingsFormat
import sunshine.app.testhook.TestIds

/**
 * The `Custom resolution` page (OVL-9): two sliders, the cell size and the time step; the change
 * takes effect when the page is left (CFG-1). Package 22 writes it.
 */
@Composable
fun CustomResolutionPage(graph: AppGraph, modifier: Modifier = Modifier) {
    PageFrame(
        modifier.testTag(TestIds.CUSTOM_RESOLUTION_PAGE),
        back = { CustomResolutionBack(graph) },
        title = { CustomResolutionTitle() }
    ) {
        CustomCellSlider(graph)
        CustomStepSlider(graph)
    }
}

/** The page's back arrow (VIEW-2): up to `Settings`. */
@Composable
fun CustomResolutionBack(graph: AppGraph, modifier: Modifier = Modifier) {
    BackArrow(modifier.testTag(TestIds.CUSTOM_RESOLUTION_BACK)) { graph.router.back() }
}

/** The page's title `Custom resolution`. */
@Composable
fun CustomResolutionTitle(modifier: Modifier = Modifier) {
    Text("Custom resolution", modifier.testTag(TestIds.CUSTOM_RESOLUTION_TITLE).semantics { heading() })
}

/** The slider of the cell size, 1 to 8 pt, with its value. */
@Composable
fun CustomCellSlider(graph: AppGraph, modifier: Modifier = Modifier) {
    val cell = graph.settings.values.value.customResolution.cellPt
    Column(modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text("Sun & shade cell", Modifier.weight(1f))
            CustomCellValue(graph)
        }
        Slider(
            value = cell.toFloat(),
            onValueChange = {},
            valueRange = 1f..8f,
            steps = 6,
            modifier = Modifier.testTag(TestIds.CUSTOM_SUN_SHADE_CELL).semantics { contentDescription = "Sun & shade cell" }
        )
    }
}

/** The cell slider's value: `2 pt`. */
@Composable
fun CustomCellValue(graph: AppGraph, modifier: Modifier = Modifier) {
    Text(SettingsFormat.pt(graph.settings.values.value.customResolution.cellPt), modifier.testTag(TestIds.CUSTOM_SUN_SHADE_CELL_VALUE))
}

/** The slider of the time step, 5, 10, 15, 20 or 30 min, with its value. */
@Composable
fun CustomStepSlider(graph: AppGraph, modifier: Modifier = Modifier) {
    val index = SettingsFormat.CUSTOM_STEPS.indexOf(graph.settings.values.value.customResolution.stepMinutes)
    Column(modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text("Sun & shade step", Modifier.weight(1f))
            CustomStepValue(graph)
        }
        Slider(
            value = index.toFloat(),
            onValueChange = {},
            valueRange = 0f..(SettingsFormat.CUSTOM_STEPS.size - 1).toFloat(),
            steps = SettingsFormat.CUSTOM_STEPS.size - 2,
            modifier = Modifier.testTag(TestIds.CUSTOM_SUN_SHADE_STEP).semantics { contentDescription = "Sun & shade step" }
        )
    }
}

/** The step slider's value: `5 min`. */
@Composable
fun CustomStepValue(graph: AppGraph, modifier: Modifier = Modifier) {
    Text(
        SettingsFormat.minutes(graph.settings.values.value.customResolution.stepMinutes),
        modifier.testTag(TestIds.CUSTOM_SUN_SHADE_STEP_VALUE)
    )
}
