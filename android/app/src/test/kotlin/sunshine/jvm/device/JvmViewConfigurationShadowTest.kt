package sunshine.jvm.device

import android.view.ViewConfiguration
import androidx.activity.ComponentActivity
import androidx.compose.ui.platform.AndroidViewConfiguration
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import sunshine.harness.app.HarnessApplication

/** The touch slop of the JVM's model (STEPS.md 4.8): Android's 8 dp, at the display's density. */
@RunWith(RobolectricTestRunner::class)
@Config(qualifiers = "w400dp-h850dp-xhdpi", application = HarnessApplication::class)
class JvmViewConfigurationShadowTest {
    @Test
    fun theTouchSlopIsAndroids8Dp() {
        val context = RuntimeEnvironment.getApplication()
        assertEquals(2f, context.resources.displayMetrics.density)
        assertEquals(16, ViewConfiguration.get(context).scaledTouchSlop)
    }

    @Test
    fun composeGesturesUseTheSameSlop() {
        val activity = Robolectric.buildActivity(ComponentActivity::class.java).setup().get()
        assertEquals(16f, AndroidViewConfiguration(ViewConfiguration.get(activity)).touchSlop)
    }

    @Test
    fun theSlopIsRoundedAsAndroidRoundsIt() {
        assertEquals(8, JvmViewConfigurationShadow.scaledTouchSlop(1f))
        assertEquals(21, JvmViewConfigurationShadow.scaledTouchSlop(2.625f))
        assertEquals(24, JvmViewConfigurationShadow.scaledTouchSlop(3f))
    }
}
