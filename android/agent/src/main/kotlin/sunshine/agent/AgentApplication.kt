package sunshine.agent

import android.app.ActivityManager
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.Process
import android.os.SystemClock
import android.util.Log
import sunshine.app.SunshineApplication
import sunshine.app.platform.Platform
import sunshine.app.platform.RealTasks
import sunshine.harness.app.HarnessPlatform
import sunshine.harness.app.SimulatedClock
import sunshine.harness.app.SimulatedConnectivity
import sunshine.harness.remote.Rpc
import sunshine.harness.remote.StartState

/**
 * The application of the agent build (change emulator-driver, design D3). Before the app's graph
 * exists it attaches to the driver: it hands over its own Binder ([Agent]) and takes the world's.
 * The attach's answer is the start state (O7), which the platform is built from; without a driver,
 * or while no run is in progress, the process ends at once: the agent build never runs on its
 * own, and it has no route to a live server (QA-6).
 *
 * Step 3b.1: the platform takes S and the network from the start state; the rest of the seam
 * (R8) comes with 3b.4.
 */
class AgentApplication : SunshineApplication() {
    /** The driver's world. */
    lateinit var world: IBinder
        private set

    /** What the driver gave this process at its attach (O7). */
    lateinit var start: StartState
        private set

    /** Whether the start state was there when the platform was built (the spike's check of 3b.1). */
    var startBeforePlatform = false
        private set

    override fun onCreate() {
        attach()
        TestClock.install()
        super.onCreate()
    }

    override fun createPlatform(): Platform {
        startBeforePlatform = ::start.isInitialized
        val tasks = RealTasks(Runtime.getRuntime().availableProcessors(), Handler(Looper.getMainLooper()))
        return HarnessPlatform(
            this,
            clock = SimulatedClock(start.s),
            tasks = tasks,
            connectivity = SimulatedConnectivity(tasks).also { it.set(start.online, start.metered) }
        )
    }

    private fun attach() {
        val agent = Rpc.Server { method, args -> Agent.handle(this, method, args) }
        val answer =
            try {
                contentResolver.call(AUTHORITY, "attach", null, Bundle().apply { putBinder("agent", agent) })?.let { StartState.read(it) }
            } catch (e: Exception) {
                Log.e(TAG, "the driver could not be reached: $e")
                null
            }
        when (answer) {
            is StartState.Answer.Run -> {
                world = answer.world
                start = answer.start
            }

            else -> {
                val why = if (answer == null) "no driver" else "no run in progress"
                Log.e(TAG, "$why: the agent build never runs without one; the process ends (at ${SystemClock.elapsedRealtime()} ms)")
                // The platform starts a process again for the top activity of its task: the tasks go first.
                getSystemService(ActivityManager::class.java).appTasks.forEach { it.finishAndRemoveTask() }
                Process.killProcess(Process.myPid())
            }
        }
    }

    companion object {
        private const val TAG = "SunshineAgent"
        const val AUTHORITY = "com.sunshine.driver.world"

        @Suppress("unused")
        val URI: Uri = Uri.parse("content://$AUTHORITY")
    }
}
