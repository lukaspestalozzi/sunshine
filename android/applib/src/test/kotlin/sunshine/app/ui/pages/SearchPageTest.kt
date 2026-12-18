package sunshine.app.ui.pages

import android.content.Intent
import android.view.WindowInsets
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsNodeInteraction
import androidx.compose.ui.test.click
import androidx.compose.ui.test.hasAnyAncestor
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTouchInput
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import sunshine.app.AppGraph
import sunshine.app.SunshineApplication
import sunshine.app.state.Page
import sunshine.app.state.SearchState
import sunshine.app.testhook.TestIds
import sunshine.app.ui.EndableApplication
import sunshine.app.ui.MainActivity
import sunshine.app.ui.SystemBack

/**
 * The `Search` page (FIND-1, FIND-3, FIND-4, FIND-7, SRC-2, VIEW-2, LOOK-5) in the app's shell as
 * the app launches it, without a network (QA-6): the field at the opening, the clear button, an
 * entry with its texts, the linked attribution, choosing an entry.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(application = EndableApplication::class, qualifiers = "w400dp-h850dp-xhdpi")
class SearchPageTest {
    @get:Rule
    val compose: ComposeTestRule = createEmptyComposeRule()

    private val app: SunshineApplication = ApplicationProvider.getApplicationContext()
    private val graph: AppGraph get() = app.graph

    @Before
    fun optIn() = SystemBack.optIn()

    private fun launch(): MainActivity = Robolectric.buildActivity(MainActivity::class.java).setup().get().also { compose.waitForIdle() }

    private fun node(id: String): SemanticsNodeInteraction = compose.onNodeWithTag(id, useUnmergedTree = true)

    /** Whether [id] is on the screen with a size, as the harness's `is shown` reads it. */
    private fun shown(id: String): Boolean = compose.onAllNodes(hasTestTag(id), useUnmergedTree = true).fetchSemanticsNodes().any {
        it.size.width > 0 && it.size.height > 0
    }

    private fun openSearch(): MainActivity = launch().also {
        node(TestIds.COORDINATES_LABEL).performClick()
        compose.waitForIdle()
    }

    /** The texts of [node] and of the nodes in it, in order, as the harness reads a visible text: a link inside a text is the text's. */
    private fun visibleText(node: SemanticsNode): String {
        fun parts(n: SemanticsNode): List<String> {
            val editable = n.config.getOrNull(SemanticsProperties.EditableText)?.text
            val own = if (editable !=
                null
            ) {
                listOfNotNull(editable.ifEmpty { null })
            } else {
                n.config.getOrNull(SemanticsProperties.Text)?.map { it.text }
                    ?: emptyList()
            }
            val below = n.children.filter {
                !(own.isNotEmpty() && it.config.contains(SemanticsProperties.LinkTestMarker))
            }.flatMap { parts(it) }
            return (own + below).map { it.trim() }.filter { it.isNotEmpty() }
        }
        return parts(node).joinToString(" ").replace(Regex("\\s+"), " ")
    }

    private fun visibleText(id: String): String = visibleText(node(id).fetchSemanticsNode())

    /** Whether the keyboard is shown, as the harness's model on the JVM reads it: asked for, and the focus in a text editor. */
    private fun keyboardShown(activity: MainActivity): Boolean {
        val decor = activity.window.decorView
        val controller = decor.windowInsetsController ?: return false
        val requested = controller.javaClass.getMethod("getRequestedVisibleTypes").invoke(controller) as Int
        return requested and WindowInsets.Type.ime() != 0 && decor.findFocus()?.onCheckIsTextEditor() == true
    }

    private fun typeIn(text: String) {
        node(TestIds.SEARCH_FIELD).performTextInput(text)
        compose.waitForIdle()
    }

    @Test
    fun theFieldIsEmptyFocusedAndTheKeyboardShownWhenSearchOpens() {
        val activity = openSearch()
        assertEquals(Page.SEARCH, graph.router.page.value)
        assertTrue(shown(TestIds.SEARCH_PAGE))
        assertEquals(SearchState.PLACEHOLDER, visibleText(TestIds.SEARCH_FIELD))
        assertEquals(true, node(TestIds.SEARCH_FIELD).fetchSemanticsNode().config.getOrNull(SemanticsProperties.Focused))
        assertTrue("the keyboard is shown", keyboardShown(activity))
        assertFalse(shown(TestIds.SEARCH_CLEAR))
        assertFalse(shown(TestIds.SEARCH_NOTICE))
        assertFalse(shown(TestIds.SEARCH_NONE_FOUND))
        assertFalse(shown(TestIds.SEARCH_ATTRIBUTION))
        assertEquals(
            listOf("Back"),
            node(TestIds.SEARCH_BACK).fetchSemanticsNode().config.getOrNull(SemanticsProperties.ContentDescription)
        )
    }

    @Test
    fun theClearButtonShowsWhileTheFieldHoldsTextAndEmptiesIt() {
        openSearch()
        typeIn("e")
        assertTrue(shown(TestIds.SEARCH_CLEAR))
        assertEquals(
            listOf("Clear"),
            node(TestIds.SEARCH_CLEAR).fetchSemanticsNode().config.getOrNull(SemanticsProperties.ContentDescription)
        )
        assertEquals("e", visibleText(TestIds.SEARCH_FIELD))
        node(TestIds.SEARCH_CLEAR).performClick()
        compose.waitForIdle()
        assertFalse(shown(TestIds.SEARCH_CLEAR))
        assertEquals(SearchState.PLACEHOLDER, visibleText(TestIds.SEARCH_FIELD))
        assertEquals("", graph.search.text.value)
        assertEquals(true, node(TestIds.SEARCH_FIELD).fetchSemanticsNode().config.getOrNull(SemanticsProperties.Focused))
    }

    @Test
    fun anEntryShowsItsTitleSecondLineAndDistanceAndTheAttributionBelowIt() {
        openSearch()
        typeIn("46.5935, 7.9091")
        val place = graph.search.results.value.single()
        assertEquals("46.5935, 7.9091", visibleText(TestIds.searchResultTitle(1)))
        assertEquals("coordinates", visibleText(TestIds.searchResultLine(1)))
        assertEquals(graph.search.distance(place), visibleText(TestIds.searchResultDistance(1)))
        assertEquals("46.5935, 7.9091 coordinates ${graph.search.distance(place)}", visibleText(TestIds.searchResult(1)))
        assertEquals("Search: Photon by komoot, © OpenStreetMap contributors", visibleText(TestIds.SEARCH_ATTRIBUTION))
        val entry = node(TestIds.searchResult(1)).fetchSemanticsNode().boundsInRoot
        val attribution = node(TestIds.SEARCH_ATTRIBUTION).fetchSemanticsNode().boundsInRoot
        assertTrue("the attribution lies below the entry", attribution.top >= entry.bottom)
        assertTrue("the entry is at least 48 dp high", entry.height >= 96f)
        assertFalse(shown(TestIds.SEARCH_NONE_FOUND))
    }

    @Test
    fun theLinksOfTheAttributionOpenOutsideTheAppAndLeaveThePageAsItWas() {
        openSearch()
        typeIn("46.5935, 7.9091")
        for ((word, address) in listOf(SearchTexts.PHOTON to SearchTexts.PHOTON_ADDRESS, SearchTexts.OSM to SearchTexts.OSM_ADDRESS)) {
            val link = compose.onNode(hasText(word) and hasAnyAncestor(hasTestTag(TestIds.SEARCH_ATTRIBUTION)), useUnmergedTree = true)
            val text = link.fetchSemanticsNode().config.getOrNull(SemanticsProperties.Text)!!.single()
            assertTrue("$word is a link", text.getLinkAnnotations(0, text.length).isNotEmpty())
            // LOOK-5: a link inside text is at least 24 × 24 dp to touch (48 px here).
            val touch = link.fetchSemanticsNode().touchBoundsInRoot
            assertTrue("$word is ${touch.width} × ${touch.height} px to touch", touch.width >= 48f && touch.height >= 48f)
            link.performTouchInput { click(center) }
            compose.waitForIdle()
            val started = shadowOf(app).nextStartedActivity
            assertEquals(Intent.ACTION_VIEW, started?.action)
            assertEquals(address, started?.dataString)
            assertNull("one tap opens it once", shadowOf(app).nextStartedActivity)
            assertEquals(Page.SEARCH, graph.router.page.value)
            assertEquals("46.5935, 7.9091", visibleText(TestIds.SEARCH_FIELD))
        }
    }

    @Test
    fun choosingAnEntryCentresTheMapOnItAndClosesThePage() {
        openSearch()
        typeIn("46.5935, 7.9091")
        node(TestIds.searchResult(1)).performClick()
        compose.waitForIdle()
        assertEquals(Page.MAP, graph.router.page.value)
        assertEquals(46.5935, graph.camera.camera.value.center.lat, 1e-9)
        assertEquals(7.9091, graph.camera.camera.value.center.lon, 1e-9)
        assertFalse(shown(TestIds.SEARCH_PAGE))
    }

    @Test
    fun searchOpensWithAnEmptyFieldAgainAfterAnEarlierSearch() {
        val activity = openSearch()
        typeIn("46.5935, 7.9091")
        node(TestIds.SEARCH_BACK).performClick()
        compose.waitForIdle()
        assertEquals(Page.MAP, graph.router.page.value)
        node(TestIds.COORDINATES_LABEL).performClick()
        compose.waitForIdle()
        assertEquals(SearchState.PLACEHOLDER, visibleText(TestIds.SEARCH_FIELD))
        assertFalse(shown(TestIds.searchResult(1)))
        assertEquals(true, node(TestIds.SEARCH_FIELD).fetchSemanticsNode().config.getOrNull(SemanticsProperties.Focused))
        assertTrue("the keyboard is shown", keyboardShown(activity))
    }

    @Test
    fun aTextLeftWithoutAChoiceIsARecentEntryAndChoosingItPutsItIntoTheField() {
        openSearch()
        typeIn("46.5935, 7.9091")
        node(TestIds.SEARCH_BACK).performClick()
        compose.waitForIdle()
        node(TestIds.COORDINATES_LABEL).performClick()
        compose.waitForIdle()
        assertFalse("coordinates are never recorded (FIND-8)", shown(TestIds.SEARCH_RECENT_HEADING))
        typeIn("  Jungfrau   joch ")
        node(TestIds.SEARCH_BACK).performClick()
        compose.waitForIdle()
        node(TestIds.COORDINATES_LABEL).performClick()
        compose.waitForIdle()
        assertEquals("Recent", visibleText(TestIds.SEARCH_RECENT_HEADING))
        assertEquals("Jungfrau joch", visibleText(TestIds.searchRecentTitle(1)))
        assertEquals("search", visibleText(TestIds.searchRecentLine(1)))
        assertFalse(shown(TestIds.searchRecentDistance(1)))
        assertFalse(shown(TestIds.searchRecent(2)))
        assertFalse(shown(TestIds.SEARCH_ATTRIBUTION))
        val heading = node(TestIds.SEARCH_RECENT_HEADING).fetchSemanticsNode().boundsInRoot
        val entry = node(TestIds.searchRecent(1)).fetchSemanticsNode().boundsInRoot
        assertTrue("the entry lies below the heading", entry.top >= heading.bottom)
        assertTrue("the entry is at least 48 dp high", entry.height >= 96f)
        node(TestIds.searchRecent(1)).performClick()
        compose.waitForIdle()
        assertEquals("Jungfrau joch", graph.search.text.value)
        assertEquals(Page.SEARCH, graph.router.page.value)
        assertFalse(shown(TestIds.SEARCH_RECENT_HEADING))
    }

    @Test
    fun theNoticeLineIsAPoliteLiveRegionThatShowsNothingWithoutANotice() {
        openSearch()
        typeIn("eig")
        val notice = node(TestIds.SEARCH_NOTICE).fetchSemanticsNode()
        assertEquals(LiveRegionMode.Polite, notice.config.getOrNull(SemanticsProperties.LiveRegion))
        assertEquals(graph.search.notice.value ?: "", visibleText(notice))
        assertEquals(graph.search.notice.value != null, shown(TestIds.SEARCH_NOTICE))
        node(TestIds.SEARCH_CLEAR).performClick()
        compose.waitForIdle()
        assertNull(graph.search.notice.value)
        assertFalse(shown(TestIds.SEARCH_NOTICE))
        assertEquals(
            LiveRegionMode.Polite,
            node(TestIds.SEARCH_NOTICE).fetchSemanticsNode().config.getOrNull(SemanticsProperties.LiveRegion)
        )
    }
}
