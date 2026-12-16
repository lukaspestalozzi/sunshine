package sunshine.app.ui.chrome

import android.Manifest
import android.content.Context
import android.location.Location
import android.location.LocationManager
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assertTextEquals
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.junit4.v2.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.test.core.app.ApplicationProvider
import java.time.Duration
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.android.controller.ActivityController
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import sunshine.app.SunshineApplication
import sunshine.app.data.SettingsFormat
import sunshine.app.data.StoredSettings
import sunshine.app.platform.Ambient
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Platform
import sunshine.app.platform.RealPlatform
import sunshine.app.testhook.SunshineSemantics
import sunshine.app.testhook.SunshineValues
import sunshine.app.testhook.TestIds
import sunshine.app.ui.MainActivity
import sunshine.app.ui.WithoutNetwork
import sunshine.app.ui.look.Motion
import sunshine.core.Camera
import sunshine.core.LatLon

/**
 * The location button, its notices and the position's dot in the app's activity (POS-1 to POS-4):
 * the icon and its state, the waiting pulse, the dot's age and the notices' `Settings` action.
 */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(application = LocationApplication::class, qualifiers = "w400dp-h850dp-xhdpi")
class LocationButtonTest {
    @get:Rule
    val compose: ComposeTestRule = createEmptyComposeRule()

    private val app: LocationApplication = ApplicationProvider.getApplicationContext()
    private val manager = app.getSystemService(Context.LOCATION_SERVICE) as LocationManager
    private val interlaken = Camera(LatLon(46.6863, 7.8632), 12.0)

    private fun launch(): ActivityController<MainActivity> = Robolectric.buildActivity(MainActivity::class.java).also {
        val file = app.platform.storage.preferences(SettingsFormat.PREFERENCES)
        SettingsFormat.write(file.edit().clear(), SettingsFormat.toEntries(StoredSettings(lastView = interlaken, hintDismissed = true)))
            .commit()
        it.setup()
        compose.waitForIdle()
    }

