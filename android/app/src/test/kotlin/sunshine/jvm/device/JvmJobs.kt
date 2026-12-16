package sunshine.jvm.device

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.os.Handler
import android.os.Looper
import androidx.lifecycle.LiveData
import androidx.lifecycle.Observer
import androidx.work.Constraints
import androidx.work.NetworkType
import androidx.work.WorkInfo
import androidx.work.WorkManager
import androidx.work.WorkQuery
import androidx.work.impl.ExecutionListener
import androidx.work.impl.WorkManagerImpl
import androidx.work.impl.model.WorkGenerationalId
import androidx.work.testing.TestDriver
import androidx.work.testing.WorkManagerTestInitHelper
import java.util.UUID
import org.robolectric.RuntimeEnvironment
import sunshine.harness.device.Device
import sunshine.harness.device.EmulatorOnly
import sunshine.harness.world.StorageCondition
import sunshine.harness.world.World

/**
 * The job scheduler on the JVM (design D5.2; STEPS.md 4.8: the job scheduler's resuming of
 * background work and its low-storage condition): WorkManager in its test mode, whose
 * `TestDriver` this part drives as the platform's scheduler would.
 *
 * - **Constraints.** A work's network constraint holds while the world's network is online (the
 *   default network has validated internet access, as the platform's scheduler requires); its
 *   storage-not-low constraint while the world's storage is not low (full storage is no low
 *   condition on Android, STEPS.md 6.5). Other constraints (charging, battery, idle) count as
 *   met. The part follows the platform's own signals: the default network's callbacks and the
 *   broadcasts `DEVICE_STORAGE_LOW` and `DEVICE_STORAGE_OK`, and every change of the app's work.
 *   When a constraint stops holding, the work loses its met constraints and a running work is
 *   stopped with the constraint's reason; WorkManager then reschedules it, and it runs again once
 *   the constraints hold. [constraints] overrides the world for the rest of the scenario.
 * - **The end of the process** (steps 58, 59, 209): the work that runs is stopped
 *   (`STOP_REASON_UNKNOWN`), also where it runs in the foreground, and once WorkManager has put it
 *   back in its queue the scheduler starts it again where its constraints hold: the platform goes
 *   on with the work that it owes the app (ANDROID-3). The JVM cannot end the work's thread, so the stopped worker hears of its
 *   stop, which a killed process would not.
 * - **A force stop** (step 254): the work that runs is stopped (`STOP_REASON_USER`) and no work
 *   of the app starts until its next launch, when WorkManager reschedules it (as its
 *   `ForceStopRunnable` does).
 * - Delays (an initial delay, a backoff, a period) are not modelled: the test driver's own.
 *
 * WorkManager lives as long as the scenario's platform (`HarnessPlatform` initialises its test
 * mode once): it outlives a process end, as the platform's scheduler does.
 */
class JvmJobs(private val device: JvmDevice) : Device.Jobs {
    private var attached: Attached? = null
    private var forced: Pair<Boolean, Boolean>? = null

    /** The constrained works that the test driver has been told meet their constraints. */
    private val met = HashSet<UUID>()

    /** The works that a process end stops, until WorkManager has put them back in its queue. */
    private val stopping = HashSet<UUID>()

    /** The works that the scheduler starts again (after a process end) once they are queued and may run. */
    private val due = HashSet<UUID>()
    private var held = false

    private val app: Context get() = RuntimeEnvironment.getApplication()

    override fun constraints(network: Boolean, storageNotLow: Boolean) {
        forced = network to storageNotLow
        sync()
    }

    override fun refuseForeground(): Unit = throw EmulatorOnly("refusing the app's foreground jobs")

    /** The tags of every work that runs now (WorkManager adds the worker's class name to them). */
    override fun running(): List<String> = works().filter { it.state == WorkInfo.State.RUNNING }.flatMap { it.tags.sorted() }

    /** Whether a work with the constraints [c] may run now. */
    fun allowed(c: Constraints): Boolean {
        val (network, storage) = conditions()
        return (c.requiredNetworkType == NetworkType.NOT_REQUIRED || network) && (!c.requiresStorageNotLow() || storage)
    }

    /** True while a force stop holds the app's work (until the next launch). */
    val holding: Boolean get() = held

    /** The app is launched (JvmLifecycle): the scheduler is attached, and work that a force stop held may start. */
    fun launched() {
        attach()
        held = false
        sync()
    }

    /** The process has ended (JvmLifecycle): by the platform, or by a force stop when [forced]. */
    fun processEnded(forced: Boolean) {
        val a = attached ?: return
        if (forced) held = true
        for (info in works()) {
            if (info.state != WorkInfo.State.RUNNING) continue
            stopping.add(info.id)
            stop(a, info.id, if (forced) WorkInfo.STOP_REASON_USER else WorkInfo.STOP_REASON_UNKNOWN)
        }
    }

    /** The scenario has ended: the observers go. */
    fun finish() {
        val a = attached ?: return
        attached = null
        a.detach()
        met.clear()
        stopping.clear()
        due.clear()
        held = false
        forced = null
    }

