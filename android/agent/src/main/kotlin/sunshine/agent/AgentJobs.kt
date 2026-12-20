package sunshine.agent

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Bundle
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import sunshine.harness.app.SimulatedConnectivity
import sunshine.harness.remote.Rpc
import sunshine.harness.remote.SideMethods
import sunshine.harness.side.local.AppJobs
import sunshine.harness.side.local.LocalDevice

/**
 * The scheduler of the app's work in the agent's process (`Device.Jobs` from the driver): WorkManager
 * runs in its test mode in the agent as in the in-process run (`HarnessPlatform`), so [AppJobs]
 * drives its `TestDriver` here, as the in-process run's `EmuJobs` does. The network constraint
 * holds while the app's `SimulatedConnectivity` is online; the driver's radio reaches it with S
 * (R8), and each change syncs the scheduler. The storage-not-low constraint holds while the world's
 * storage is not low ([storageLow], asked over the seam), and the platform's broadcasts of the
 * storage monitor sync it, as `AppJobs` registers them; step 38 from the driver ([listenStorage],
 * [storageHeard]) waits until this process has heard the monitor's broadcast, as the in-process
 * run's `EmuFiles.low` does. The driver answers step 213 with [refuseForeground], the in-process run's
 * injected refusal (`EmuApplication`); its `appops` way runs in the driver's shell.
 *
 * A process that ends ends with its scheduler: the next process's attaches at its platform's
 * start ([launched]), and the platform's restart of the process for its work (steps 58 to 61) is
 * not modelled yet.
 */
class AgentJobs(
    private val main: LocalDevice.MainThread,
    private val app: Context,
    private val network: () -> SimulatedConnectivity?,
    private val storageLow: () -> Boolean
) : Rpc.Handler {
    private val scheduler = AppJobs(main, { app }) {
        checkNotNull(network()) { "the app's scheduler reads the network before the app's platform exists" }.online() to !storageLow()
    }

    /** Step 38's listener of the storage monitor's broadcast and its latch, from [listenStorage] to [storageHeard]. */
    private var storage: Pair<BroadcastReceiver, CountDownLatch>? = null

    /**
     * Before the driver forces the storage monitor: a receiver of [action], registered after the
     * app's own and on the main thread too, so that when it hears the change the app's has before.
     */
    private fun listenStorage(action: String) {
        val heard = CountDownLatch(1)
        val receiver =
            object : BroadcastReceiver() {
                override fun onReceive(context: Context, intent: Intent) {
                    if (intent.action == action) heard.countDown()
                }
            }

        @Suppress("DEPRECATION")
        val filter = IntentFilter(Intent.ACTION_DEVICE_STORAGE_LOW).apply { addAction(Intent.ACTION_DEVICE_STORAGE_OK) }
        app.registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED)
        storage = receiver to heard
    }

    /** Waits up to [ms] real ms for the broadcast; then the main thread has handled it and the scheduler has its verdict. */
    private fun storageHeard(ms: Long): Boolean {
        val (receiver, heard) = storage ?: throw IllegalStateException("the agent listens for no broadcast of the storage monitor")
        storage = null
        val came =
            try {
                heard.await(ms, TimeUnit.MILLISECONDS)
            } finally {
                app.unregisterReceiver(receiver)
            }
        main.run { }
        scheduler.sync()
        return came
    }

    /** Step 213's injected refusal: the app's start of a foreground service fails (`AgentApplication`). */
    @Volatile var refuseForeground = false
        private set

    /** The app's platform exists: the scheduler attaches. */
    fun launched() = scheduler.launched()

    /** The network changed: each work gets the scheduler's verdict again. */
    fun sync() = scheduler.sync()

    override fun handle(method: String, args: Bundle): Bundle {
        val out = Bundle()
        when (method) {
            SideMethods.JOBS_CONSTRAINTS -> args.getBooleanArray(SideMethods.VALUE)!!.let { scheduler.constraints(it[0], it[1]) }
            SideMethods.JOBS_RUNNING -> out.putStringArrayList(SideMethods.VALUE, ArrayList(scheduler.running()))
            SideMethods.JOBS_REFUSE_FOREGROUND -> refuseForeground = true
            SideMethods.JOBS_STORAGE_LISTEN -> listenStorage(args.getString(SideMethods.ACTION)!!)
            SideMethods.JOBS_STORAGE_HEARD -> out.putBoolean(SideMethods.VALUE, storageHeard(args.getLong(SideMethods.VALUE)))
            else -> throw IllegalArgumentException("the agent's scheduler has no method $method")
        }
        return out
    }
}
