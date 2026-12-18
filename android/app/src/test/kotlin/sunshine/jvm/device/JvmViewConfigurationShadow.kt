package sunshine.jvm.device

import android.content.Context
import android.view.ViewConfiguration
import org.robolectric.annotation.Implementation
import org.robolectric.annotation.Implements
import org.robolectric.shadows.ShadowViewConfiguration

/**
 * The touch slop as Android gives it (design D5.2, STEPS.md 4.8: a model follows the platform's
 * documented behaviour): the distance a finger moves before the platform's views and Compose's
 * gestures take the touch for a drag, scroll or pan. Android's own resource
 * `config_viewConfigurationTouchSlop` is 8 dp, which `ViewConfiguration.getScaledTouchSlop`
 * returns in px at the display's density, rounded half up; the emulator's images keep it.
 * Robolectric's own shadow gives 16 dp, so on the JVM a first move of 10 pt (steps 70 and 76)
 * did not yet move the map or the tape, where on a device it does.
 *
 * Registered in `app/src/test/resources/robolectric.properties`; every other value is
 * Robolectric's.
 */
@Implements(ViewConfiguration::class)
class JvmViewConfigurationShadow : ShadowViewConfiguration() {
    private var touchSlopPx = 0

    @Implementation
    override fun __constructor__(context: Context) {
        super.__constructor__(context)
        touchSlopPx = scaledTouchSlop(context.resources.displayMetrics.density)
    }

    @Implementation
    override fun getScaledTouchSlop(): Int = touchSlopPx

    companion object {
        /** Android's `config_viewConfigurationTouchSlop`, in dp. */
        const val TOUCH_SLOP_DP = 8f

        /** The touch slop in px at [density] px a dp, as `ViewConfiguration` rounds it. */
        fun scaledTouchSlop(density: Float): Int = (density * TOUCH_SLOP_DP + 0.5f).toInt()
    }
}
