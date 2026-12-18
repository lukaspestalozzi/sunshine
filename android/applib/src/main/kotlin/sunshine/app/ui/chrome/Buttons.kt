package sunshine.app.ui.chrome

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import sunshine.app.AppGraph
import sunshine.app.state.Page
import sunshine.app.testhook.TestIds
import sunshine.app.ui.look.Symbol
import sunshine.app.ui.look.SymbolButton

/** The Settings button beside the search pill (VIEW-2, VIEW-10): a floating round button named `Settings`; opens `Settings`. */
@Composable
fun SettingsButton(graph: AppGraph, modifier: Modifier = Modifier) {
    SymbolButton(
        Symbol.SETTINGS,
        "Settings",
        onClick = { graph.router.open(Page.SETTINGS) },
        modifier = modifier.testTag(TestIds.SETTINGS_BUTTON),
        floating = true
    )
}

/**
 * The attribution button (VIEW-13): a floating round button with an information symbol, named
 * `Map information`, always shown; [onToggle] opens the attribution card where it is not shown and
 * closes it where it is.
 */
@Composable
fun AttributionButton(graph: AppGraph, modifier: Modifier = Modifier, onToggle: () -> Unit = {}) {
    SymbolButton(
        Symbol.INFO,
        AttributionTexts.BUTTON_NAME,
        onClick = onToggle,
        modifier = modifier.testTag(TestIds.ATTRIBUTION_BUTTON),
        floating = true
    )
}
