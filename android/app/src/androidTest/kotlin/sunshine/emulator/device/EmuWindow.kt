package sunshine.emulator.device

import java.time.ZoneId
import sunshine.harness.device.Device
import sunshine.harness.device.NotYet
import sunshine.harness.run.DeviceSetting

/**
 * The window and the display settings on the emulator (design D5.2, D6.2): `wm size`, `wm density`,
 * the rotation, `settings put`, `cmd uimode`, the locale, the split screen and free windows, the
 * time zone. Package 32 writes it; until then the window is the profile's default (STEPS.md 4.1),
 * which `emulator-run.mjs` restores before every scenario, and a `@window-…` scenario's size is set
 * by `emulator-run.mjs` from its tag before the launch (D9 gap 9).
 */
class EmuWindow(private val device: EmuDevice) : Device.Window {
    override fun size(widthPt: Int, heightPt: Int): Unit = throw NotYet("a window of $widthPt × $heightPt pt on the emulator", "32")

    override fun rotate(landscape: Boolean): Unit = throw NotYet("a rotation on the emulator", "32")

    override fun split(share: Double): Unit = throw NotYet("split screen", "32")

    override fun free(widthPt: Int, heightPt: Int): Unit = throw NotYet("a free window", "32")

    override fun textScale(percent: Double): Unit = throw NotYet("the text size on the emulator", "32")

    override fun dark(on: Boolean): Unit = throw NotYet("dark mode on the emulator", "32")

    override fun language(tag: String): Unit = throw NotYet("the language $tag on the emulator", "32")

    override fun setting(setting: DeviceSetting, on: Boolean): Unit = throw NotYet("the setting ${setting.words} on the emulator", "32")

    override fun zone(zone: ZoneId): Unit = throw NotYet("the device's time zone $zone on the emulator", "32")

    /** The device this part belongs to. */
    val owner: EmuDevice get() = device
}
