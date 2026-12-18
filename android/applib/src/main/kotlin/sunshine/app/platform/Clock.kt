package sunshine.app.platform

import android.os.Handler
import java.time.ZoneId
import java.util.concurrent.atomic.AtomicBoolean

/**
 * The app's time S and its timers (STEPS 5.1, design D5.1). Every wait, age, window and timeout of
 * the app reads this clock; in a scenario run it is the harness's simulated clock, which moves only
 * when a step moves it.
 */
interface Clock {
    /** The current time, in ms since the epoch. */
    fun nowMs(): Long

    /** The time zone that the app uses: the device's zone at the start, or at the last [refreshZone] (CLOCK-1). */
    fun zone(): ZoneId

    /** Takes the device's current zone; the app calls it when it returns to the front (CLOCK-1). */
    fun refreshZone()

    /**
     * Runs [action] on the main thread once [delayMs] have passed on this clock (0 or less: as soon
     * as possible, never inside this call). [label] names the timer in diagnostics.
     */
    fun schedule(delayMs: Long, label: String, action: () -> Unit): Cancellable

    /** A stopwatch on real time, for the durations of the app's own work only (QA-6), never for S. */
    fun stopwatch(): Stopwatch
}

/** Real time since the stopwatch was made. */
interface Stopwatch {
    fun elapsedNanos(): Long

    fun elapsedMs(): Double = elapsedNanos() / 1_000_000.0
}

/** A stopwatch on the JVM's monotonic clock. */
class MonotonicStopwatch : Stopwatch {
    private val start = System.nanoTime()

    override fun elapsedNanos(): Long = System.nanoTime() - start
}

/**
 * The device's clock. Its zone is read at the start and kept until [refreshZone]: a change of
 * the device's zone while the app is in front takes effect at the next return (CLOCK-1). Timers
 * run on the main thread's looper.
 */
class RealClock(
    private val main: Handler,
    private val deviceZone: () -> ZoneId = { ZoneId.systemDefault() },
    private val wallClock: () -> Long = { System.currentTimeMillis() }
) : Clock {
    @Volatile private var zone: ZoneId = deviceZone()

    override fun nowMs(): Long = wallClock()

    override fun zone(): ZoneId = zone

    override fun refreshZone() {
        zone = deviceZone()
    }

    override fun schedule(delayMs: Long, label: String, action: () -> Unit): Cancellable {
        val cancelled = AtomicBoolean(false)
        val runnable = Runnable { if (!cancelled.get()) action() }
        main.postDelayed(runnable, delayMs.coerceAtLeast(0))
        return Cancellable {
            cancelled.set(true)
            main.removeCallbacks(runnable)
        }
    }

    override fun stopwatch(): Stopwatch = MonotonicStopwatch()
}
