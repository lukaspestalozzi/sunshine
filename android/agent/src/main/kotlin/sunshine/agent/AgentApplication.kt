package sunshine.agent

import android.app.Activity
import android.app.ActivityManager
import android.app.Application
import android.app.ForegroundServiceStartNotAllowedException
import android.content.ComponentName
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Process
import android.os.SystemClock
import android.util.AndroidRuntimeException
import android.util.Log
import androidx.core.app.ActivityCompat
import sunshine.harness.app.HarnessApplication
import sunshine.harness.app.SimulatedConnectivity
import sunshine.harness.remote.AgentSeam
import sunshine.harness.remote.Rpc
import sunshine.harness.remote.StartState
import sunshine.harness.side.local.AgentCore
import sunshine.harness.side.local.AgentFrames
import sunshine.harness.side.local.LocalAppSide
import sunshine.harness.stub.StubActivity
import sunshine.harness.stub.StubApp

/**
 * The application of the agent build (change emulator-driver, design D3). Before the app's graph
 * exists it attaches to the driver: it hands over its own Binder, which [AgentCore] answers, and
 * takes the world's. The attach's answer is the start state (O7): S and the network, from which
 * the platform is built over the seam (R8) to the driver's world. Without a driver, or while no
 * run is in progress, the process ends at once: the agent build never runs on its own, and it has
 * no route to a live server (QA-6).
 *
 * Step 3b.2: the agent serves the driver's calls on the user interface, T, the graph and the files
 * from a [LocalAppSide] over the app's views and the agent's [TestClock], in the app's process.
 */
class AgentApplication : HarnessApplication() {
    /** What the driver gave this process at its attach (O7). */
    lateinit var start: StartState
        private set

    /** The app's side as the driver reads and drives it, from the attach on. */
    private lateinit var side: LocalAppSide

    /** Where the app's starts of activities outside it go, from the attach on (`Device.Opened`). */
    @Volatile private var opens: AgentSeam? = null

    /** The scheduler of the app's work, from the attach on (`Device.Jobs`). */
    @Volatile private var jobs: AgentJobs? = null

    /** The driver's calls, answered once the side exists. */
    @Volatile private var core: AgentCore? = null

    override fun onCreate() {
        // The process `:store` serves only the files (O6, StoreProvider): no attach, no graph, nothing of the app.
        if (Application.getProcessName().endsWith(STORE_PROCESS)) return
        attach()
        TestClock.install()
        // Stage 4, L2: the core answers now; the driver's step thread takes the process before any code of the app runs.
        opens?.arrived(start.attach, Process.myPid())
        super.onCreate()
    }

    /** The platform is built at the process's start, as in the delivered app, so that work that the platform starts finds WorkManager ready. */
    override fun startProcess() {
        platform
        jobs?.launched()
    }

    private fun attach() {
        val agent = Rpc.Server { method, args -> checkNotNull(core) { "the agent is not ready for $method" }.handle(method, args) }
        fun ask(): StartState.Answer? = try {
            contentResolver.call(AUTHORITY, "attach", null, Bundle().apply { putBinder("agent", agent) })?.let { StartState.read(it) }
        } catch (e: Exception) {
            Log.e(TAG, "the driver could not be reached: $e")
            null
        }
        var answer = ask()
        // Stage 5, L12: after a restart of the device the driver's next phase comes within seconds of
        // the boot (the host starts it at once); the process asks again, without running any code of
        // the app, at most RESUME_MS. The platform ends a process whose startup takes longer than 15 s
        // (API 37) and starts it once more for the broadcast, so the driver has about 30 s in all.
        // The instrumentation's start restarts the driver's process: a call that it cut is asked again too.
        if (answer == StartState.Answer.Resuming) {
            val until = SystemClock.elapsedRealtime() + RESUME_MS
            while ((answer == StartState.Answer.Resuming || answer == null) && SystemClock.elapsedRealtime() < until) {
                SystemClock.sleep(RESUME_POLL_MS)
                answer = ask()
            }
            Log.i(TAG, "resuming: the driver answered ${answer?.javaClass?.simpleName} at ${SystemClock.elapsedRealtime()} ms")
        }
        when (answer) {
            is StartState.Answer.Run -> {
                start = answer.start
                lateinit var seam: AgentSeam
                val device =
                    AgentDevice(this, { tasks ->
                        SimulatedConnectivity(tasks).also { network ->
                            network.set(start.online, start.metered)
                            // The driver's radio sets it while the app runs (R8); the driver starts and stops the app's work by it (L6).
                            seam.network = { online, metered -> network.set(online, metered) }
                        }
                    }) { seam }
                val scheduler = AgentJobs(device.main, this) { owed, running, due -> seam.work(owed, running, due) }
                jobs = scheduler
                side = LocalAppSide(device, TestClock, compose = null, views = true)
                // The real WorkManager on the platform's job scheduler, which the driver drives (L6).
                side.realWork = true
                val world = answer.world
                // The hook's reports go one way, in order, and idle waits for them in the driver (R3.4).
                seam = AgentSeam(Rpc.over(world), { method, args -> Rpc.oneway(world, method, args) }) { block -> device.main.run(block) }
                seam.s = start.s
                // Step 61's cut and step 219's loss of power (the product owner, 2026-12-21): the process dies on the writing thread; nothing of the app runs after it.
                seam.dieAtCut = {
                    android.os.Process.killProcess(android.os.Process.myPid())
                    while (true) Thread.sleep(Long.MAX_VALUE)
                }
                side.seam = seam
                // The self-test's stub (R11): its stage comes with the start state, its actions on the world go to the driver's.
                start.stage?.let { stage ->
                    device.process.activityClass = StubActivity::class.java
                    StubApp.current = StubApp(seam.stubWorld, this, stage)
                    StubApp.activityLookup = { device.process.activity }
                }
                // Step 239 (O4): each frame of the map is judged here, between two frames; only the verdict crosses.
                if (start.judgeFrames) {
                    val frames = AgentFrames(device, side.ui, side.probe, seam::frameVerdict)
                    seam.onFrame = frames::framed
                }
                reportUncaught(seam)
                reportAsks(seam)
                opens = seam
                side.prepareAgent()
                core = AgentCore(side, scheduler) { side.seam }
            }

            else -> {
                val why = if (answer ==
                    null
                ) {
                    "no driver"
                } else if (answer == StartState.Answer.Resuming) {
                    "no resumed run in time"
                } else {
                    "no run in progress"
                }
                Log.e(TAG, "$why: the agent build never runs without one; the process ends (at ${SystemClock.elapsedRealtime()} ms)")
                // The platform starts a process again for the top activity of its task: the tasks go first.
                getSystemService(ActivityManager::class.java).appTasks.forEach { it.finishAndRemoveTask() }
                Process.killProcess(Process.myPid())
            }
        }
    }

