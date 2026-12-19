package sunshine.harness.side.local

import androidx.compose.runtime.snapshots.Snapshot
import androidx.compose.ui.test.junit4.ComposeTestRule
import sunshine.app.platform.Busy
import sunshine.harness.run.Advance
import sunshine.harness.side.AppReading
import sunshine.harness.side.AppTime

/**
 * The [AppTime] in the app's own process: Compose's test clock, the device's main thread and the
 * app's [busy] count, as `ScenarioRun` and `Idle` used them (S2-D6).
 */
class LocalAppTime(
    private val device: LocalDevice,
    private val compose: ComposeTestRule,
    private val busy: Busy,
    /** The generations of the nodes read; each advance, frame and event of S ends one (S2-D2). */
    private val generations: Generations
) : AppTime {
    override fun passT(ms: Long) {
        if (ms <= 0) return
        try {
            compose.mainClock.advanceTimeBy(ms, ignoreFrameDuration = true)
            device.main.pass(ms)
        } finally {
            generations.end()
        }
    }

    override fun frame() {
        try {
            compose.mainClock.advanceTimeByFrame()
            device.main.pass(Advance.FRAME_MS)
        } finally {
            generations.end()
        }
    }

    override fun settle(): Boolean {
        device.main.drain()
        if (!composeBusy()) return false
        frame()
        return true
    }

    override fun composeBusy(): Boolean {
        Snapshot.sendApplyNotifications()
        return compose.hasPendingWork()
    }

    override fun read(): AppReading {
        val snapshot = busy.snapshot()
        return AppReading(
            busy = snapshot.count,
            labels = snapshot.labels,
            waiting = snapshot.waiting,
            changes = snapshot.changes,
            compose = composeBusy(),
            looperIdle = device.main.idle(),
            platform = device.platformMotion()
        )
    }

    override fun awaitChange(changes: Long, ms: Long) {
        busy.awaitChange(changes, ms)
    }

    override fun <T> firingS(block: () -> T): T = try {
        device.main.run(block)
    } finally {
        generations.end()
    }
}
