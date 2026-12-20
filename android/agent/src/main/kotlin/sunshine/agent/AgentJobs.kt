package sunshine.agent

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Bundle
import androidx.lifecycle.LiveData
import androidx.lifecycle.Observer
import androidx.work.WorkInfo
import androidx.work.WorkManager
import androidx.work.WorkQuery
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import sunshine.harness.remote.Rpc
import sunshine.harness.remote.SideMethods
import sunshine.harness.side.local.LocalDevice

/**
 * The app's background work in the agent's process (change emulator-driver, stage 4, L6): the
 * real WorkManager on the platform's job scheduler, with no test mode. The device is in airplane
 * mode, so neither the platform nor WorkManager's own scheduler starts the work by itself; the
 * driver, the scheduler's clock, starts and stops the platform's job (`DriverJobs`). This part
 * reports each change of the app's work to the driver ([report]: whether work is owed, and what
 * runs), and answers what runs now.
 *
 * Step 38 from the driver ([listenStorage], [storageHeard]) waits until this process has heard the
 * storage monitor's broadcast, as the in-process run's `EmuFiles.low` does. The driver answers step
 * 213 with [refuseForeground], the in-process run's injected refusal (`EmuApplication`); its
 * `appops` way runs in the driver's shell.
 */
class AgentJobs(
    private val main: LocalDevice.MainThread,
    private val app: Context,
    private val report: (owed: Boolean, running: List<String>, dueMs: Long) -> Unit
) : Rpc.Handler {
    /** The app's work as WorkManager holds it, observed from the platform's build on. */
    private var live: LiveData<List<WorkInfo>>? = null

    /** The last report, so that only changes go to the driver. */
    private var reported: Triple<Boolean, List<String>, Long>? = null

    private val observer = Observer<List<WorkInfo>> { infos ->
        val now = Triple(owed(infos), running(infos), due(infos))
        if (now != reported) {
            reported = now
            report(now.first, now.second, now.third)
        }
    }

    /** Step 38's listener of the storage monitor's broadcast and its latch, from [listenStorage] to [storageHeard]. */
    private var storage: Pair<BroadcastReceiver, CountDownLatch>? = null

    /** The app's platform exists, and with it WorkManager: its work is observed from now on. */
    fun launched() = main.run {
        if (live != null || !WorkManager.isInitialized()) return@run
        live =
            WorkManager.getInstance(app)
                .getWorkInfosLiveData(WorkQuery.fromStates(WorkInfo.State.ENQUEUED, WorkInfo.State.RUNNING, WorkInfo.State.BLOCKED))
                .also { it.observeForever(observer) }
    }

    /** The app's background work that runs now, by its tags. */
    private fun runningNow(): List<String> = main.run { running(live?.value ?: emptyList()) }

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

    /** Waits up to [ms] real ms for the broadcast; then the main thread has handled it. */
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
        return came
    }

    /** Step 213's injected refusal: the app's start of a foreground service fails (`AgentApplication`). */
    @Volatile var refuseForeground = false
        private set

    override fun handle(method: String, args: Bundle): Bundle {
        val out = Bundle()
        when (method) {
            SideMethods.JOBS_RUNNING -> out.putStringArrayList(SideMethods.VALUE, ArrayList(runningNow()))
            SideMethods.JOBS_REFUSE_FOREGROUND -> refuseForeground = true
            SideMethods.JOBS_STORAGE_LISTEN -> listenStorage(args.getString(SideMethods.ACTION)!!)
            SideMethods.JOBS_STORAGE_HEARD -> out.putBoolean(SideMethods.VALUE, storageHeard(args.getLong(SideMethods.VALUE)))
            else -> throw IllegalArgumentException("the agent's scheduler has no method $method")
        }
        return out
    }

    private companion object {
        /** Work waits for the platform's job: enqueued, its constraints or its time not yet met. */
        fun owed(infos: List<WorkInfo>): Boolean = infos.any { it.state == WorkInfo.State.ENQUEUED }

        /** When the earliest owed work is due, on WorkManager's clock (S): its backoff after a run that ended, or its initial delay. */
        fun due(infos: List<WorkInfo>): Long =
            infos.filter { it.state == WorkInfo.State.ENQUEUED }.minOfOrNull { it.nextScheduleTimeMillis } ?: Long.MAX_VALUE

        fun running(infos: List<WorkInfo>): List<String> = infos.filter { it.state == WorkInfo.State.RUNNING }.flatMap { it.tags.sorted() }
    }
}
