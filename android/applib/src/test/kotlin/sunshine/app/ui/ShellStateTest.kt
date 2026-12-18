package sunshine.app.ui

import android.os.Bundle
import android.os.Parcel
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.hasAnyAncestor
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNotSame
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import sunshine.app.AppGraph
import sunshine.app.state.Choice
import sunshine.app.state.Dialog
import sunshine.app.state.Page
import sunshine.app.state.Saved
import sunshine.app.state.SavedState
import sunshine.app.testhook.TestIds

/**
 * VIEW-4 after the platform ended the app in the background (spike S4): the activity's saved
 * state goes through the platform's parcel, the process's graph is dropped, and a new activity
 * starts with that state. The screen, its scroll position, its dialog and the area of its pages
 * come back; the camera, the time and the overlay choice are in the saved state for their
 * services to take.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(application = EndableApplication::class, qualifiers = "w400dp-h850dp-xhdpi")
class ShellStateTest {
    @get:Rule
    val compose: ComposeTestRule = createEmptyComposeRule()

    private val app: EndableApplication = ApplicationProvider.getApplicationContext()

    @Before
    fun optIn() = SystemBack.optIn()

    private fun saved(graph: AppGraph) = Saved(graph.router, graph.camera, graph.selection, graph.overlay)

    private fun tags(): Set<String> = compose
        .onAllNodes(SemanticsMatcher.keyIsDefined(SemanticsProperties.TestTag), useUnmergedTree = true)
        .fetchSemanticsNodes()
        .map { it.config[SemanticsProperties.TestTag] }
        .toSet()

    /** How far the settings page is scrolled, in px. */
    private fun settingsScroll(): Float = compose
        .onNode(
            SemanticsMatcher.keyIsDefined(SemanticsProperties.VerticalScrollAxisRange) and hasAnyAncestor(hasTestTag(TestIds.SETTINGS_PAGE))
        )
        .fetchSemanticsNode()
        .config[SemanticsProperties.VerticalScrollAxisRange]
        .value()

    @Test
    fun aReturnAfterTheProcessEndedShowsThePageWhereItWasWithItsDialog() {
        val first = Robolectric.buildActivity(MainActivity::class.java).setup()
        compose.waitForIdle()
        compose.onNodeWithTag(TestIds.SETTINGS_BUTTON).performClick()
        compose.onNodeWithTag(TestIds.DEBUG_SWITCH_AGREEMENT, useUnmergedTree = true).performScrollTo()
        compose.waitForIdle()
        val scrolled = settingsScroll()
        assertTrue("the page is scrolled: $scrolled", scrolled > 0f)
        val graph = app.graph
        graph.router.openDialog(Dialog.ChoiceOf(Choice.SHADE_RESOLUTION))
        compose.waitForIdle()
        val before = saved(graph).state()
        assertNotNull(before.area)

        val state = Bundle()
        first.saveInstanceState(state).pause().stop().destroy()
        val kept = parcelled(state)
        // Read before the new activity restores from it: the registry takes its entries out.
        val savedState = savedIn(parcelled(state))
        app.endProcess()

        val second = Robolectric.buildActivity(MainActivity::class.java).setup(kept)
        compose.waitForIdle()
        val restored = app.graph
        assertNotSame("a new process", graph, restored)
        assertEquals(Page.SETTINGS, restored.router.page.value)
        assertEquals(Dialog.ChoiceOf(Choice.SHADE_RESOLUTION), restored.router.dialog.value)
        assertEquals(before.area, restored.router.area.value)
        assertTrue("the dialog is shown", TestIds.CHOICE_DIALOG in tags())
        assertEquals("the saved state holds the camera, the time and the overlay choice", before, savedState)

        SystemBack.press(second.get())
        compose.waitForIdle()
        assertNull(restored.router.dialog.value)
        assertEquals("the page is where it was", scrolled, settingsScroll(), 0.5f)

        SystemBack.press(second.get())
        compose.waitForIdle()
        assertEquals(Page.MAP, restored.router.page.value)
        SystemBack.press(second.get())
        assertTrue("back on the map closes the map screen", second.get().isFinishing)
    }

    @Test
    fun aStartWithoutSavedStateOpensTheMapAlsoWhileTheProcessLivesOn() {
        // ANDROID-3, VIEW-5: removed from the recent apps while a download keeps the process
        // running, the activity ends without saved state; the next start is a launch.
        val first = Robolectric.buildActivity(MainActivity::class.java).setup()
        compose.waitForIdle()
        compose.onNodeWithTag(TestIds.SETTINGS_BUTTON).performClick()
        compose.waitForIdle()
        val graph = app.graph
        graph.router.openDialog(Dialog.ChoiceOf(Choice.SHADE_RESOLUTION))
        compose.waitForIdle()
        first.pause().stop().destroy()

        Robolectric.buildActivity(MainActivity::class.java).setup()
        compose.waitForIdle()
        assertSame("the same process", graph, app.graph)
        assertEquals(Page.MAP, graph.router.page.value)
        assertNull(graph.router.dialog.value)
        assertNull(graph.router.area.value)
        assertTrue("the map screen is shown", TestIds.SETTINGS_BUTTON in tags())
    }

    @Test
    fun aPageThatWasLeftStartsAfreshNextTime() {
        Robolectric.buildActivity(MainActivity::class.java).setup()
        compose.waitForIdle()
        compose.onNodeWithTag(TestIds.SETTINGS_BUTTON).performClick()
        compose.onNodeWithTag(TestIds.DEBUG_SWITCH_AGREEMENT, useUnmergedTree = true).performScrollTo()
        compose.waitForIdle()
        assertTrue(settingsScroll() > 0f)
        compose.onNodeWithTag(TestIds.SETTINGS_BACK).performClick()
        compose.waitForIdle()
        compose.onNodeWithTag(TestIds.SETTINGS_BUTTON).performClick()
        compose.waitForIdle()
        assertEquals(0f, settingsScroll(), 0f)
    }

    /** [bundle] after the platform's parcel. */
    private fun parcelled(bundle: Bundle): Bundle {
        val parcel = Parcel.obtain()
        try {
            parcel.writeBundle(bundle)
            parcel.setDataPosition(0)
            return parcel.readBundle(javaClass.classLoader)!!
        } finally {
            parcel.recycle()
        }
    }

    /** The app's state in the activity's saved state, wherever the registry keeps it. */
    private fun savedIn(bundle: Bundle): SavedState? {
        fun find(b: Bundle): Bundle? {
            for (key in b.keySet()) {
                @Suppress("DEPRECATION")
                val value = b.get(key)
                if (key == Saved.KEY && value is Bundle) return value
                if (value is Bundle) find(value)?.let { return it }
            }
            return null
        }
        return find(bundle)?.let { Saved.decode(it) }
    }
}
