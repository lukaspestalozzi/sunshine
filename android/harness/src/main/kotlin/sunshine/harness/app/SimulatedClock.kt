package sunshine.harness.app

import java.time.ZoneId
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Clock
import sunshine.app.platform.MonotonicStopwatch
import sunshine.app.platform.Stopwatch

/**
 * S, the simulated clock of a scenario run (`openspec/STEPS.md` 5.1 and 5.4, design D5.3). It
 * holds S and a queue of the app's timers, ordered by their due instant, then by the order in
 * which they were scheduled. Nothing fires by itself: S moves, and timers fire, only when the
 * harness calls [advanceTo] or [fireDue], on the main thread; between two calls the harness waits
 * until the app is idle (5.4). Real time never moves S.
 *
 * The zone is the device's zone (by default the JVM's, which the harness sets as the device's),
 * read at the start and kept until [refreshZone], as `RealClock` does (CLOCK-1). The stopwatch
 * runs on real time: it measures the app's own work (QA-6).
 *
 * Thread-safe: the app may schedule and cancel from any thread; the timers fire on the thread that
 * calls [advanceTo] or [fireDue].
 */
class SimulatedClock(startMs: Long, private val deviceZone: () -> ZoneId = { ZoneId.systemDefault() }) : Clock {
    private val lock = Any()
    private var now = startMs
    private var sequence = 0L
    private val queue = sortedSetOf<Timer>(compareBy<Timer>({ it.dueMs }, { it.sequence }))
    private var advanceTarget: Long? = null
    private var instantsInAdvance = 0

    @Volatile private var zone: ZoneId = deviceZone()

    /** A timer of the app: when it is due, in which order it was scheduled, its label. */
    class Timer internal constructor(val dueMs: Long, val sequence: Long, val label: String, internal val action: () -> Unit) {
        @Volatile internal var cancelled = false
    }

    /** Thrown when one advance passes more than [MAX_INSTANTS] due instants (a runaway timer, STEPS 5.4). */
    class RunawayTimers(message: String) : IllegalStateException(message)

    override fun nowMs(): Long = synchronized(lock) { now }

    override fun zone(): ZoneId = zone

    override fun refreshZone() {
        zone = deviceZone()
    }

    override fun schedule(delayMs: Long, label: String, action: () -> Unit): Cancellable {
        val timer =
            synchronized(lock) {
                Timer(now + delayMs.coerceAtLeast(0), sequence++, label, action).also { queue.add(it) }
            }
        return Cancellable {
            timer.cancelled = true
            synchronized(lock) { queue.remove(timer) }
        }
    }

    override fun stopwatch(): Stopwatch = MonotonicStopwatch()

    /** The app's zone as a new process of the app reads it, carried across a restart of the device (change emulator-driver, stage 5). */
    fun restoreZone(zone: ZoneId) {
        this.zone = zone
    }

    /** Sets S (step 1: before the first launch). Refused while a timer waits, since its due instant was counted from the old S. */
    fun set(nowMs: Long) {
        synchronized(lock) {
            check(queue.isEmpty()) { "S can be set only while no timer waits; waiting: ${describe(queue.toList())}" }
            now = nowMs
        }
    }

    /** The earliest due instant of a waiting timer, or null when none waits. */
    fun nextDueMs(): Long? = synchronized(lock) { queue.firstOrNull()?.dueMs }

    /** True when a timer is due at or before S: the harness is not idle until it has fired (5.4). */
    fun hasDue(): Boolean = synchronized(lock) { queue.firstOrNull()?.let { it.dueMs <= now } ?: false }

    /** The waiting timers in the order in which they will fire. */
    fun pending(): List<Timer> = synchronized(lock) { queue.toList() }

    /**
     * Fires, in order, every timer that is due at or before S when it is called, and returns how
     * many fired. A timer that such a timer schedules for S fires at the next call: the harness
     * calls again while it waits for idle (5.4). Call on the main thread.
     */
    fun fireDue(): Int = fire(synchronized(lock) { takeDueAt(now) })

    /**
     * One move of an advance towards [targetMs] (5.4). When a timer is due at or before S, it fires
     * those, as [fireDue], and leaves S. Otherwise it moves S to the next instant in (S, target] at
     * which something is due, a timer or [stopAtMs] (another due instant of the world, such as a
     * delayed answer), and fires the timers due there, in order; with nothing due up to the target,
     * S becomes the target. It returns the new S; the harness waits for idle and calls again until
     * S is the target. Call on the main thread.
     *
     * One advance is the calls with one target until S reaches it. One that reaches more than
     * [MAX_INSTANTS] due instants fails with [RunawayTimers], naming the timers that wait.
     */
    fun advanceTo(targetMs: Long, stopAtMs: Long? = null): Long {
        val due: List<Timer>
        val reached: Long
        synchronized(lock) {
            require(targetMs >= now) { "S cannot go back: S is $now, the target $targetMs" }
            if (advanceTarget != targetMs) {
                advanceTarget = targetMs
                instantsInAdvance = 0
            }
            val dueNow = takeDueAt(now)
            if (dueNow.isNotEmpty()) {
                due = dueNow
                reached = now
            } else {
                val nextTimer = queue.firstOrNull()?.dueMs?.takeIf { it <= targetMs }
                val nextStop = stopAtMs?.takeIf { it in (now + 1)..targetMs }
                val next = listOfNotNull(nextTimer, nextStop).minOrNull()
                if (next == null) {
                    now = targetMs
                    advanceTarget = null
                    return now
                }
                instantsInAdvance++
                if (instantsInAdvance > MAX_INSTANTS) {
                    val waiting = describe(queue.take(5))
                    throw RunawayTimers(
                        "an advance to $targetMs passed more than $MAX_INSTANTS due instants (a runaway timer?); next: $waiting"
                    )
                }
                now = next
                if (now == targetMs) advanceTarget = null
                due = takeDueAt(now)
                reached = now
            }
        }
        fire(due)
        return reached
    }

    /** Removes and returns the timers due at or before [instant], in order. Under the lock. */
    private fun takeDueAt(instant: Long): List<Timer> {
        val due = queue.takeWhile { it.dueMs <= instant }
        queue.removeAll(due.toSet())
        return due
    }

    private fun fire(timers: List<Timer>): Int {
        var fired = 0
        for ((index, timer) in timers.withIndex()) {
            if (timer.cancelled) continue
            try {
                timer.action()
            } catch (e: Throwable) {
                // The scenario fails with this exception; the timers not yet fired stay queued.
                synchronized(lock) { queue.addAll(timers.drop(index + 1).filter { !it.cancelled }) }
                throw e
            }
            fired++
        }
        return fired
    }

    private fun describe(timers: List<Timer>): String =
        if (timers.isEmpty()) "none" else timers.joinToString(", ") { "${it.label} at ${it.dueMs}" }

    companion object {
        /** The most due instants that one advance may pass (STEPS 5.4). */
        const val MAX_INSTANTS = 100_000

        /** The default start of S: 2025-12-21 12:00:00 in Europe/Zurich (STEPS 4.1). */
        val DEFAULT_START_MS: Long =
            java.time.ZonedDateTime
                .of(2025, 12, 21, 12, 0, 0, 0, ZoneId.of("Europe/Zurich"))
                .toInstant()
                .toEpochMilli()
    }
}