    /** Gives each work the scheduler's verdict now. */
    fun sync() {
        val a = attached ?: return
        if (held) return
        for (info in works()) {
            val id = info.id
            val c = info.constraints
            val constrained = c.requiresAnything()
            if (constrained && !allowed(c)) {
                if (id in met) {
                    met.remove(id)
                    a.unmet(id)
                    if (info.state == WorkInfo.State.RUNNING) stop(a, id, reasonFor(c))
                }
                continue
            }
            if (info.state != WorkInfo.State.ENQUEUED) continue
            if ((constrained && id !in met) || id in due) {
                due.remove(id)
                if (constrained) met.add(id)
                a.driver.setAllConstraintsMet(id)
            }
        }
    }

    /** WorkManager has finished an execution of [id] (on its own thread). */
    private fun executed(id: UUID) {
        Handler(Looper.getMainLooper()).post {
            if (stopping.remove(id)) {
                due.add(id)
                sync()
            }
        }
    }

    private fun conditions(): Pair<Boolean, Boolean> {
        forced?.let { return it }
        val world: World = device.world ?: return true to true
        return (world.network == World.Network.ONLINE) to (world.storage.condition != StorageCondition.LOW)
    }

    private fun reasonFor(c: Constraints): Int {
        val (network, _) = conditions()
        return if (c.requiredNetworkType != NetworkType.NOT_REQUIRED && !network) {
            WorkInfo.STOP_REASON_CONSTRAINT_CONNECTIVITY
        } else {
            WorkInfo.STOP_REASON_CONSTRAINT_STORAGE_NOT_LOW
        }
    }

    /**
     * Stops the work [id] that runs. A work in the foreground (`setForeground`) is no work that its
     * scheduler stops (`Processor.stopWork` ignores it): the platform's foreground dispatcher stops
     * it when its constraints stop holding, and the end of the process ends it; so it is stopped as
     * a foreground work too, which changes nothing for a work that its scheduler has stopped.
     */
    private fun stop(a: Attached, id: UUID, reason: Int) {
        try {
            a.driver.stopRunningWorkWithReason(id, reason)
        } catch (_: IllegalStateException) {
            // It ended meanwhile.
            stopping.remove(id)
            return
        }
        val generation = works().firstOrNull { it.id == id }?.generation ?: 0
        WorkManagerImpl.getInstance(app).stopForegroundWork(WorkGenerationalId(id.toString(), generation), reason)
    }

    private fun works(): List<WorkInfo> = attached?.live?.value ?: emptyList()

    private fun attach() {
        if (attached != null) return
        if (!WorkManager.isInitialized()) return
        attached = Attached(app, this).also { it.attach() }
    }

    private fun Constraints.requiresAnything(): Boolean = requiredNetworkType != NetworkType.NOT_REQUIRED || requiresStorageNotLow()

    /** The platform's signals and WorkManager's test driver, while the scenario runs. */
    private class Attached(private val context: Context, private val jobs: JvmJobs) {
        val driver: TestDriver =
            WorkManagerTestInitHelper.getTestDriver(context)
                ?: throw IllegalStateException("WorkManager is not in its test mode")

        val live: LiveData<List<WorkInfo>> =
            WorkManager.getInstance(context).getWorkInfosLiveData(
                WorkQuery.fromStates(WorkInfo.State.ENQUEUED, WorkInfo.State.RUNNING, WorkInfo.State.BLOCKED)
            )

        private val observer = Observer<List<WorkInfo>> { jobs.sync() }
        private val connectivity = context.getSystemService(ConnectivityManager::class.java)
        private val network =
            object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: Network) = jobs.sync()

                override fun onLost(network: Network) = jobs.sync()

                override fun onCapabilitiesChanged(network: Network, capabilities: NetworkCapabilities) = jobs.sync()
            }
        private val storage =
            object : BroadcastReceiver() {
                override fun onReceive(context: Context, intent: Intent) = jobs.sync()
            }
        private val processor = WorkManagerImpl.getInstance(context).processor
        private val executions = ExecutionListener { id, _ -> jobs.executed(UUID.fromString(id.workSpecId)) }

        fun attach() {
            live.observeForever(observer)
            connectivity?.registerDefaultNetworkCallback(network)
            @Suppress("DEPRECATION")
            val filter = IntentFilter(Intent.ACTION_DEVICE_STORAGE_LOW).apply { addAction(Intent.ACTION_DEVICE_STORAGE_OK) }
            context.registerReceiver(storage, filter, Context.RECEIVER_NOT_EXPORTED)
            processor.addExecutionListener(executions)
        }

        fun detach() {
            live.removeObserver(observer)
            try {
                connectivity?.unregisterNetworkCallback(network)
            } catch (_: IllegalArgumentException) {
            }
            context.unregisterReceiver(storage)
            processor.removeExecutionListener(executions)
        }

        /** The test driver's state of [id] without its met constraints (`TestScheduler.pendingWorkStates`). */
        fun unmet(id: UUID) {
            val states = driver.javaClass.getDeclaredField("pendingWorkStates").also { it.isAccessible = true }.get(driver)

            @Suppress("UNCHECKED_CAST")
            val map = states as MutableMap<String, Any>
            val state = map[id.toString()] ?: return
            val type = state.javaClass

            fun flag(name: String) = type.getMethod(name).invoke(state) as Boolean
            val copy =
                type
                    .getConstructor(Boolean::class.java, Boolean::class.java, Boolean::class.java, Boolean::class.java)
                    .newInstance(false, flag("getInitialDelayMet"), flag("getPeriodDelayMet"), flag("isScheduled"))
            map[id.toString()] = copy
        }
    }
}
