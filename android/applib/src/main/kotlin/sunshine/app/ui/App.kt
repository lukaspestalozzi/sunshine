package sunshine.app.ui

import android.os.Build
import android.window.OnBackInvokedCallback
import android.window.OnBackInvokedDispatcher
import androidx.activity.compose.BackHandler
import androidx.activity.compose.LocalActivity
import androidx.annotation.RequiresApi
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedContentTransitionScope
import androidx.compose.animation.ContentTransform
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.runtime.setValue
import androidx.compose.ui.ExperimentalComposeUiApi
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEvent
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreInterceptKeyBeforeSoftKeyboard
import androidx.compose.ui.input.key.type
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.testTagsAsResourceId
import androidx.compose.ui.unit.IntOffset
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import sunshine.app.AppGraph
import sunshine.app.state.Dialog
import sunshine.app.state.Page
import sunshine.app.testhook.TestIds
import sunshine.app.ui.chrome.MapChrome
import sunshine.app.ui.look.Motion
import sunshine.app.ui.look.NativeLook
import sunshine.app.ui.look.SunshineTheme
import sunshine.app.ui.map.ChromeBoxes
import sunshine.app.ui.map.LocalChromeBoxes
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
 * The shell (VIEW-1, VIEW-2, VIEW-4, design D4.11): the look of the app's surfaces
 * ([SunshineTheme], with reduced motion as the device has it), the screen that the router names
 * with a page transition of [Motion.PAGE_MS] (at once with reduced motion, LOOK-4), the dialog over
 * it, and back. A page replaces the map screen while it is open.
 *
 * - **Back** (VIEW-2, ANDROID-3, design D8 4): the platform's back, the keyboard's back key and a
 *   page's arrow all go to the router: a dialog closes, else a page goes up one level, else, on
 *   the map, [onLeave] closes the map screen, so that the next start is a launch. The app takes
 *   the back before the on-screen keyboard (STEPS 4.8; the checkers' reading c3 of VIEW-2: one
 *   back leaves `Search` although the keyboard is shown): on Android 13 and newer by a callback of
 *   the platform's overlay priority, which the platform asks before the keyboard's own; on every
 *   version by the back key taken before the keyboard (`onPreInterceptKeyBeforeSoftKeyboard`);
 *   else through the activity's back dispatcher. A dialog's window takes its own back.
 * - **Saved state** (VIEW-4): each page's `rememberSaveable` state (its scroll position) is kept
 *   under the page's name in the activity's saved state, so that a return after the platform
 *   ended the app shows the page where it was; a page that is left upwards forgets it. The
 *   router's, the camera's, the time's and the overlay's state is `Saved`'s.
 * - The root sets `testTagsAsResourceId`, so that UI Automator finds the test ids on the emulator.
 * - The date and clock dialogs follow the platform's conventions ([NativeLook], LOOK-2, D8 2).
 */
