package sunshine.app.platform

import java.util.concurrent.TimeUnit
import java.util.concurrent.locks.ReentrantLock
import kotlin.concurrent.withLock

/**
 * Counts the app's work in progress, for "idle" (STEPS 5.2, design D5.3): every piece of work that
 * `Tasks` starts is counted from the moment it is handed over until its result has been delivered
 * on the main thread. A harness reads [snapshot] twice in a row with nothing changed between.
 *
 * A token is [Token.pause]d while its thread waits for something that only a later instant of S
 * or a server can give (a tile, `Tasks.waiting`): a waiting thread is not busy. The code that
 * releases a waiting thread calls [Token.resume] on the waiter's token before it releases it, so
 * that "idle" never shows between the release and the thread's waking; the waiter's own resume is
 * then a no-op.
 *
 * Thread-safe.
 */
class Busy {
    private val lock = ReentrantLock()
    private val changeSignal = lock.newCondition()
    private val tokens = LinkedHashSet<Token>()
    private var changes = 0L
    private val current = ThreadLocal<Token?>()

    /** One piece of work in progress. */
    inner class Token internal constructor(val label: String) {
        private var state = ACTIVE
        private var waitingFor: String? = null

        /** Ends the work. Ending twice does nothing. */
        fun end() = change {
            if (state == ENDED) return@change false
            state = ENDED
            tokens.remove(this)
            true
        }

        /** The work waits for [what] and does not count as busy until [resume]. Only an active token pauses. */
        fun pause(what: String) = change {
            if (state != ACTIVE) return@change false
            state = PAUSED
            waitingFor = what
            true
        }

        /** The work goes on and counts again. Only a paused token resumes. */
        fun resume() = change {
            if (state != PAUSED) return@change false
            state = ACTIVE
            waitingFor = null
            true
        }

        val ended: Boolean get() = lock.withLock { state == ENDED }

        internal val active: Boolean get() = state == ACTIVE

        internal val waitLabel: String get() = "$label: waiting for $waitingFor"
    }

    /** What is in progress at one moment. */
    data class Snapshot(
        /** The work that counts as busy. */
        val count: Int,
        /** Its labels, oldest first. */
        val labels: List<String>,
        /** The work that waits (`label: waiting for …`); it does not count. */
        val waiting: List<String>,
        /** How many times anything began, ended, paused or resumed so far. */
        val changes: Long
    )

    /** Begins a piece of work; the caller ends it exactly once. */
    fun begin(label: String): Token = lock.withLock {
        Token(label).also {
            tokens.add(it)
            changed()
        }
    }

    fun snapshot(): Snapshot = lock.withLock {
        Snapshot(
            count = tokens.count { it.active },
            labels = tokens.filter { it.active }.map { it.label },
            waiting = tokens.filter { !it.active }.map { it.waitLabel },
            changes = changes
        )
    }

    /** The work that counts as busy now. */
    fun count(): Int = lock.withLock { tokens.count { it.active } }

    fun labels(): List<String> = snapshot().labels

    /**
     * Waits until anything changes after [seenChanges] (a snapshot's [Snapshot.changes]), at most
     * [timeoutMs] of real time; returns the number of changes then. For a harness that waits for
     * idle without polling.
     */
    fun awaitChange(seenChanges: Long, timeoutMs: Long): Long {
        val deadline = System.nanoTime() + timeoutMs * 1_000_000
        lock.withLock {
            while (changes == seenChanges) {
                val leftNanos = deadline - System.nanoTime()
                if (leftNanos <= 0) break
                changeSignal.await(leftNanos, TimeUnit.NANOSECONDS)
            }
            return changes
        }
    }

    /** The token of the work that runs on this thread, if `Tasks` started it. */
    fun current(): Token? = current.get()

    /** Runs [block] on this thread as the work of [token] (for `Tasks.waiting`). */
    fun <T> within(token: Token, block: () -> T): T {
        val before = current.get()
        current.set(token)
        try {
            return block()
        } finally {
            current.set(before)
        }
    }

    private fun change(update: () -> Boolean) {
        lock.withLock {
            if (update()) changed()
        }
    }

    private fun changed() {
        changes++
        changeSignal.signalAll()
    }

    private companion object {
        const val ACTIVE = 0
        const val PAUSED = 1
        const val ENDED = 2
    }
}
