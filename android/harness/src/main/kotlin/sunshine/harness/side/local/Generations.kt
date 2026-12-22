package sunshine.harness.side.local

import java.util.concurrent.atomic.AtomicLong
import sunshine.harness.side.StaleNode
import sunshine.harness.side.UiNode

/**
 * The generations of the app's user interface as the harness reads it (S2-D2): a node read at an
 * idle point is valid until the next action, input, frame, event of S or advance, each of which
 * [end]s the generation. With the system property `sunshine.strict=true` (`run.mjs scenarios --strict`), a [LocalNode] read
 * again after its generation ended throws [StaleNode], as the remote side always does; without it
 * the node reads Compose's live node, as before.
 */
class Generations(private val strict: Boolean = STRICT) {
    private val current = AtomicLong()

    /** The generation now. */
    val now: Long get() = current.get()

    /** The app may change from here on: the nodes read so far are of an older generation. */
    fun end() {
        current.incrementAndGet()
    }

    /** Throws [StaleNode] in strict mode when [node], read in [readAt], is of an older generation. */
    fun check(node: UiNode, readAt: Long) {
        val now = current.get()
        if (strict && readAt != now) throw StaleNode(node, readAt, now)
    }

    companion object {
        /** `sunshine.strict=true`: the strict run of a JVM suite (S2-D2, `run.mjs --strict`). */
        val STRICT: Boolean = System.getProperty("sunshine.strict") == "true"

        /** For a node that no source reads (a unit test's): never stale. */
        val NONE = Generations(strict = false)
    }
}
