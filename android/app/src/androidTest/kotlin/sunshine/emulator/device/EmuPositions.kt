package sunshine.emulator.device

import sunshine.harness.device.Device
import sunshine.harness.device.NotYet
import sunshine.harness.geo.Position
import sunshine.harness.run.AccessWord
import sunshine.harness.run.AnswerWord

/**
 * Location on the emulator (design D5.2, D6.2, STEPS.md 4.4): the platform's test providers, the
 * location switch and the access by shell commands (`appops`, `pm grant`, `pm revoke`), the real
 * permission dialog by UI Automator. Package 32 writes it; until then the device is as STEPS.md 4.1
 * says (location switched on, access not decided, no position), which `emulator-run.mjs` and
 * `pm clear` restore before every scenario.
 */
class EmuPositions(private val device: EmuDevice) : Device.Positions {
    override fun switch(on: Boolean): Unit = throw NotYet("the location switch on the emulator", "32")

    override fun give(position: Position, accuracyM: Double?): Unit = throw NotYet("a position on the emulator", "32")

    override fun lastKnown(position: Position, ageMs: Long): Unit = throw NotYet("a last known position on the emulator", "32")

    override fun none(): Unit = throw NotYet("no position on the emulator", "32")

    override fun heading(degrees: Double): Unit = throw NotYet("a heading on the emulator", "32")

    override var access: AccessWord
        get() = throw NotYet("the location access on the emulator", "32")
        set(value) = throw NotYet("the location access ${value.words} on the emulator", "32")

    override val dialog: Device.PermissionDialog = Pending("the location permission dialog")

    /** The device this part belongs to. */
    val owner: EmuDevice get() = device

    /** A dialog of the platform whose definition package 32 writes. */
    class Pending(private val what: String) : Device.PermissionDialog {
        override fun shown(): Boolean = throw NotYet("$what on the emulator", "32")

        override fun text(): String? = throw NotYet("$what on the emulator", "32")

        override fun choose(answer: AnswerWord): Unit = throw NotYet("$what on the emulator", "32")

        override fun offersBothPrecisions(): Boolean = throw NotYet("$what on the emulator", "32")
    }
}
