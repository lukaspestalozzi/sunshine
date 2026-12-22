package sunshine.harness.run

import sunshine.harness.world.Servers

/**
 * Waiting for idle (STEPS.md 5.2, design D5.3). The app is idle when all of these hold at once,
 * read twice in a row with nothing changed between:
 *
 * - `Busy` counts nothing: no computation, io or post to the main thread of the app's pools and of
 *   WorkManager's executor is in progress (a thread in `Tasks.waiting` does not count);
 * - Compose has no pending recomposition, layout or draw and no motion awaits a frame (the
 *   location button's pulse runs on the harness's ambient and does not count);
 * - the main looper has no message that is due now;
 * - no timer of S is due at or before S, which includes the world's answers: an answer due at S
 *   that has not been delivered is such a timer;
 * - no motion of the platform runs on real time that the app's window waits for
 *   (`Device.platformMotion`: on the emulator the on-screen keyboard that comes or goes).
 *
 * While it waits, it runs what can go on without S moving: the main looper's due messages, the
 * timers of S that are due (one event at a time, in the order of scheduling; the work they start
 * is waited for after them, STEPS.md 5.4, design D5.4), and
 * Compose's frames on T, frame by frame (T moves, S does not: a motion runs on real time,
 * STEPS.md 5.1). The wait has the step's real-time limit (5.5); reaching it fails the step and
 * names what the app was still doing.
 */
class Idle(private val run: ScenarioRun) {
    /** What one read found. */
    data class Reading(
        val busy: Int,
        val labels: List<String>,
        val waiting: List<String>,
        val changes: Long,
        val compose: Boolean,
        val looperIdle: Boolean,
        val timerDue: Boolean,
        val platform: String? = null
    ) {
        val idle: Boolean get() = busy == 0 && !compose && looperIdle && !timerDue && platform == null

        fun describe(): String = buildList {
            if (busy > 0) add("the app's work in progress: ${labels.joinToString(", ")}")
            if (compose) add("Compose has frames to draw or a motion running")
            if (!looperIdle) add("the main thread has messages that are due")
            if (timerDue) add("a timer of S is due")
            if (platform != null) add(platform)
            if (waiting.isNotEmpty()) add("(waiting, not counted: ${waiting.joinToString(", ")})")
        }.joinToString("; ")
    }

    /** Waits until the app is idle, at most until [deadlineNanos] (`System.nanoTime`). */
    fun waitFor(deadlineNanos: Long, limitMs: Long) {
        val clock = run.world.clock.s
        var previous: Reading? = null
        while (true) {
            try {
                run.throwIfAppEnded()
                // A process that the platform started waits for this thread before the app's code runs (stage 4, L2).
                if (run.device.process.takeArrivals()) {
                    previous = null
                    continue
                }
                // The platform's job for the app's work, which the driver starts and stops (stage 4, L6).
                run.device.process.scheduleRound()?.let { pending ->
                    previous = null
                    if (System.nanoTime() - deadlineNanos > 0) {
                        throw NotIdle(
                            "the app did not become idle within the step's limit of ${limitMs / 1000} s of real time (STEPS.md 5.5): $pending"
                        )
                    }
                    Thread.sleep(PLATFORM_POLL_MS)
                    continue
                }
                if (run.appCode { run.time.settle() }) {
                    previous = null
                    checkDeadline(deadlineNanos, limitMs)
                    continue
                }
                if (clock.hasDue()) {
                    run.appCode {
                        try {
                            run.time.firingS { clock.fireDue() }
                        } catch (e: Servers.Yield) {
                            // One event of the servers was delivered; the next due one follows, and the
                            // wait for idle covers the work they start (STEPS.md 5.4).
                        }
                    }
                    previous = null
                    // A timer that schedules itself again at S keeps one due: the step's limit ends it.
                    checkDeadline(deadlineNanos, limitMs)
                    continue
                }
                val reading = read()
                if (reading.idle) {
                    if (previous != null && previous.changes == reading.changes) return
                    previous = reading
                    continue
                }
                previous = null
                if (reading.busy > 0 && reading.looperIdle) run.time.awaitChange(reading.changes, 5)
                if (reading.platform != null) Thread.sleep(PLATFORM_POLL_MS)
                checkDeadline(deadlineNanos, limitMs)
            } catch (e: ProcessGone) {
                // The process ended as a step meant while this round read it (steps 61, 219): the next round finds none.
                previous = null
            }
        }
    }

    /** Reads every condition once, without running anything. */
    fun read(): Reading {
        val app = run.appCode { run.time.read() }
        return Reading(
            busy = app.busy,
            labels = app.labels,
            waiting = app.waiting,
            changes = app.changes,
            compose = app.compose,
            looperIdle = app.looperIdle,
            timerDue = run.world.clock.s.hasDue(),
            platform = app.platform
        )
    }

    /** True while Compose has a recomposition, layout or draw pending, or a motion awaits a frame. */
    fun composeBusy(): Boolean = run.time.composeBusy()

    private fun checkDeadline(deadlineNanos: Long, limitMs: Long) {
        if (System.nanoTime() - deadlineNanos > 0) {
            throw NotIdle(
                "the app did not become idle within the step's limit of ${limitMs / 1000} s of real time (STEPS.md 5.5): ${read().describe()}"
            )
        }
    }
}

private const val PLATFORM_POLL_MS = 10L

/**
 * The app's process ended, as a step meant, while the harness called it (change emulator-driver,
 * stage 4, L3): from the driver an armed cut ends the process during the wait for idle. The next
 * read finds no process.
 */
class ProcessGone(method: String) : RuntimeException("the app's process ended, as a step meant, during `$method`")

/** Idle was not reached within the step's real-time limit. */
class NotIdle(message: String) : RuntimeException(message)

/** The app ended unexpectedly: an uncaught exception of its code on [thread] (STEPS.md 4.7). */
class AppEnded private constructor(val thread: String, message: String, cause: Throwable?) : RuntimeException(message, cause) {
    constructor(thread: String, className: String, detail: String?, cause: Throwable) :
        this(thread, "the app ended unexpectedly: an uncaught $className on the thread $thread: $detail", cause)

    constructor(thread: String, cause: Throwable) : this(thread, cause::class.java.name, cause.message, cause)

    companion object {
        /** The app's process ended without an exception of its code: a native crash, or the platform's kill (R10). */
        fun silently(what: String): AppEnded = AppEnded("none", "the app ended unexpectedly: $what", null)
    }
}