@OptIn(ExperimentalComposeUiApi::class)
@Composable
fun App(graph: AppGraph, onLeave: () -> Unit) {
    val device = graph.platform.device
    var reducedMotion by remember { mutableStateOf(device.reducedMotion()) }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) { reducedMotion = device.reducedMotion() }
    val leave by rememberUpdatedState(onLeave)
    val goBack: () -> Unit = remember(graph) { { if (!graph.router.back()) leave() } }

    SunshineTheme(reducedMotion = reducedMotion) {
        ShellBack(goBack)
        val pages = rememberSaveableStateHolder()
        val page = graph.router.page.value
        LaunchedEffect(page) {
            // A page that is neither open nor above the open one is left: it starts afresh next time.
            val kept = generateSequence(page) { it.parent }.toSet()
            for (p in Page.entries) if (p !in kept) pages.removeState(p.name)
        }
        Box(
            Modifier
                .fillMaxSize()
                .semantics { testTagsAsResourceId = true }
                .onPreInterceptKeyBeforeSoftKeyboard { backKey(it, goBack) }
        ) {
            val screen: @Composable (Page) -> Unit = { shown ->
                pages.SaveableStateProvider(shown.name) {
                    when (shown) {
                        Page.MAP -> MapScreen(graph)
                        Page.SETTINGS -> SettingsPage(graph)
                        Page.SEARCH -> SearchPage(graph)
                        Page.CUSTOM_RESOLUTION -> CustomResolutionPage(graph)
                        Page.OFFLINE_MAPS -> OfflineMapsPage(graph)
                    }
                }
            }
            if (reducedMotion) {
                // At once (LOOK-4): the new screen replaces the old one in the next frame.
                screen(page)
            } else {
                AnimatedContent(targetState = page, transitionSpec = { pageTransition() }, label = "page") { screen(it) }
            }
            when (val dialog = graph.router.dialog.value) {
                null -> {}
                Dialog.Date -> NativeLook { DateDialog(graph) }
                Dialog.Time -> NativeLook { TimeDialog(graph) }
                is Dialog.ChoiceOf -> ChoiceDialog(graph, dialog.choice)
                is Dialog.DeleteRegion -> DeleteDialog(graph, dialog.regionId)
                Dialog.Licences -> LicencesDialog(graph)
            }
        }
    }
}

/** The map screen (VIEW-1): the map under its floating elements, whose boxes the sun line stops before (INFO-10). */
@Composable
fun MapScreen(graph: AppGraph, modifier: Modifier = Modifier) {
    val boxes = remember { ChromeBoxes() }
    CompositionLocalProvider(LocalChromeBoxes provides boxes) {
        Box(modifier.fillMaxSize().testTag(TestIds.MAP_SCREEN)) {
            MapView(graph)
            MapChrome(graph)
        }
    }
}

/** How deep a page lies below the map: the map 0, `Settings` and `Search` 1, their pages 2. */
private val Page.depth: Int get() = generateSequence(parent) { it.parent }.count()

/**
 * A page's transition (LOOK-4): the new screen fades in while sliding an eighth of the width in
 * from the side it comes from (deeper from the right, back up from the left), the old one fades
 * out, in [Motion.PAGE_MS]. With reduced motion there is none: the shell shows the new screen at once.
 */
private fun AnimatedContentTransitionScope<Page>.pageTransition(): ContentTransform {
    val deeper = targetState.depth > initialState.depth
    val sign = if (deeper) 1 else -1
    val move = Motion.spec<IntOffset>(Motion.PAGE_MS, reduced = false)
    val fade = Motion.spec<Float>(Motion.PAGE_MS, reduced = false)
    return (fadeIn(fade) + slideInHorizontally(move) { sign * it / 8 }) togetherWith
        (fadeOut(fade) + slideOutHorizontally(move) { -sign * it / 8 })
}

/** The back key before the on-screen keyboard: taken at its release; true for both of its events. */
private fun backKey(event: KeyEvent, goBack: () -> Unit): Boolean {
    if (event.key != Key.Back) return false
    if (event.type == KeyEventType.KeyUp && !event.nativeKeyEvent.isCanceled) goBack()
    return true
}

/**
 * The platform's back (see [App]): on Android 13 and newer a callback of overlay priority, which
 * the platform asks first; the activity's back dispatcher on every version, which takes the back
 * before Android 13 and wherever the platform does not call the app's callbacks.
 */
@Composable
private fun ShellBack(goBack: () -> Unit) {
    BackHandler(onBack = goBack)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) OverlayBack(goBack)
}

@RequiresApi(Build.VERSION_CODES.TIRAMISU)
@Composable
private fun OverlayBack(goBack: () -> Unit) {
    val activity = LocalActivity.current ?: return
    val current by rememberUpdatedState(goBack)
    DisposableEffect(activity) {
        val dispatcher = activity.onBackInvokedDispatcher
        val callback = OnBackInvokedCallback { current() }
        dispatcher.registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_OVERLAY, callback)
        onDispose { dispatcher.unregisterOnBackInvokedCallback(callback) }
    }
}
