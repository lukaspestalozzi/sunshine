package sunshine.agent

import android.app.Activity
import android.app.Application
import android.os.Bundle
import androidx.activity.ComponentActivity
import sunshine.app.platform.ConnectivitySource
import sunshine.app.platform.RealTasks
import sunshine.app.ui.MainActivity
import sunshine.harness.app.HarnessApplication
import sunshine.harness.device.Device
import sunshine.harness.side.local.LocalDevice
import sunshine.harness.side.local.LooperMainThread

/**
 * The device as the agent holds it inside the app's process (change emulator-driver, step 3b.2):
 * the main thread, the application and its activity. The platform itself is driven from outside,
 * by the driver's device; the agent only reads and runs the app.
 *
 * Not yet here (step 3b.3): the platform's motions that a step waits out (the keyboard, the
 * compass's next reading) and the platform's moves after a key or back.
 */
class AgentDevice(
    application: HarnessApplication,
    /** The platform's connectivity, as the start state gives it. */
    private val connectivity: (RealTasks) -> ConnectivitySource
) : LocalDevice {
    override val kind = Device.Kind.EMULATOR
    override val main = LooperMainThread()
    override val process = AgentProcess(application)

    override fun connectivity(app: HarnessApplication, tasks: RealTasks): ConnectivitySource = connectivity(tasks)

    /** No keyboard or compass is watched in the agent yet (3b.3): no scenario of 3b.2 has one. */
    override fun platformMotion(): String? = null
}

/** The app's process from inside it: its activity as the platform's lifecycle reports it. */
class AgentProcess(override val app: HarnessApplication) : LocalDevice.Process {
    override var activityClass: Class<out ComponentActivity> = MainActivity::class.java

    @Volatile override var activity: ComponentActivity? = null
        private set

    @Volatile private var resumed: Activity? = null

    init {
        app.registerActivityLifecycleCallbacks(
            object : Application.ActivityLifecycleCallbacks {
                override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) {
                    if (activity is ComponentActivity) this@AgentProcess.activity = activity
                }

                override fun onActivityStarted(activity: Activity) = Unit

                override fun onActivityResumed(activity: Activity) {
                    resumed = activity
                }

                override fun onActivityPaused(activity: Activity) {
                    if (resumed === activity) resumed = null
                }

                override fun onActivityStopped(activity: Activity) = Unit

                override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) = Unit

                override fun onActivityDestroyed(activity: Activity) {
                    if (this@AgentProcess.activity === activity) this@AgentProcess.activity = null
                }
            }
        )
    }

    /** The agent runs inside the process, so the process runs while it answers. */
    override val running: Boolean get() = true

    override val inFront: Boolean get() = resumed != null

    override fun awaitMoves(leaving: Boolean): Unit =
        throw UnsupportedOperationException("the platform's moves after a key or back come to the agent with step 3b.3")
}
