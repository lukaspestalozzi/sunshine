package sunshine.jvm.device

import sunshine.harness.device.Device
import sunshine.harness.device.NotYet
import sunshine.harness.geo.Position
import sunshine.harness.run.AccessWord
import sunshine.harness.run.AnswerWord

/**
 * Location on the JVM (design D5.2, STEPS.md 4.4 and 4.8): Robolectric's `LocationManager`, its
 * providers and the model of the permission dialog. Package 07 writes it; until then the device
 * is as STEPS.md 4.1 says: location switched on, access not decided, no position.
 */
class JvmPositions(private val device: JvmDevice) : Device.Positions {
    override fun switch(on: Boolean): Unit = throw NotYet("the location switch", "07")

    override fun give(position: Position, accuracyM: Double?): Unit = throw NotYet("a position", "07")

    override fun lastKnown(position: Position, ageMs: Long): Unit = throw NotYet("a last known position", "07")

    override fun none(): Unit = throw NotYet("no position", "07")

    override fun heading(degrees: Double): Unit = throw NotYet("a heading", "07")

    override var access: AccessWord
        get() = throw NotYet("the location access", "07")
        set(value) = throw NotYet("the location access ${value.words}", "07")

    override val dialog: Device.PermissionDialog =
        object : Device.PermissionDialog {
            override fun shown(): Boolean = throw NotYet("the location permission dialog", "07")

            override fun text(): String? = throw NotYet("the location permission dialog", "07")

            override fun choose(answer: AnswerWord): Unit = throw NotYet("the location permission dialog", "07")

            override fun offersBothPrecisions(): Boolean = throw NotYet("the location permission dialog", "07")
        }

    /** The device this part belongs to. */
    val owner: JvmDevice get() = device
}
