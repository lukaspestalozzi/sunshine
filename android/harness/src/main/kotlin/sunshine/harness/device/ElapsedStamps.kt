package sunshine.harness.device

/**
 * The elapsed time (since the device's boot, in ns) that the emulator's test providers stamp on
 * a position of step 27 or 28 (STEPS.md 4.4, design D5.2).
 *
 * The platform withholds a position that comes within a request's shortest interval after the
 * last one it delivered, by the positions' elapsed times (POS-5), so these must move with S: 1 s
 * of S passes in a few ms of real time within a step (round 6). And the platform refuses a
 * position whose elapsed time lies after its own clock (`SystemClock.elapsedRealtimeNanos()`,
 * `LocationResult.validate`: "location must not have realtime in the future", round 7), so they
 * must never run ahead of real time. Both hold here:
 *
 * - the first position of a scenario is stamped [backNs] before the device's elapsed time (not
 *   before its boot), which leaves room for the positions after it;
 * - each later position is stamped the S that passed since the one before after it, up to
 *   [capNs]: a longer gap is stamped as [capNs], which is longer than any request's shortest
 *   interval that the app makes (1 s, POS-5), so the platform's choice is the same;
 * - where a stamp would still lie after the device's elapsed time (many positions with long gaps
 *   in a short real time), the caller waits [Stamp.waitNs] of real time before it sets the
 *   position: at most [capNs] a position.
 *
 * A last known position (step 28) is stamped its age before the stamp that a position at that
 * instant would get, and does not count as a position before the next one: the platform delivers
 * it to no request.
 */
class ElapsedStamps(private val backNs: Long = BACK_NS, private val capNs: Long = CAP_NS) {
    /** S in ms and the stamp in ns of the scenario's last position, null before the first. */
    private var last: Pair<Long, Long>? = null

    /** A stamp, and the real time to wait before the position may carry it (0 when none). */
    data class Stamp(val elapsedNs: Long, val waitNs: Long)

    /** The stamp of a position at [sMs] of S, the device's elapsed time being [realNs] now; it counts as the last position. */
    fun position(sMs: Long, realNs: Long): Stamp {
        val elapsed = at(sMs, realNs)
        last = sMs to elapsed
        return Stamp(elapsed, (elapsed - realNs).coerceAtLeast(0))
    }

    /** The stamp of a last known position received [ageMs] before [sMs] of S; never after the device's elapsed time [realNs]. */
    fun lastKnown(sMs: Long, ageMs: Long, realNs: Long): Long = (minOf(at(sMs, realNs), realNs) - ageMs * NS_PER_MS).coerceAtLeast(MIN_NS)

    /** The scenario has ended or begins: the next position is a first one again. */
    fun reset() {
        last = null
    }

    private fun at(sMs: Long, realNs: Long): Long {
        val before = last ?: return (realNs - backNs).coerceAtLeast(MIN_NS)
        val gapNs = ((sMs - before.first) * NS_PER_MS).coerceIn(0, capNs)
        return before.second + gapNs
    }

    companion object {
        private const val NS_PER_MS = 1_000_000L

        /** The platform takes no position without an elapsed time (`Location.isComplete`): the earliest stamp. */
        const val MIN_NS = 1L

        /** How far before the device's elapsed time the scenario's first position is stamped. */
        const val BACK_NS = 60_000L * NS_PER_MS

        /** The longest gap between two positions' stamps. */
        const val CAP_NS = 5_000L * NS_PER_MS
    }
}
