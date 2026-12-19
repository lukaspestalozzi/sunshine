package sunshine.agent

import android.net.Uri
import android.os.Bundle
import android.os.IBinder
import android.os.Process
import android.util.Log
import sunshine.app.SunshineApplication
import sunshine.app.platform.Platform
import sunshine.harness.app.HarnessPlatform
import sunshine.harness.remote.Rpc

/**
 * The application of the agent build (change emulator-driver, design D3). Before the app's graph
 * exists it attaches to the driver: it hands over its own Binder ([Agent]) and takes the world's.
 * Without a driver it ends its own process: the agent build never runs on its own, and it has no
 * route to a live server (QA-6).
 *
 * Stage 1 (the spike): the platform is the harness's with its defaults (no servers, S standing
 * still); stage 3 wires it to the world in the driver.
 */
class AgentApplication : SunshineApplication() {
    /** The driver's world. */
    lateinit var world: IBinder
        private set

    override fun onCreate() {
        attach()
        TestClock.install()
        super.onCreate()
    }

    override fun createPlatform(): Platform = HarnessPlatform(this)

    private fun attach() {
        val agent = Rpc.Server { method, args -> Agent.handle(this, method, args) }
        val out =
            try {
                contentResolver.call(AUTHORITY, "attach", null, Bundle().apply { putBinder("agent", agent) })
            } catch (e: Exception) {
                Log.e(TAG, "the driver could not be reached: $e")
                null
            }
        val binder = out?.getBinder("world")
        if (binder == null) {
            Log.e(TAG, "no driver: the agent build never runs without one; the process ends")
            Process.killProcess(Process.myPid())
            return
        }
        world = binder
    }

    companion object {
        private const val TAG = "SunshineAgent"
        const val AUTHORITY = "com.sunshine.driver.world"

        @Suppress("unused")
        val URI: Uri = Uri.parse("content://$AUTHORITY")
    }
}
