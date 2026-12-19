package sunshine.harness.side

/**
 * T, the toolkit's clock, and the app's part of idle (change emulator-driver, design-stages-2-3.md
 * S2-D1, S2-D6): what `Idle` and `ScenarioRun` run and read inside the app's process. S and its
 * timers stay with the harness.
 */
interface AppTime {
    /** T passes by [ms] without S moving: Compose's clock and the platform's own; nothing for 0. */
    fun passT(ms: Long)

    /** One frame of T without S moving (design D5.3: a motion runs on real time). */
    fun frame()

    /** Runs the main looper's messages that are due, then one frame when Compose has work; true when it ran a frame. */
    fun settle(): Boolean

    /** True while Compose has a recomposition, layout or draw pending, or a motion awaits a frame. */
    fun composeBusy(): Boolean

    /** Reads the app's part of idle once, without running anything. */
    fun read(): AppReading

    /** Waits until the app's work in progress changes from [changes], at most [ms]. */
    fun awaitChange(changes: Long, ms: Long)

    /**
     * Runs [block], which fires timers of S, where the app's timer actions must run: in the app's
     * own process on its main thread; in the driver on the caller's thread, since each action of
     * the app there is a call to the agent (R4).
     */
    fun <T> firingS(block: () -> T): T
}

/** The app's part of an idle reading (`Idle.Reading` without the timers of S). */
data class AppReading(
    val busy: Int,
    val labels: List<String>,
    val waiting: List<String>,
    val changes: Long,
    val compose: Boolean,
    val looperIdle: Boolean,
    val platform: String?
)
