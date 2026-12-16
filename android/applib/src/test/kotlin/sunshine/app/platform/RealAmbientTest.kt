package sunshine.app.platform

import android.os.Looper
import java.time.Duration
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.shadows.ShadowChoreographer

/**
 * Robolectric's Choreographer, unpaused, moves the clock and delivers the next frame at once, so a
 * motion that never ends would never let the looper go idle. Paused, frames come every 16 ms of
 * the looper's clock, as on a device.
 */
@RunWith(RobolectricTestRunner::class)
class RealAmbientTest {
    private fun idleFor(ms: Long) = shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(ms))

    @Before
    fun pauseFrames() {
        ShadowChoreographer.setPaused(true)
        ShadowChoreographer.setFrameDelay(Duration.ofMillis(16))
    }

    @After
    fun restoreFrames() {
        ShadowChoreographer.setPaused(false)
        ShadowChoreographer.setFrameDelay(Duration.ofMillis(15))
    }

    @Test
    fun framesComeOncePerFrameUntilCancelled() {
        val ambient = RealAmbient()
        val times = mutableListOf<Long>()
        val pulse = ambient.frames("pulse") { times.add(it) }
        idleFor(100)
        val frames = times.size
        assertTrue("about six frames in 100 ms, got $frames", frames in 4..8)
        assertTrue("frame times increase", times.zipWithNext().all { (a, b) -> b > a })
        pulse.cancel()
        idleFor(100)
        assertEquals(frames, times.size)
    }

    @Test
    fun twoMotionsShareTheFrames() {
        val ambient = RealAmbient()
        var a = 0
        var b = 0
        val first = ambient.frames("a") { a++ }
        ambient.frames("b") { b++ }
        idleFor(50)
        first.cancel()
        val aBefore = a
        idleFor(50)
        assertEquals(aBefore, a)
        assertTrue(b > aBefore)
    }
}
