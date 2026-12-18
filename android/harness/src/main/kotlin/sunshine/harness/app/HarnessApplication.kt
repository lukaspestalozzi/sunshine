package sunshine.harness.app

import sunshine.app.AppGraph
import sunshine.app.SunshineApplication
import sunshine.app.platform.Platform

/**
 * The app as a scenario run starts it (design D5.1): on the JVM through Robolectric's
 * `@Config(application = HarnessApplication::class)`, on the emulator through the instrumentation
 * runner's `newApplication`. It is the app's own `SunshineApplication` with the harness's platform.
 */
open class HarnessApplication : SunshineApplication() {
    /**
     * Builds the platform when the app first needs it, at the launch. The harness sets it, from the
     * scenario's world, before it launches the app; the default is a [HarnessPlatform] with its
     * defaults.
     */
    var platformFactory: (HarnessApplication) -> Platform = { HarnessPlatform(it) }

    override fun createPlatform(): Platform = platformFactory(this)

    /** The process starts without its platform: the harness's launch builds it from the world. */
    override fun startProcess() {}

    /**
     * Ends "the process" as a scenario run does (design D3, D5.2, D9 gap 1): the app's object graph
     * is closed and dropped, and a new one is built from the same platform. Everything the app held
     * in memory is gone; its storage, the world and S stay.
     */
    fun rebuildGraph(): AppGraph {
        dropGraph()
        return graph
    }

    /**
     * The process ends (design D5.2, D9 gap 1; package 02's `JvmAppProcess`): the graph is closed and
     * dropped, and none is built until the app next uses it, at its next start.
     */
    fun endProcess() {
        dropGraph()
    }
}
