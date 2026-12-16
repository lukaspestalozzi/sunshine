package sunshine.app.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.testTagsAsResourceId
import sunshine.app.AppGraph
import sunshine.app.state.Dialog
import sunshine.app.state.Page
import sunshine.app.testhook.TestIds
import sunshine.app.ui.chrome.MapChrome
import sunshine.app.ui.map.MapView
import sunshine.app.ui.pages.ChoiceDialog
import sunshine.app.ui.pages.CustomResolutionPage
import sunshine.app.ui.pages.DeleteDialog
import sunshine.app.ui.pages.LicencesDialog
import sunshine.app.ui.pages.OfflineMapsPage
import sunshine.app.ui.pages.SearchPage
import sunshine.app.ui.pages.SettingsPage
import sunshine.app.ui.panel.DateDialog
import sunshine.app.ui.panel.TimeDialog

/**
 * The shell (VIEW-1, VIEW-2, design D4.11): the screen that the router names, the dialog over it,
 * and back. A page replaces the map screen while it is open. [onLeave] closes the map screen when
 * back finds nothing to go back to (ANDROID-3). The root sets `testTagsAsResourceId`, so that UI
 * Automator finds the test ids on the emulator. Package 18 writes the look, the transitions and
 * predictive back.
 */
@OptIn(ExperimentalComposeUiApi::class)
@Composable
fun App(graph: AppGraph, onLeave: () -> Unit) {
    MaterialTheme {
        Box(Modifier.fillMaxSize().semantics { testTagsAsResourceId = true }) {
            when (graph.router.page.value) {
                Page.MAP -> MapScreen(graph)
                Page.SETTINGS -> SettingsPage(graph)
                Page.SEARCH -> SearchPage(graph)
                Page.CUSTOM_RESOLUTION -> CustomResolutionPage(graph)
                Page.OFFLINE_MAPS -> OfflineMapsPage(graph)
            }
            when (val dialog = graph.router.dialog.value) {
                null -> {}
                Dialog.Date -> DateDialog(graph)
                Dialog.Time -> TimeDialog(graph)
                is Dialog.ChoiceOf -> ChoiceDialog(graph, dialog.choice)
                is Dialog.DeleteRegion -> DeleteDialog(graph, dialog.regionId)
                Dialog.Licences -> LicencesDialog(graph)
            }
        }
        BackHandler {
            if (!graph.router.back()) onLeave()
        }
    }
}

/** The map screen (VIEW-1): the map under its floating elements. */
@Composable
fun MapScreen(graph: AppGraph, modifier: Modifier = Modifier) {
    Box(modifier.fillMaxSize().testTag(TestIds.MAP_SCREEN)) {
        MapView(graph)
        MapChrome(graph)
    }
}
