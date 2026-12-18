package sunshine.jvm.device

import android.accessibilityservice.AccessibilityServiceInfo
import android.animation.ValueAnimator
import android.content.Context
import android.content.Intent
import android.os.LocaleList
import android.provider.Settings
import android.view.Surface
import android.view.accessibility.AccessibilityManager
import java.lang.reflect.InvocationHandler
import java.lang.reflect.Proxy
import java.time.ZoneId
import java.util.Locale
import java.util.TimeZone
import kotlin.math.roundToInt
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.shadows.ShadowDisplay
import sunshine.harness.device.Device
import sunshine.harness.device.EmulatorOnly
import sunshine.harness.run.DeviceSetting
import sunshine.harness.steps.DisplayDensity

/**
 * The window and the display settings on the JVM (design D5.2, STEPS.md 4.8): Robolectric's
 * qualifiers, font scale and settings, and a model of the system bars whose insets Robolectric
 * dispatches to the app's window.
 *
 * **The state** starts as STEPS.md 4.1 says: a window of 400 × 850 dp in portrait at 320 dpi (the
 * emulator's default profile, 2 px a pt), text at 100 %, dark mode, reduce motion and the screen
 * reader off, `English (United States)` with the 24-hour clock. It is applied to Robolectric when
 * the app is first created ([prepare], from `JvmLifecycle`) or when a step first changes it, and
 * undone at the scenario's end ([finish]): Robolectric keeps its system bars in a static, which
 * no test resets.
 *
 * **The model of the system bars** (STEPS.md 4.8: steps 44 and 45), as the emulator's default
 * profile shows them: gesture navigation, the platform's default (round 4 of the emulator's
 * self-test measured it, `docs/generation/android-emulator-rounds.md`, group E; the platform
 * decides, risk R3):
 * - the status bar at the top, [STATUS_BAR_DP] high, in portrait and in landscape;
 * - the navigation bar at the bottom in portrait and in landscape: the gesture handle's bar,
 *   [GESTURE_BAR_DP] high, on a phone; on a large screen (smallest width 600 dp or more) the
 *   stashed taskbar, [TASKBAR_DP] high;
 * - The bars' sizes are rounded to whole px at the display's density.
 * Robolectric's own navigation bar differs (56 dp on a large display, on the left at a rotation
 * of 90°), so this model replaces both behaviours of its `SystemUi`.
 *
 * **A change of the window or of a setting** (VIEW-4) is a configuration change: while the
 * activity is in front it gets it at once (`ActivityController.configurationChange`, which
 * relaunches an activity that does not handle the change, as the platform does); while it is in
 * the background it gets it when it returns (`JvmLifecycle`); a launch reads the current one.
 * A rotation turns the display (`ShadowDisplay.setRotation`) and swaps width and height; the
 * insets turn with it. A size of step 44 is the display's size at a rotation of 0°, as `wm size`
 * gives it on the emulator.
 *
 * **The settings**: the text size is the font scale; dark mode is the `night` qualifier; reduce
 * motion is the platform's "remove animations" (the three animation scales of `Settings.Global`
 * at 0, and `ValueAnimator`'s duration scale); the screen reader is TalkBack as the
 * accessibility manager reports it (enabled, touch exploration on, and `Settings.Secure`); the
 * 12-hour clock is `Settings.System.TIME_12_24` with the platform's `ACTION_TIME_CHANGED`; the
 * language is the locale qualifier and the default locale; the time zone is the JVM's default
 * zone and, while the app runs, the platform's `ACTION_TIMEZONE_CHANGED`.
 */
