package sunshine.jvm.device

import android.animation.ValueAnimator
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.res.Configuration
import android.os.Looper
import android.provider.Settings
import android.text.format.DateFormat
import android.view.View
import android.view.accessibility.AccessibilityManager
import androidx.activity.ComponentActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import java.time.ZoneId
import java.util.Locale
import java.util.TimeZone
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.android.controller.ActivityController
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import sunshine.harness.app.HarnessApplication
import sunshine.harness.device.Device
import sunshine.harness.run.DeviceSetting

/**
 * The window's model of package 08 (STEPS.md 4.8): the state of STEPS.md 4.1, the system bars'
 * insets as Robolectric dispatches them to a window, the configuration of each change, and the
 * settings as the platform reports them.
 */
@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "w400dp-h850dp-xhdpi", application = HarnessApplication::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class JvmWindowTest {
    private lateinit var device: JvmDevice
    private lateinit var window: JvmWindow
    private var zoneBefore: TimeZone? = null

    @Before
    fun setUp() {
        device = JvmDevice()
        window = device.window
        zoneBefore = TimeZone.getDefault()
    }

    @After
    fun tearDown() {
        window.finish()
        zoneBefore?.let { TimeZone.setDefault(it) }
    }

    private fun idle() = shadowOf(Looper.getMainLooper()).idle()

    /** An activity of a plain view, created as the platform would with the window's state. */
    private fun activity(): ActivityController<ComponentActivity> {
        val c = Robolectric.buildActivity(ComponentActivity::class.java).setup()
        c.get().setContentView(View(c.get()))
        idle()
        return c
    }

    private fun insets(c: ActivityController<ComponentActivity>): Device.InsetsPx {
        val decor = c.get().window.decorView
        val i = ViewCompat.getRootWindowInsets(decor)!!.getInsets(WindowInsetsCompat.Type.systemBars())
        return Device.InsetsPx(i.top, i.bottom, i.left, i.right)
    }

    private fun change(c: ActivityController<ComponentActivity>) {
        c.configurationChange()
        if (!c.get().window.decorView.isAttachedToWindow) c.visible()
        idle()
    }

    @Test
    fun startsAsStepsSaysWithTheProfilesBars() {
        window.prepare()
        assertEquals("en-rUS-w400dp-h850dp-port-notnight-320dpi", window.qualifiers())
        val c = activity()
        val config = c.get().resources.configuration
        assertEquals(400, config.screenWidthDp)
        assertEquals(850, config.screenHeightDp)
        assertEquals(320, config.densityDpi)
        assertEquals(Configuration.ORIENTATION_PORTRAIT, config.orientation)
        assertEquals(1f, config.fontScale)
        assertEquals(Locale.US, config.locales[0])
        // Status bar 24 dp, gesture navigation's bar 24 dp, at 2 px a dp (as the emulator shows them).
        assertEquals(Device.InsetsPx(top = 48, bottom = 48, left = 0, right = 0), window.insetsPx())
        assertEquals(window.insetsPx(), insets(c))
        assertEquals(800, c.get().window.decorView.width)
        assertEquals(1700, c.get().window.decorView.height)
        assertTrue(DateFormat.is24HourFormat(c.get()))
    }

    @Test
    fun aRotationSwapsTheSidesAndKeepsTheGestureBarAtTheBottom() {
        window.prepare()
        val c = activity()
        window.rotate(landscape = true)
        change(c)
        val config = c.get().resources.configuration
        assertEquals(850, config.screenWidthDp)
        assertEquals(400, config.screenHeightDp)
        assertEquals(Configuration.ORIENTATION_LANDSCAPE, config.orientation)
        assertEquals(JvmWindow.Side.BOTTOM, window.navigationSide())
        assertEquals(Device.InsetsPx(top = 48, bottom = 48, left = 0, right = 0), insets(c))
        assertEquals(1700, c.get().window.decorView.width)
        assertEquals(800, c.get().window.decorView.height)
        window.rotate(landscape = false)
        change(c)
        assertEquals(Device.InsetsPx(top = 48, bottom = 48, left = 0, right = 0), insets(c))
        // A second rotation to the same orientation changes nothing.
        window.rotate(landscape = false)
        assertEquals(400, window.widthDp)
    }

    @Test
    fun aLargeScreenShowsTheStashedTaskbarAtTheBottom() {
        window.size(1280, 800)
        assertEquals(JvmWindow.Side.BOTTOM, window.navigationSide())
        val c = activity()
        assertEquals(Device.InsetsPx(top = 48, bottom = 64, left = 0, right = 0), insets(c))
        assertEquals(2560, c.get().window.decorView.width)
        window.size(700, 500)
        change(c)
        assertEquals(JvmWindow.Side.BOTTOM, window.navigationSide())
        assertEquals(Device.InsetsPx(top = 48, bottom = 48, left = 0, right = 0), insets(c))
    }

    @Test
    fun theDensityScalesTheBarsAndKeepsTheSizeInDp() {
        window.density(420)
        val c = activity()
        val config = c.get().resources.configuration
        assertEquals(420, config.densityDpi)
        assertEquals(400, config.screenWidthDp)
        assertEquals(Device.InsetsPx(top = 63, bottom = 63, left = 0, right = 0), insets(c))
        assertEquals(1050, c.get().window.decorView.width)
    }

    @Test
    fun theTextSizeIsTheFontScale() {
        window.textScale(200.0)
        val c = activity()
        assertEquals(2f, c.get().resources.configuration.fontScale)
        window.textScale(85.0)
        change(c)
        assertEquals(0.85f, c.get().resources.configuration.fontScale)
    }

    @Test
    fun theLanguageIsTheLocaleWithItsRegion() {
        window.language("de-CH")
        val c = activity()
        assertEquals(Locale.forLanguageTag("de-CH"), c.get().resources.configuration.locales[0])
        assertEquals(Locale.forLanguageTag("de-CH"), Locale.getDefault())
        assertEquals("b+sr+Latn+RS", JvmWindow.localeQualifier(Locale.forLanguageTag("sr-Latn-RS")))
        assertEquals("fr-rFR", JvmWindow.localeQualifier(Locale.FRANCE))
    }

    @Test
    fun darkModeIsTheNightQualifier() {
        window.setting(DeviceSetting.DARK_MODE, true)
        val c = activity()
        val night = c.get().resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
        assertEquals(Configuration.UI_MODE_NIGHT_YES, night)
    }

    @Test
    fun theSettingsAreThePlatformsAndGoBackAtTheEnd() {
        val context: Context = RuntimeEnvironment.getApplication()
        val resolver = context.contentResolver
        val scaleBefore = ValueAnimator.getDurationScale()
        window.setting(DeviceSetting.REDUCE_MOTION, true)
        assertEquals(0f, Settings.Global.getFloat(resolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f))
        assertEquals(0f, ValueAnimator.getDurationScale())
        window.setting(DeviceSetting.SCREEN_READER, true)
        val manager = context.getSystemService(AccessibilityManager::class.java)
        assertTrue(manager.isEnabled && manager.isTouchExplorationEnabled)
        window.setting(DeviceSetting.TWELVE_HOUR, true)
        assertFalse(DateFormat.is24HourFormat(context))
        window.setting(DeviceSetting.SCREEN_READER, false)
        assertFalse(manager.isTouchExplorationEnabled)
        window.setting(DeviceSetting.REDUCE_MOTION, false)
        assertEquals(1f, Settings.Global.getFloat(resolver, Settings.Global.ANIMATOR_DURATION_SCALE, 0f))
        assertEquals(1f, ValueAnimator.getDurationScale())
        window.setting(DeviceSetting.REDUCE_MOTION, true)
        window.finish()
        assertEquals(scaleBefore, ValueAnimator.getDurationScale())
    }

    @Test
    fun theZoneIsTheDefaultAndIsBroadcastOnlyWhileTheAppRuns() {
        val context: Context = RuntimeEnvironment.getApplication()
        val received = ArrayList<String?>()
        context.registerReceiver(
            object : BroadcastReceiver() {
                override fun onReceive(c: Context, intent: Intent) {
                    received.add(intent.getStringExtra("time-zone"))
                }
            },
            IntentFilter(Intent.ACTION_TIMEZONE_CHANGED),
            Context.RECEIVER_NOT_EXPORTED
        )
        window.zone(ZoneId.of("Asia/Tokyo"))
        idle()
        assertEquals("Asia/Tokyo", TimeZone.getDefault().id)
        assertEquals(emptyList<String?>(), received)
    }

    @Test
    fun theEndRemovesTheBars() {
        window.prepare()
        window.finish()
        val c = activity()
        assertEquals(Device.InsetsPx(0, 0, 0, 0), insets(c))
    }
}
