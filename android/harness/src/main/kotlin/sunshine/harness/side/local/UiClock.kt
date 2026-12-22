package sunshine.harness.side.local

import androidx.compose.ui.test.junit4.ComposeTestRule

/**
 * T as the toolkit's clock has it in the app's process (change emulator-driver, step 3b.2): on the
 * JVM and in the in-process emulator run Compose's test rule ([RuleClock]); in the agent build the
 * agent's own frame clock, which no rule owns. [LocalAppTime] and [LocalUiSource] move T only
 * through it.
 */
interface UiClock {
    /** T now, in ms. */
    val nowMs: Long

    /** Moves T by [ms] without waiting for a frame's duration, and runs what became due. */
    fun advance(ms: Long)

    /** Moves T by one frame and runs it. */
    fun frame()

    /** Runs what is due now without moving T. */
    fun runCurrent()

    /** True while the toolkit has a recomposition, layout or draw pending. */
    fun hasPendingWork(): Boolean
}

/** [UiClock] over Compose's test rule, as the harness used it before step 3b.2. */
class RuleClock(private val rule: ComposeTestRule) : UiClock {
    override val nowMs: Long get() = rule.mainClock.currentTime

    override fun advance(ms: Long) = rule.mainClock.advanceTimeBy(ms, ignoreFrameDuration = true)

    override fun frame() = rule.mainClock.advanceTimeByFrame()

    override fun runCurrent() = rule.mainClock.advanceTimeBy(0, ignoreFrameDuration = true)

    override fun hasPendingWork(): Boolean = rule.hasPendingWork()
}
