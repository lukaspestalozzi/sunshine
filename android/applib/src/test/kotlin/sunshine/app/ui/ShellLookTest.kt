package sunshine.app.ui

import android.provider.Settings
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.core.view.WindowCompat
import androidx.test.core.app.ApplicationProvider
import org.junit.After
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
import sunshine.app.ui.look.Motion

/**
 * The shell's look: a page's transition of [Motion.PAGE_MS], at once with the platform's "remove
 * animations" (LOOK-4); the window from edge to edge with dark icons on the system bars, also
 * with the device's dark mode on (design D8 5, LOOK-1), a page's controls clear of the bars.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(application = SunshineApplication::class, qualifiers = "w400dp-h850dp-xhdpi")
class ShellLookTest {
    @get:Rule
    val compose: ComposeTestRule = createEmptyComposeRule()

    private val app: SunshineApplication = ApplicationProvider.getApplicationContext()
    private val graph: AppGraph get() = app.graph

    @After
    fun animations() {
        Settings.Global.putFloat(app.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f)
    }

    private fun launch(): MainActivity = Robolectric.buildActivity(MainActivity::class.java).setup().get().also { compose.waitForIdle() }

    private fun tags(): Set<String> = compose
        .onAllNodes(SemanticsMatcher.keyIsDefined(SemanticsProperties.TestTag), useUnmergedTree = true)
        .fetchSemanticsNodes()
        .map { it.config[SemanticsProperties.TestTag] }
        .toSet()

    /** Opens `Settings` and answers what is shown one frame and two frames later. */
    private fun openSettingsFrames(): List<Set<String>> {
        launch()
        compose.mainClock.autoAdvance = false
        compose.runOnIdle { graph.router.open(Page.SETTINGS) }
        val frames = (1..2).map {
            compose.mainClock.advanceTimeByFrame()
            tags()
        }
        compose.mainClock.advanceTimeBy(Motion.PAGE_MS + 50L)
        val after = tags()
        compose.mainClock.autoAdvance = true
        assertTrue(TestIds.SETTINGS_PAGE in after)
        assertFalse("the map screen has left after ${Motion.PAGE_MS} ms", TestIds.MAP_SCREEN in after)
        return frames
    }

    @Test
    fun aPageOpensWithATransitionOf200ms() {
        val (_, second) = openSettingsFrames()
        assertTrue("the page comes in", TestIds.SETTINGS_PAGE in second)
        assertTrue("while the map screen goes", TestIds.MAP_SCREEN in second)
    }

    @Test
    fun aPageOpensAtOnceWithReducedMotion() {
        Settings.Global.putFloat(app.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 0f)
        val (_, second) = openSettingsFrames()
        assertTrue(TestIds.SETTINGS_PAGE in second)
        assertFalse("the map screen has gone at once", TestIds.MAP_SCREEN in second)
    }

    @Test
    fun theWindowGoesFromEdgeToEdgeWithDarkIconsOnTheBars() {
        val activity = launch()
        val bars = WindowCompat.getInsetsController(activity.window, activity.window.decorView)
        assertTrue(bars.isAppearanceLightStatusBars)
        assertTrue(bars.isAppearanceLightNavigationBars)
        val content = activity.findViewById<android.view.View>(android.R.id.content)
        val at = IntArray(2).also { content.getLocationInWindow(it) }
        assertEquals("the content starts at the window's top", 0, at[1])
        assertEquals("and fills it", activity.window.decorView.height, content.height)
    }

    @Test
    @Config(qualifiers = "w400dp-h850dp-night-xhdpi")
    fun theBarsKeepDarkIconsInDarkMode() {
        val activity = launch()
        val bars = WindowCompat.getInsetsController(activity.window, activity.window.decorView)
        assertTrue(bars.isAppearanceLightStatusBars)
        assertTrue(bars.isAppearanceLightNavigationBars)
    }

    @Test
    fun aPagesControlsAreClearOfTheSystemBars() {
        val activity = launch()
        val insets = androidx.core.view.ViewCompat.getRootWindowInsets(activity.window.decorView)!!
            .getInsets(androidx.core.view.WindowInsetsCompat.Type.systemBars())
        graph.router.open(Page.SETTINGS)
        compose.waitForIdle()
        val back = compose.onNodeWithTag(TestIds.SETTINGS_BACK).fetchSemanticsNode().boundsInWindow
        assertTrue("the back arrow (${back.top} px) is below the status bar (${insets.top} px)", back.top >= insets.top)
        assertTrue("and inside the window's width", back.left >= insets.left)
    }
}
