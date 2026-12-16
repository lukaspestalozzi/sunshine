package sunshine.app.ui

import sunshine.app.SunshineApplication

/**
 * The app's application whose "process" a test can end, as spike S4 and the harness's
 * `JvmAppProcess` do: the graph is dropped, and the next use builds a new one.
 */
class EndableApplication : SunshineApplication() {
    fun endProcess() = dropGraph()
}
