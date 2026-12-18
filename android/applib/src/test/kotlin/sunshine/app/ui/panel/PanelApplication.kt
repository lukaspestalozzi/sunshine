package sunshine.app.ui.panel

import java.time.LocalDateTime
import java.time.ZoneId
import sunshine.app.SunshineApplication
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Clock
import sunshine.app.platform.Platform
import sunshine.app.platform.RealPlatform
import sunshine.app.platform.Stopwatch
import sunshine.app.ui.WithoutNetwork

/**
 * The app with the device's own platform but no network (QA-6) and a clock that the panel's tests
 * set: the current time [nowMs] and the device's zone [deviceZone], which the app takes at its
 * start and when it returns to the front (CLOCK-1). Timers run on the device's main looper.
 */
class PanelApplication : SunshineApplication() {
    var nowMs: Long = LocalDateTime.parse("2025-12-21T12:00").atZone(ZoneId.of("Europe/Zurich")).toInstant().toEpochMilli()
    var deviceZone: ZoneId = ZoneId.of("Europe/Zurich")

    /** Ends the process: the graph is dropped, as the platform's end of the process drops the app's memory. */
    fun endProcess() = dropGraph()

    override fun createPlatform(): Platform {
        val real = WithoutNetwork(RealPlatform(this))
        val app = this
        return object : Platform by real {
            override val clock: Clock = object : Clock {
                private var taken = app.deviceZone

                override fun nowMs(): Long = app.nowMs

                override fun zone(): ZoneId = taken

                override fun refreshZone() {
                    taken = app.deviceZone
                }

                override fun schedule(delayMs: Long, label: String, action: () -> Unit): Cancellable =
                    real.clock.schedule(delayMs, label, action)

                override fun stopwatch(): Stopwatch = real.clock.stopwatch()
            }
        }
    }
}