class JvmWindow(private val device: JvmDevice) :
    Device.Window,
    DisplayDensity {
    /** The window's width in dp. */
    var widthDp = DEFAULT_WIDTH_DP
        private set

    /** The window's height in dp. */
    var heightDp = DEFAULT_HEIGHT_DP
        private set

    /** The display's density in dpi. */
    var dpi = DEFAULT_DPI
        private set

    /** The display's rotation (`Surface.ROTATION_…`). */
    var rotation = Surface.ROTATION_0
        private set

    /** The font scale (1 is 100 %). */
    var fontScale = 1f
        private set

    /** Dark mode. */
    var night = false
        private set

    /** The device's language and formats. */
    var locale: Locale = Locale.US
        private set

    private var prepared = false
    private var localeBefore: Locale? = null
    private var localeListBefore: LocaleList? = null
    private var durationScaleBefore: Float? = null

    private val app: Context get() = RuntimeEnvironment.getApplication()

    /** The display's px per dp. */
    val density: Float get() = dpi / BASE_DPI

    /** Whether the window is wider than high. */
    val landscape: Boolean get() = widthDp > heightDp

    /** The smallest width of the window in dp. */
    val smallestWidthDp: Int get() = minOf(widthDp, heightDp)

    override fun size(widthPt: Int, heightPt: Int) {
        require(widthPt > 0 && heightPt > 0) { "a window of $widthPt × $heightPt pt has no area" }
        widthDp = widthPt
        heightDp = heightPt
        rotation = Surface.ROTATION_0
        changed()
    }

    override fun rotate(landscape: Boolean) {
        if (landscape == this.landscape) return
        val w = widthDp
        widthDp = heightDp
        heightDp = w
        rotation = if (rotation == Surface.ROTATION_0) Surface.ROTATION_90 else Surface.ROTATION_0
        changed()
    }

    override fun split(share: Double): Unit = throw EmulatorOnly("split screen")

    override fun free(widthPt: Int, heightPt: Int): Unit = throw EmulatorOnly("a free window")

    override fun textScale(percent: Double) {
        require(percent > 0) { "a text size of $percent %" }
        fontScale = (percent / 100.0).toFloat()
        changed()
    }

    override fun dark(on: Boolean) {
        night = on
        changed()
    }

    override fun language(tag: String) {
        val l = Locale.forLanguageTag(tag)
        require(l.language.isNotEmpty()) { "no language $tag" }
        locale = l
        changed()
    }

    override fun setting(setting: DeviceSetting, on: Boolean) {
        prepare()
        when (setting) {
            DeviceSetting.DARK_MODE -> dark(on)
            DeviceSetting.REDUCE_MOTION -> reduceMotion(on)
            DeviceSetting.SCREEN_READER -> screenReader(on)
            DeviceSetting.TWELVE_HOUR -> twelveHour(on)
        }
    }

    override fun zone(zone: ZoneId) {
        TimeZone.setDefault(TimeZone.getTimeZone(zone))
        if (device.process.running) {
            app.sendBroadcast(Intent(Intent.ACTION_TIMEZONE_CHANGED).putExtra(EXTRA_TIME_ZONE, zone.id))
        }
    }

    /** Step 210: the display's density, before the launch; the size in dp stays (SPEC 0.2). */
    override fun density(dpi: Int) {
        require(dpi > 0) { "a density of $dpi dpi" }
        this.dpi = dpi
        changed()
    }

    /** The system bars' insets of the model, in px, as they are dispatched to the app's window. */
    fun insetsPx(): Device.InsetsPx {
        val status = px(STATUS_BAR_DP)
        val bar = px(navigationBarDp())
        return when (navigationSide()) {
            Side.RIGHT -> Device.InsetsPx(top = status, bottom = 0, left = 0, right = bar)
            Side.LEFT -> Device.InsetsPx(top = status, bottom = 0, left = bar, right = 0)
            else -> Device.InsetsPx(top = status, bottom = bar, left = 0, right = 0)
        }
    }

    /** The Robolectric qualifiers of the state. */
    fun qualifiers(): String = listOf(
        localeQualifier(locale),
        "w${widthDp}dp",
        "h${heightDp}dp",
        if (landscape) "land" else "port",
        if (night) "night" else "notnight",
        "${dpi}dpi"
    ).joinToString("-")

    /**
     * Applies the state to Robolectric before the app first uses it (the first launch or the first
     * change): STEPS.md 4.1's defaults, among them the 24-hour clock, and the system bars.
     */
    fun prepare() {
        if (prepared) return
        prepared = true
        localeBefore = Locale.getDefault()
        localeListBefore = LocaleList.getDefault()
        durationScaleBefore = ValueAnimator.getDurationScale()
        Settings.System.putString(app.contentResolver, Settings.System.TIME_12_24, "24")
        apply()
        Bars.install(this)
    }

    /** The scenario has ended: Robolectric's static state that this part changed is undone. */
    fun finish() {
        if (!prepared) return
        prepared = false
        Bars.remove()
        durationScaleBefore?.let { setDurationScale(it) }
        durationScaleBefore = null
        localeBefore?.let { Locale.setDefault(it) }
        localeListBefore?.let { LocaleList.setDefault(it) }
    }

    /** The navigation bar's side in the model: with gesture navigation always the bottom. */
    fun navigationSide(): Side = Side.BOTTOM

    /** The navigation bar's height in dp: the gesture handle's bar, or the stashed taskbar of a large screen. */
    fun navigationBarDp(): Int = if (smallestWidthDp >= LARGE_SCREEN_DP) TASKBAR_DP else GESTURE_BAR_DP

    /** The sides of the system bars (Robolectric's `SystemUi.SystemBar.Side`). */
    enum class Side { LEFT, TOP, RIGHT, BOTTOM }

    private fun px(dp: Int): Int = (dp * density).roundToInt()

    private fun changed() {
        prepare()
        apply()
        device.process.lifecycle.configurationChanged()
    }

    private fun apply() {
        RuntimeEnvironment.setQualifiers(qualifiers())
        RuntimeEnvironment.setFontScale(fontScale)
        Locale.setDefault(locale)
        LocaleList.setDefault(LocaleList(locale))
        shadowOf(ShadowDisplay.getDefaultDisplay()).setRotation(rotation)
    }

    private fun reduceMotion(on: Boolean) {
        val scale = if (on) 0f else 1f
        val resolver = app.contentResolver
        for (name in ANIMATION_SCALES) {
            Settings.Global.putFloat(resolver, name, scale)
            resolver.notifyChange(Settings.Global.getUriFor(name), null)
        }
        setDurationScale(scale)
    }

    private fun screenReader(on: Boolean) {
        val manager = app.getSystemService(AccessibilityManager::class.java)
        val shadow = shadowOf(manager)
        shadow.setEnabled(on)
        shadow.setTouchExplorationEnabled(on)
        shadow.setEnabledAccessibilityServiceList(
            if (on) listOf(AccessibilityServiceInfo().apply { feedbackType = AccessibilityServiceInfo.FEEDBACK_SPOKEN }) else emptyList()
        )
        val resolver = app.contentResolver
        Settings.Secure.putInt(resolver, Settings.Secure.ACCESSIBILITY_ENABLED, if (on) 1 else 0)
        Settings.Secure.putInt(resolver, Settings.Secure.TOUCH_EXPLORATION_ENABLED, if (on) 1 else 0)
        Settings.Secure.putString(resolver, Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES, if (on) TALKBACK else "")
        for (name in listOf(Settings.Secure.ACCESSIBILITY_ENABLED, Settings.Secure.TOUCH_EXPLORATION_ENABLED)) {
            resolver.notifyChange(Settings.Secure.getUriFor(name), null)
        }
    }

    private fun twelveHour(on: Boolean) {
        val resolver = app.contentResolver
        Settings.System.putString(resolver, Settings.System.TIME_12_24, if (on) "12" else "24")
        resolver.notifyChange(Settings.System.getUriFor(Settings.System.TIME_12_24), null)
        if (device.process.running) app.sendBroadcast(Intent(Intent.ACTION_TIME_CHANGED))
    }

    /** The robolectric `SystemUi` of the default display, with this model's behaviours. */
    private object Bars {
        private const val SYSTEM_UI = "org.robolectric.shadows.SystemUi"

        fun install(window: JvmWindow) {
            val type = Class.forName(SYSTEM_UI)
            val status = behaviour(type, "StatusBarBehavior") { method ->
                if (method == "calculateSide") side(type, Side.TOP) else window.px(STATUS_BAR_DP)
            }
            val navigation = behaviour(type, "NavigationBarBehavior") { method ->
                if (method == "calculateSide") side(type, window.navigationSide()) else window.px(window.navigationBarDp())
            }
            setBehavior(type, status, navigation)
        }

        /** Robolectric's default again: no bars. */
        fun remove() {
            val type = Class.forName(SYSTEM_UI)
            setBehavior(type, field(type, "NO_STATUS_BAR"), field(type, "NO_NAVIGATION_BAR"))
        }

        private fun setBehavior(type: Class<*>, status: Any, navigation: Any) {
            val ui = type.getMethod("systemUiForDefaultDisplay").also { it.isAccessible = true }.invoke(null)
            type.declaredMethods.first { it.name == "setBehavior" }.also { it.isAccessible = true }.invoke(ui, status, navigation)
        }

        private fun field(type: Class<*>, name: String): Any = type.getDeclaredField(name).also { it.isAccessible = true }.get(null)

        private fun side(type: Class<*>, side: Side): Any {
            val sides = Class.forName("$SYSTEM_UI\$SystemBar\$Side")
            return sides.enumConstants.first { (it as Enum<*>).name == side.name }
        }

        private fun behaviour(type: Class<*>, name: String, answer: (String) -> Any): Any {
            val face = Class.forName("$SYSTEM_UI\$$name", true, type.classLoader)
            val handler = InvocationHandler { proxy, method, args ->
                when (method.name) {
                    "calculateSide", "calculateSize" -> answer(method.name)
                    "toString" -> "the model of JvmWindow: $name"
                    "hashCode" -> System.identityHashCode(proxy)
                    "equals" -> proxy === args?.firstOrNull()
                    else -> throw UnsupportedOperationException("${method.name} of $name")
                }
            }
            return Proxy.newProxyInstance(type.classLoader, arrayOf(face), handler)
        }
    }

    companion object {
        /** STEPS.md 4.1: the window of the emulator's default profile, 800 × 1700 px at 320 dpi. */
        const val DEFAULT_WIDTH_DP = 400
        const val DEFAULT_HEIGHT_DP = 850
        const val DEFAULT_DPI = 320

        /** The model's status bar: the platform's `status_bar_height` on API 37. */
        const val STATUS_BAR_DP = 24

        /** The gesture handle's navigation bar of a phone, as the emulator shows it (48 px at 320 dpi). */
        const val GESTURE_BAR_DP = 24

        /** The stashed taskbar of a large screen with gesture navigation, as the emulator shows it (64 px at 320 dpi). */
        const val TASKBAR_DP = 32

        /** From this smallest width on, the platform shows the taskbar (its large screens). */
        const val LARGE_SCREEN_DP = 600

        private const val BASE_DPI = 160f
        private const val EXTRA_TIME_ZONE = "time-zone"
        private const val TALKBACK = "com.google.android.marvin.talkback/com.google.android.marvin.talkback.TalkBackService"
        private val ANIMATION_SCALES = listOf(
            Settings.Global.ANIMATOR_DURATION_SCALE,
            Settings.Global.TRANSITION_ANIMATION_SCALE,
            Settings.Global.WINDOW_ANIMATION_SCALE
        )

        /** The Robolectric qualifier of [locale]: `de-rCH`, or `b+sr+Latn+RS` where a script is part of it. */
        fun localeQualifier(locale: Locale): String = when {
            locale.script.isNotEmpty() || locale.variant.isNotEmpty() ->
                "b+" + locale.toLanguageTag().replace('-', '+')

            locale.country.isNotEmpty() -> "${locale.language}-r${locale.country}"

            else -> locale.language
        }

        /** `ValueAnimator`'s duration scale, which the platform sets from the animator scale (hidden API). */
        private fun setDurationScale(scale: Float) {
            ValueAnimator::class.java.getMethod("setDurationScale", Float::class.javaPrimitiveType).invoke(null, scale)
        }
    }
}
