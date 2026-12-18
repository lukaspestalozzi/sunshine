package sunshine.app.platform

import android.os.Handler
import android.os.Looper
import java.time.Duration
import java.time.ZoneId
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf

@RunWith(RobolectricTestRunner::class)
class RealClockTest {
    private val main = Handler(Looper.getMainLooper())

    private fun idleFor(ms: Long) = shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(ms))

    @Test
    fun theZoneIsKeptUntilItIsRefreshed() {
        var device = ZoneId.of("Europe/Zurich")
        val clock = RealClock(main, deviceZone = { device })
        assertEquals(ZoneId.of("Europe/Zurich"), clock.zone())
        device = ZoneId.of("Asia/Kolkata")
        assertEquals("a change of the device's zone waits for the return (CLOCK-1)", ZoneId.of("Europe/Zurich"), clock.zone())
        clock.refreshZone()
        assertEquals(ZoneId.of("Asia/Kolkata"), clock.zone())
    }

    @Test
    fun theTimeIsTheDevicesWallClock() {
        val clock = RealClock(main, wallClock = { 1_766_314_800_000 })
        assertEquals(1_766_314_800_000, clock.nowMs())
    }

    @Test
    fun aTimerFiresOnTheMainThreadAfterItsDelay() {
        val clock = RealClock(main)
        val fired = mutableListOf<String>()
        clock.schedule(100, "late") { fired.add("late") }
        clock.schedule(50, "early") { fired.add("early") }
        idleFor(49)
        assertEquals(emptyList<String>(), fired)
        idleFor(1)
        assertEquals(listOf("early"), fired)
        idleFor(50)
        assertEquals(listOf("early", "late"), fired)
    }

    @Test
    fun aTimerWithoutDelayNeverRunsInsideSchedule() {
        val clock = RealClock(main)
        var fired = false
        clock.schedule(-5, "now") { fired = true }
        assertEquals(false, fired)
        idleFor(0)
        assertTrue(fired)
    }

    @Test
    fun aCancelledTimerNeverFires() {
        val clock = RealClock(main)
        var fired = false
        val timer = clock.schedule(100, "cancelled") { fired = true }
        idleFor(50)
        timer.cancel()
        timer.cancel()
        idleFor(100)
        assertEquals(false, fired)
    }

    @Test
    fun theStopwatchRunsOnRealTime() {
        val watch = RealClock(main).stopwatch()
        Thread.sleep(20)
        assertTrue(watch.elapsedMs() >= 19.0)
        assertEquals(watch.elapsedNanos() / 1_000_000.0, watch.elapsedMs(), 5.0)
    }
}