    private fun pass(ms: Long) {
        shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(ms))
        compose.waitForIdle()
    }

    private fun node(tag: String): SemanticsNode = compose.onNodeWithTag(tag, useUnmergedTree = true).fetchSemanticsNode()

    private fun nodes(tag: String): List<SemanticsNode> =
        compose.onAllNodes(SemanticsMatcher.expectValue(SemanticsProperties.TestTag, tag), useUnmergedTree = true).fetchSemanticsNodes()

    private fun allowPrecise() {
        shadowOf(app).grantPermissions(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)
        shadowOf(manager).setProviderEnabled(LocationManager.FUSED_PROVIDER, true)
    }

    private fun give(lat: Double, lon: Double, accuracy: Float) {
        val fix = Location(LocationManager.FUSED_PROVIDER).apply {
            latitude = lat
            longitude = lon
            this.accuracy = accuracy
            time = System.currentTimeMillis()
            elapsedRealtimeNanos = SystemClock.elapsedRealtimeNanos()
        }
        shadowOf(manager).simulateLocation(LocationManager.FUSED_PROVIDER, fix)
        compose.waitForIdle()
    }

    private fun tapButton() {
        compose.onNodeWithTag(TestIds.LOCATION_BUTTON, useUnmergedTree = true).performClick()
        compose.waitForIdle()
    }

    @Test
    fun withoutAPositionTheButtonIsIdleAndNoDotIsShown() {
        launch()
        val button = node(TestIds.LOCATION_BUTTON)
        assertEquals(listOf("My location"), button.config.getOrNull(SemanticsProperties.ContentDescription))
        assertEquals(SunshineValues.LOCATION_SEARCHING, button.config.getOrNull(SunshineSemantics.Symbol))
        assertEquals(SunshineValues.MATERIAL_SYMBOLS_ROUNDED, button.config.getOrNull(SunshineSemantics.SymbolSet))
        assertEquals(SunshineValues.STEADY, button.config.getOrNull(SunshineSemantics.Icon))
        assertTrue(nodes(TestIds.POSITION_DOT).isEmpty())
        assertTrue(nodes(TestIds.LOCATION_NOTICE).isEmpty())
    }

    @Test
    fun aTapWithAccessPulsesUntilAPositionArrivesThenTheDotIsFreshAndTheButtonReady() {
        allowPrecise()
        launch()
        tapButton()
        assertEquals(SunshineValues.PULSING, node(TestIds.LOCATION_BUTTON).config.getOrNull(SunshineSemantics.Icon))
        pass(100)
        give(46.6863, 7.8632, 20f)
        val button = node(TestIds.LOCATION_BUTTON)
        assertEquals(SunshineValues.MY_LOCATION, button.config.getOrNull(SunshineSemantics.Symbol))
        assertEquals(SunshineValues.STEADY, button.config.getOrNull(SunshineSemantics.Icon))
        val dot = node(TestIds.POSITION_DOT)
        assertEquals(SunshineValues.FRESH, dot.config.getOrNull(SunshineSemantics.Age))
        assertEquals(1, nodes(TestIds.POSITION_ACCURACY).size)

        pass(30_000)
        assertEquals(SunshineValues.OLD, node(TestIds.POSITION_DOT).config.getOrNull(SunshineSemantics.Age))
        assertEquals(SunshineValues.LOCATION_SEARCHING, node(TestIds.LOCATION_BUTTON).config.getOrNull(SunshineSemantics.Symbol))
    }

    @Test
    fun theSwitchedOffNoticesActionOpensTheLocationSettings() {
        allowPrecise()
        shadowOf(manager).setLocationEnabled(false)
        launch()
        tapButton()
        assertEquals(1, nodes(TestIds.LOCATION_NOTICE).size)
        compose.onNodeWithText("Location is switched off.", useUnmergedTree = true).assertExists()
        compose.onNodeWithTag(TestIds.LOCATION_NOTICE_ACTION).assertTextEquals("Settings")
        compose.onNodeWithTag(TestIds.LOCATION_NOTICE_ACTION, useUnmergedTree = true).performClick()
        compose.waitForIdle()
        assertEquals(Settings.ACTION_LOCATION_SOURCE_SETTINGS, shadowOf(app).nextStartedActivity?.action)
        assertTrue(nodes(TestIds.LOCATION_NOTICE).isEmpty())
        assertEquals(SunshineValues.LOCATION_SEARCHING, node(TestIds.LOCATION_BUTTON).config.getOrNull(SunshineSemantics.Symbol))
    }

    @Test
    fun aNoticeGoesAfter8s() {
        shadowOf(app).grantPermissions(Manifest.permission.ACCESS_COARSE_LOCATION)
        launch()
        val shownAt = SystemClock.uptimeMillis()
        tapButton()
        assertEquals(1, nodes(TestIds.LOCATION_NOTICE).size)
        // Waiting for idle may move the device's clock on: the notice's time is counted from the tap.
        val left = shownAt + 7_900 - SystemClock.uptimeMillis()
        if (left > 0) {
            pass(left)
            assertEquals(1, nodes(TestIds.LOCATION_NOTICE).size)
        }
        pass(shownAt + 8_100 - SystemClock.uptimeMillis())
        assertNull(nodes(TestIds.LOCATION_NOTICE).firstOrNull())
    }

    @Test
    fun thePulseStartsAtFullAlphaAndRepeatsEachPeriod() {
        val period = Motion.PULSE_PERIOD_MS * 1_000_000L
        assertEquals(1f, pulseAlpha(0), 1e-6f)
        assertEquals(0.35f, pulseAlpha(period / 2), 1e-6f)
        assertEquals(1f, pulseAlpha(period), 1e-6f)
        assertEquals(pulseAlpha(period / 4), pulseAlpha(period + period / 4), 1e-6f)
        assertTrue(pulseAlpha(period / 4) in 0.35f..1f)
    }
}

/**
 * The map screen's application without a network ([WithoutNetwork], QA-6) and with an ambient
 * that delivers no frame: the waiting pulse asks for a frame at every frame, so the test's
 * waiting for idle would never end on the device's own ambient.
 */
class LocationApplication : SunshineApplication() {
    override fun createPlatform(): Platform = Held(WithoutNetwork(RealPlatform(this)))

    private class Held(real: Platform) : Platform by real {
        override val ambient: Ambient = object : Ambient {
            override fun frames(label: String, onFrame: (frameTimeNanos: Long) -> Unit): Cancellable = Cancellable {}
        }
    }
}
