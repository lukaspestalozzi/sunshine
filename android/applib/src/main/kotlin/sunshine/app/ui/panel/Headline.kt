package sunshine.app.ui.panel

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import sunshine.app.AppGraph
import sunshine.app.testhook.TestIds

/** The headline (INFO-8): the day's sun periods, `…` while they load. Package 26 writes it. */
@Composable
fun Headline(graph: AppGraph, modifier: Modifier = Modifier) {
    Text("Sunshine …", modifier.testTag(TestIds.SUNSHINE_HEADLINE))
}
