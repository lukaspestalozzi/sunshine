package sunshine.harness.run

import sunshine.harness.app.SimulatedClock
import sunshine.harness.world.Servers

/**
 * Advancing S (STEPS.md 5.4, design D5.3), with the UI toolkit's clock T in lockstep (5.1, 4.6
 * item 15).
 *
 * S moves to the next instant in (S, target] at which something is due, everything due there
 * happens in the order in which it was scheduled, and the harness waits for idle; this repeats
 * until S is the target. No due instant is skipped and none is passed before the app is idle at
 * it. T moves by the same amount as S, before S, in slices of at most one frame (16 ms) for the
 * first 2 s of an advance and while Compose runs a motion, and from due instant to due instant
 * after that. So a single tap, which Compose tells from a double tap only after its timeout, has
 * reached the app within the settle second (5.3).
 *
 * An advance that passes more than [SimulatedClock.MAX_INSTANTS] due instants fails (a runaway
 * timer, 5.4).
 */
class Advance(private val run: ScenarioRun) {
    /** Advances S to [targetMs]. */
    fun to(targetMs: Long) {
        val clock = run.world.clock.s
        val start = clock.nowMs()
        require(targetMs >= start) { "S cannot go back: S is $start, the target $targetMs" }
        var instants = 0
        while (clock.nowMs() < targetMs) {
            val now = clock.nowMs()
            val fine = now - start < FINE_MS || run.idle.composeBusy()
            val sliceEnd = if (fine) minOf(now + FRAME_MS, targetMs) else targetMs
            val due = clock.nextDueMs()
            val next = if (due != null && due in (now + 1)..sliceEnd) due else sliceEnd
            if (due == next) {
                instants++
                if (instants > SimulatedClock.MAX_INSTANTS) {
                    val waiting = clock.pending().take(5).joinToString(", ") { "${it.label} at ${it.dueMs - start} ms" }
                    throw StepFailed(
                        "an advance of ${(targetMs - start) / 1000.0} s passed more than ${SimulatedClock.MAX_INSTANTS} due instants " +
                            "(a runaway timer, STEPS.md 5.4); waiting: $waiting"
                    )
                }
            }
            run.passT(next - now)
            try {
                run.appCode { run.device.main.run { clock.advanceTo(next) } }
            } catch (e: Servers.Yield) {
                // One event of the servers was delivered; the rest at this instant follow while waiting for idle.
            }
            run.waitIdle()
        }
    }

    companion object {
        /** One frame of T, in ms. */
        const val FRAME_MS = 16L

        /** The first part of an advance in which T moves frame by frame, in ms of S. */
        const val FINE_MS = 2_000L
    }
}
