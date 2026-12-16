package sunshine.app

import android.app.Application
import sunshine.app.platform.Platform
import sunshine.app.platform.RealPlatform

/**
 * The app's process (design D3, D5.1). It builds the [platform] once and the app's object graph
 * when it is first needed; everything that lives as long as the process is a member of [graph],
 * nothing lives in a Kotlin `object` or a static. A scenario run replaces the platform by
 * overriding [createPlatform] (`HarnessApplication`), and ends "the process" by dropping the graph.
 */
open class SunshineApplication : Application() {
    /** The seam, built once by [createPlatform]. */
    val platform: Platform by lazy { createPlatform() }

    private var built: AppGraph? = null

    /** The app's object graph, built from [platform] at its first use. */
    val graph: AppGraph
        @Synchronized get() = built ?: AppGraph(platform).also { built = it }

    override fun onCreate() {
        super.onCreate()
        startProcess()
    }

    /** The platform of this process. In use: the device's own (design D5.1). */
    protected open fun createPlatform(): Platform = RealPlatform(this)

    /**
     * What the process does when it starts. In use it builds the platform at once, so that work
     * that the platform starts in a new process (a download after a boot) finds WorkManager ready.
     */
    protected open fun startProcess() {
        platform
    }

    /** Closes and forgets the graph; the next use of [graph] builds a new one from the same platform. */
    @Synchronized
    protected fun dropGraph() {
        built?.close()
        built = null
    }
}
