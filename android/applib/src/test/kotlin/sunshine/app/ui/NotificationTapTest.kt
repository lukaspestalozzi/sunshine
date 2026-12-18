package sunshine.app.ui

import android.content.Intent
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.test.core.app.ApplicationProvider
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import sunshine.app.state.Page

/** A tap on the download's notification opens `Offline maps` (design D8 8), whether the activity starts or is there. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(application = EndableApplication::class, qualifiers = "w400dp-h850dp-xhdpi")
class NotificationTapTest {
    @get:Rule
    val compose: ComposeTestRule = createEmptyComposeRule()

    private val app: EndableApplication = ApplicationProvider.getApplicationContext()

    private fun tap(): Intent = Intent(app, MainActivity::class.java).putExtra(MainActivity.EXTRA_PAGE, MainActivity.PAGE_OFFLINE_MAPS)

    @Test
    fun aTapStartsTheAppOnOfflineMaps() {
        Robolectric.buildActivity(MainActivity::class.java, tap()).setup()
        compose.waitForIdle()
        assertEquals(Page.OFFLINE_MAPS, app.graph.router.page.value)
    }

    @Test
    fun aTapBringsTheAppToOfflineMaps() {
        val controller = Robolectric.buildActivity(MainActivity::class.java).setup()
        compose.waitForIdle()
        assertEquals(Page.MAP, app.graph.router.page.value)
        controller.newIntent(tap())
        compose.waitForIdle()
        assertEquals(Page.OFFLINE_MAPS, app.graph.router.page.value)
    }

    @Test
    fun aLaunchWithoutTheTapShowsTheMap() {
        Robolectric.buildActivity(MainActivity::class.java).setup()
        compose.waitForIdle()
        assertEquals(Page.MAP, app.graph.router.page.value)
    }
}
