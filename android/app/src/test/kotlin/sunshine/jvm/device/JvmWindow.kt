package sunshine.jvm.device

import java.time.ZoneId
import sunshine.harness.device.Device
import sunshine.harness.device.EmulatorOnly
import sunshine.harness.device.NotYet
import sunshine.harness.run.DeviceSetting

/**
 * The window and the display settings on the JVM (design D5.2): Robolectric's qualifiers and
 * settings, and dispatched insets. Package 08 writes it; until then the window is the default of
 * STEPS.md 4.1 (400 × 850 dp, portrait, `@Config(qualifiers = "w400dp-h850dp-xhdpi")`).
 */
class JvmWindow(private val device: JvmDevice) : Device.Window {
    override fun size(widthPt: Int, heightPt: Int): Unit = throw NotYet("a window of $widthPt × $heightPt pt", "08")

    override fun rotate(landscape: Boolean): Unit = throw NotYet("a rotation", "08")

    override fun split(share: Double): Unit = throw EmulatorOnly("split screen")

    override fun free(widthPt: Int, heightPt: Int): Unit = throw EmulatorOnly("a free window")

    override fun textScale(percent: Double): Unit = throw NotYet("the text size", "08")

    override fun dark(on: Boolean): Unit = throw NotYet("dark mode", "08")

    override fun language(tag: String): Unit = throw NotYet("the language $tag", "08")

    override fun setting(setting: DeviceSetting, on: Boolean): Unit = throw NotYet("the setting ${setting.words}", "08")

    override fun zone(zone: ZoneId): Unit = throw NotYet("the device's time zone $zone", "08")

    /** The device this part belongs to. */
    val owner: JvmDevice get() = device
}
