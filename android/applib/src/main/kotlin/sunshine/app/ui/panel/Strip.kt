package sunshine.app.ui.panel

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import sunshine.app.AppGraph
import sunshine.app.testhook.SunshineValues
import sunshine.app.testhook.TapeStep
import sunshine.app.testhook.TestIds
import sunshine.app.testhook.tapeSteps

/** The tape's strip (INFO-6): each step of the selected day in its state's colour. Package 26 writes it. */
@Composable
fun Strip(graph: AppGraph, modifier: Modifier = Modifier) {
    // Until package 26 gives each step its state, the selected day's steps are not computed yet.
    val steps = graph.selection.steps.value
    Box(
        modifier
            .background(Color(0xFFE1E6EB))
            .testTag(TestIds.TIME_TAPE_STRIP)
            .semantics {
                contentDescription = "Sun and shade of the day"
                tapeSteps = steps.map { TapeStep(it, SunshineValues.NOT_COMPUTED) }
            }
    )
}

/** The progress of the day's steps in the panel's footer (INFO-6). */
@Composable
fun TapeProgress(graph: AppGraph, modifier: Modifier = Modifier) {
    Text("…", modifier.testTag(TestIds.TAPE_PROGRESS))
}
