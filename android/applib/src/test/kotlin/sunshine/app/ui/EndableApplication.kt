package sunshine.app.ui

import sunshine.app.SunshineApplication
import sunshine.app.platform.Platform
import sunshine.app.platform.RealPlatform

/**
 * The app's application whose "process" a test can end, as spike S4 and the harness's
 * `JvmAppProcess` do: the graph is dropped, and the next use builds a new one. Its platform is
 * the device's own, but no request leaves it ([NoNetwork], QA-6).
 */
class EndableApplication : SunshineApplication() {
    fun endProcess() = dropGraph()

    override fun createPlatform(): Platform = WithoutNetwork(RealPlatform(this))
}
