package sunshine.harness.side

import sunshine.harness.world.World

/**
 * Everything that the harness reads or does inside the app's process (change emulator-driver,
 * S2-D1): its user interface, its part of time and idle, its graph and its files. `ScenarioRun`
 * reaches the app only through this and [sunshine.harness.device.Device].
 */
interface AppSide {
    val ui: UiSource
    val time: AppTime
    val probe: AppProbe
    val store: AppStore

    /**
     * Before the device starts the scenario: whenever the app's process starts, it builds its
     * platform from [world] (S, the world's servers, the faulty storage, the hook); what the app's
     * code throws on its own threads goes to [uncaught] (STEPS.md 4.7).
     */
    fun prepare(world: World, uncaught: (thread: String, e: Throwable) -> Unit)

    /** After the scenario: the platform's pools and executors end. */
    fun close()

    /**
     * Whether the app's code runs in this process (the in-process runs, and the JVM's loopback,
     * where both sides share the process): then whatever escapes on any thread, or out of a call
     * of the app's code, is the app's (STEPS.md 4.7). From the driver only what the agent reports
     * as the app's ([sunshine.harness.run.AppEnded]) and the end of the app's process are; any
     * other failure is the harness's own.
     */
    val appInThisProcess: Boolean get() = true
}