    /**
     * What the app asks the platform to open outside it (`Device.Opened`, steps 111 to 113):
     * the app opens links and the system
     * settings through its application's context (`AndroidDeviceState.start`), so the start of an
     * activity outside the app is reported to the driver and not made, and the app's screen stays
     * in front. The app's own activities, and the
     * platform's permission request (which an activity starts), go on.
     */
    override fun startActivity(intent: Intent) = startActivity(intent, null)

    override fun startActivity(intent: Intent, options: Bundle?) {
        val seam = opens
        if (seam == null || own(intent)) {
            super.startActivity(intent, options)
            return
        }
        // The platform's own check (`ContextImpl.startActivity`), which the start that is not made never reaches.
        if (intent.flags and Intent.FLAG_ACTIVITY_NEW_TASK == 0) {
            throw AndroidRuntimeException("startActivity() from outside of an Activity context requires FLAG_ACTIVITY_NEW_TASK: $intent")
        }
        seam.opened(Intent(intent))
    }

    /** True for a start of the app's own activities. */
    private fun own(intent: Intent): Boolean {
        intent.component?.let { return it.packageName == packageName }
        intent.`package`?.let { return it == packageName }
        val resolved = packageManager.resolveActivity(intent, PackageManager.MATCH_DEFAULT_ONLY) ?: return false
        return resolved.activityInfo?.packageName == packageName
    }

    /**
     * Step 213's injected refusal (`AgentJobs`), as the platform would make it:
     * the app's start of a foreground service fails as Android 12 and newer fail it for an app in
     * the background, with `ForegroundServiceStartNotAllowedException`.
     */
    override fun startForegroundService(service: Intent): ComponentName? {
        if (jobs?.refuseForeground == true) {
            val message = "startForegroundService() not allowed due to the platform's refusal of the app's data-sync foreground jobs " +
                "(step 213, injected by the driver's run): $service"
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) throw ForegroundServiceStartNotAllowedException(message)
            throw IllegalStateException(message)
        }
        return super.startForegroundService(service)
    }

    /**
     * Each request of permissions that the app makes reaches the driver before the platform sees
     * it (`LocationApp.Asks`): androidx's
     * `ActivityCompat.requestPermissions`, which every request of an activity's result contract
     * passes, asks this delegate first; it lets the request go on to the platform.
     */
    private fun reportAsks(seam: AgentSeam) {
        ActivityCompat.setPermissionCompatDelegate(
            object : ActivityCompat.PermissionCompatDelegate {
                override fun requestPermissions(activity: Activity, permissions: Array<String>, requestCode: Int): Boolean {
                    seam.permissionsAsked(permissions.toList())
                    return false
                }

                // The interface's other member (deprecated in androidx): results are the activity's own.
                @Suppress("OVERRIDE_DEPRECATION")
                override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?): Boolean = false
            }
        )
    }

    /**
     * An exception that escapes the app's code on any thread of the process, the main thread among
     * them, reaches the driver's world before the process ends (R10, STEPS.md 4.7), with its class
     * and message as the app threw it; then the platform's own handler ends the process, as it
     * ends the delivered app's. The harness's executor reports its threads' exceptions itself.
     */
    private fun reportUncaught(seam: AgentSeam) {
        val platform = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { thread, e ->
            try {
                seam.appThrew(thread.name, unwrap(e))
            } catch (t: Throwable) {
                Log.e(TAG, "the driver could not be told of the app's exception on ${thread.name}: $t")
            }
            platform?.uncaughtException(thread, e)
        }
    }

    /**
     * The app's exception inside the platform's `RuntimeException("Unable to … activity …", cause)`,
     * so that the failure names the app's own exception
     * (CI run 50592770446: step 51 named the platform's wrapper).
     */
    private fun unwrap(e: Throwable): Throwable {
        var t = e
        while (t.javaClass == RuntimeException::class.java && t.message?.startsWith("Unable to ") == true && t.cause != null) t = t.cause!!
        return t
    }

    companion object {
        private const val TAG = "SunshineAgent"
        const val AUTHORITY = "com.sunshine.driver.world"
        private const val STORE_PROCESS = ":store"

        /** How long a process that the boot started asks the driver again while its phase resumes (stage 5, L12). */
        private const val RESUME_MS = 45_000L
        private const val RESUME_POLL_MS = 200L

        @Suppress("unused")
        val URI: Uri = Uri.parse("content://$AUTHORITY")
    }
}
