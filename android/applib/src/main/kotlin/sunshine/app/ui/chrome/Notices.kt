package sunshine.app.ui.chrome

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import sunshine.app.AppGraph
import sunshine.app.testhook.TestIds
import sunshine.app.ui.look.Notice

/** The offline notice's text (STATE-2). */
const val OFFLINE_TEXT = "You are offline. Map tiles may be missing."

/**
 * The offline notice (STATE-2): plain Ink text on Paper, not styled as an error, blocking
 * nothing, announced politely (LOOK-5). [MapChrome] shows it while `Connectivity` reports no
 * working internet; it disappears with the network's return. The website's slowed notice has no
 * counterpart in the app (STATE-2 and VIEW-10 give it to the website only).
 */
@Composable
fun OfflineNotice(graph: AppGraph, modifier: Modifier = Modifier) {
    Notice(OFFLINE_TEXT, modifier.testTag(TestIds.OFFLINE_NOTICE))
}
