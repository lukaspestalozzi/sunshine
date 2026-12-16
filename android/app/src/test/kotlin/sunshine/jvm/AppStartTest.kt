package sunshine.jvm

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toPixelMap
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import sunshine.app.SunshineApplication
import sunshine.app.platform.RealClock
import sunshine.app.platform.RealPlatform
import sunshine.app.platform.RealTasks
import sunshine.app.ui.MainActivity

/**
 * The delivered app as its manifest declares it (a unit test of :app, not a suite): the app's own
 * application with the real platform, and its activity drawing Fog from edge to edge where no
 * element of the map screen covers the map.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w400dp-h850dp-xhdpi")
class AppStartTest {
    @get:Rule
    val compose = createAndroidComposeRule<MainActivity>()

    @Test
    fun theAppStartsWithTheRealPlatformAndNoHook() {
        val app = compose.activity.application
        assertTrue(app is SunshineApplication)
        val platform = (app as SunshineApplication).platform
        assertTrue(platform is RealPlatform)
        assertTrue(platform.clock is RealClock)
        assertTrue(platform.tasks is RealTasks)
        assertNull(platform.hook)
        assertSame(platform, app.graph.platform)
    }

    @Test
    fun theWindowIsFogFromEdgeToEdge() {
        val image = compose.onRoot().captureToImage().toPixelMap()
        assertEquals(800, image.width)
        assertEquals(1700, image.height)
        val fog = Color(0xFFE1E6EB)
        for ((x, y) in listOf(0 to 0, 799 to 0, 0 to 849, 799 to 849)) {
            assertEquals("pixel $x, $y", fog, image[x, y])
        }
    }
}
