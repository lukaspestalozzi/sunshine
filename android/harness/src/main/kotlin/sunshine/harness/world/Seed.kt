package sunshine.harness.world

import java.util.Random

/**
 * The scenario's seed (design D6.2): every choice that the harness makes and that no step
 * decides, such as an order among equals or the content of filler bytes, comes from a
 * pseudo-random sequence seeded by the scenario's identity, never by real time. So a scenario
 * gives the same world in every run, in any order and in any shard (QA-3), and two scenarios do
 * not share one.
 */
class Seed(scenarioId: String) {
    /** The seed: a stable hash (FNV-1a, 64 bits) of the scenario's `<capability>: <name>`. */
    val value: Long = fnv1a(scenarioId)

    private val random = Random(value)

    /** The next pseudo-random bytes of the sequence. */
    fun bytes(count: Int): ByteArray = ByteArray(count).also { synchronized(random) { random.nextBytes(it) } }

    /** The next pseudo-random whole number in [0, bound). */
    fun nextInt(bound: Int): Int = synchronized(random) { random.nextInt(bound) }

    companion object {
        fun fnv1a(text: String): Long {
            var h = -0x340d631b7bdddcdbL // 14695981039346656037
            for (b in text.toByteArray(Charsets.UTF_8)) {
                h = h xor (b.toLong() and 0xFF)
                h *= 0x100000001b3L
            }
            return h
        }
    }
}
