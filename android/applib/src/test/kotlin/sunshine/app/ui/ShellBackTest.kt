package sunshine.app.ui

import android.view.KeyEvent
import android.window.OnBackInvokedDispatcher
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import sunshine.app.AppGraph
import sunshine.app.SunshineApplication
import sunshine.app.state.Page
import sunshine.app.testhook.TestIds

/**
 * Back (VIEW-2, ANDROID-3, design D8 4): the shell's callback is the platform's first, at overlay
 * priority, so one back leaves `Search` although the keyboard is shown (the checkers' reading c3);
 * the back key is taken before the keyboard also where the platform sends it as a key; the
 * activity's back dispatcher goes back too, where the platform does not call the callbacks.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(application = SunshineApplication::class, qualifiers = "w400dp-h850dp-xhdpi")
class ShellBackTest {
    @get:Rule
    val compose: ComposeTestRule = createEmptyComposeRule()

    private val app: SunshineApplication = ApplicationProvider.getApplicationContext()
    private val graph: AppGraph get() = app.graph

    private fun launch(): MainActivity {
        SystemBack.optIn()
        return Robolectric.buildActivity(MainActivity::class.java).setup().get().also { compose.waitForIdle() }
    }

    /** Opens `Search` and types into its field, which takes the focus: the keyboard shows. */
    private fun typeInSearch() {
        compose.onNodeWithTag(TestIds.COORDINATES_LABEL).performClick()
        compose.waitForIdle()
        compose.onNodeWithTag(TestIds.SEARCH_FIELD).performTextInput("Inter")
        compose.waitForIdle()
        assertEquals(Page.SEARCH, graph.router.page.value)
    }

    @Test
    fun theShellsCallbackIsThePlatformsFirstAtOverlayPriority() {
        val activity = launch()
        val (priority, _) = SystemBack.callbacks(activity).first()
        assertEquals(OnBackInvokedDispatcher.PRIORITY_OVERLAY, priority)
    }

    @Test
    fun oneBackLeavesSearchAlthoughTheKeyboardIsShown() {
        val activity = launch()
        typeInSearch()
        assertTrue("the app takes the back before the keyboard", SystemBack.beforeKeyboard(activity))
        compose.waitForIdle()
        assertEquals(Page.MAP, graph.router.page.value)
        assertFalse(activity.isFinishing)
    }

    @Test
    fun theOverlayCallbackAloneLeavesSearch() {
        val activity = launch()
        typeInSearch()
        SystemBack.callbacks(activity).first { it.first == OnBackInvokedDispatcher.PRIORITY_OVERLAY }.second.onBackInvoked()
        compose.waitForIdle()
        assertEquals(Page.MAP, graph.router.page.value)
    }

    @Test
    fun theBackKeyIsTakenBeforeTheKeyboardAtItsRelease() {
        val activity = launch()
        typeInSearch()
        val decor = activity.window.decorView
        assertTrue("the key's press is taken", decor.dispatchKeyEventPreIme(KeyEvent(KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_BACK)))
        compose.waitForIdle()
        assertEquals(Page.SEARCH, graph.router.page.value)
        assertTrue("its release too", decor.dispatchKeyEventPreIme(KeyEvent(KeyEvent.ACTION_UP, KeyEvent.KEYCODE_BACK)))
        compose.waitForIdle()
        assertEquals(Page.MAP, graph.router.page.value)
    }

    @Test
    fun theActivitysBackDispatcherGoesBackAndThenClosesTheMapScreen() {
        val activity = launch()
        compose.onNodeWithTag(TestIds.SETTINGS_BUTTON).performClick()
        compose.waitForIdle()
        assertTrue(activity.onBackPressedDispatcher.hasEnabledCallbacks())
        activity.onBackPressedDispatcher.onBackPressed()
        compose.waitForIdle()
        assertEquals(Page.MAP, graph.router.page.value)
        assertFalse(activity.isFinishing)
        activity.onBackPressedDispatcher.onBackPressed()
        assertTrue("back on the map closes the map screen (ANDROID-3)", activity.isFinishing)
    }
}
