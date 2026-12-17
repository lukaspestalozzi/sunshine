package sunshine.jvm

import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.toPixelMap
import androidx.compose.ui.test.captureToImage
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onRoot
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.ExternalResource
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import sunshine.app.SunshineApplication
import sunshine.app.platform.RealClock
import sunshine.app.platform.RealPlatform
import sunshine.app.platform.RealTasks
import sunshine.app.ui.MainActivity
import sunshine.jvm.device.JvmConnectivityShadow

/**
 * The delivered app as its manifest declares it (a unit test of :app, not a suite): the app's own
 * application with the real platform, and its activity drawing Fog from edge to edge where no
 * element of the map screen covers the map.
 *
 * The device has no network (QA-6): the real platform's engine would ask the real servers, so the
 * app starts offline and sends nothing; the network guard of the test JVM (android/testguard)
 * would refuse a request, and none may be refused.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(qualifiers = "w400dp-h850dp-xhdpi")
class AppStartTest {
    /** The guard's refusals before this test (another test of this JVM may have caused some). */
    private val refusedBefore = refused()

    @get:Rule(order = 0)
    val offline =
        object : ExternalResource() {
            override fun before() {
                JvmConnectivityShadow.disconnect()
            }
        }

    @get:Rule(order = 1)
    val compose = createAndroidComposeRule<MainActivity>()

    @After
    fun noRequestWasTried() {
        compose.waitForIdle()
        assertEquals("requests that the network guard refused", "", refused().removePrefix(refusedBefore))
        assertFalse("the app is offline", (compose.activity.application as SunshineApplication).graph.connectivity.online.value)
    }

    private fun refused(): String = System.getProperty("sunshine.testguard.refused", "")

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
