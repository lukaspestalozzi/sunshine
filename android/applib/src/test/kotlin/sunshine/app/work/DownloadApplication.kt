package sunshine.app.work

import sunshine.app.SunshineApplication
import sunshine.app.data.FakeClock
import sunshine.app.data.FakeConnectivity
import sunshine.app.data.FakeHttp
import sunshine.app.data.QueuedTasks
import sunshine.app.platform.Clock
import sunshine.app.platform.ConnectivitySource
import sunshine.app.platform.HttpEngine
import sunshine.app.platform.Platform
import sunshine.app.platform.RealPlatform
import sunshine.app.platform.Tasks
import sunshine.app.testhook.TestHook

/**
 * The app whose "process" a test can end (as the harness's `JvmAppProcess` does: the graph is
 * dropped, and the next use builds a new one), with the device's own platform except for a clock,
 * tasks and a network that the test moves and answers (QA-6: no request leaves it). WorkManager is
 * the test's: the process does not start it ([startProcess]), the test starts its test mode before
 * the platform is built.
 */
class DownloadApplication : SunshineApplication() {
    val clock = FakeClock()
    val tasks = QueuedTasks()
    val http = FakeHttp(clock)
    val network = FakeConnectivity()

    /** Ends the process: the graph is dropped, as the platform's end of the process drops the app's memory. */
    fun endProcess() = dropGraph()

    override fun startProcess() {}

    override fun createPlatform(): Platform {
        val real = RealPlatform(this)
        val app = this
        return object : Platform by real {
            override val clock: Clock = app.clock
            override val tasks: Tasks = app.tasks
            override val http: HttpEngine = app.http
            override val connectivity: ConnectivitySource = app.network
            override val hook: TestHook? = null
        }
    }
}
