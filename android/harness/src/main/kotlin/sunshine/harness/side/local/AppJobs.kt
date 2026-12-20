package sunshine.harness.side.local

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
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

/**
 * The job scheduler on the emulator, in the app's process (design D5.2, D6.2; STEPS.md 4.8):
 * WorkManager in its test mode (`HarnessPlatform` initialises it), whose `TestDriver` this part
 * drives as the platform's scheduler would, as the JVM's `JvmJobs` does. The in-process run's
 * `EmuJobs` and the agent (change emulator-driver, step 3b) both drive it.
 *
 * - **Constraints.** A work's network constraint holds while [world]'s network is online; its
 *   storage-not-low constraint while its storage is not low. The emulator's network is the
 *   harness's `SimulatedConnectivity` (D9 gap 2), so its changes call [sync]; the platform's
 *   broadcasts `DEVICE_STORAGE_LOW` and `DEVICE_STORAGE_OK` and every change of the app's work do
 *   too. When a constraint stops holding, a running work is stopped with the constraint's reason
 *   and runs again once the constraints hold.
 * - **The end of the process** (steps 58 to 61, 60, 209): the work that runs is stopped, also
 *   where it runs in the foreground, and the scheduler starts it again where its constraints
 *   hold; a force stop (step 254) holds the app's work until its next launch.
 *
 * Every member runs on the main thread.
 */
class AppJobs(
    private val main: LocalDevice.MainThread,
    private val app: () -> Context,
    /** The world's network online and storage not low, as the scheduler reads them. */
    private val world: () -> Pair<Boolean, Boolean>
) {
    private var attached: Attached? = null
    private var forced: Pair<Boolean, Boolean>? = null

    private val met = HashSet<UUID>()
    private val stopping = HashSet<UUID>()
    private val due = HashSet<UUID>()
    private var held = false

    /** Constraints that a step states, which hold from now on in place of [world]'s. */
    fun constraints(network: Boolean, storageNotLow: Boolean) {
        forced = network to storageNotLow
        sync()
    }

    /** The app's background work that runs now, by its tags. */
    fun running(): List<String> = main.run {
        works().filter { it.state == WorkInfo.State.RUNNING }.flatMap { it.tags.sorted() }
    }

    /** The app is launched: the scheduler is attached, and work that a force stop held may start. */
    fun launched() = main.run {
        attach()
        held = false
        syncNow()
    }

    /** The process has ended: by the platform, or by a force stop when [forced]. */
    fun processEnded(forced: Boolean) = main.run {
        val a = attached ?: return@run
        if (forced) held = true
        for (info in works()) {
            if (info.state != WorkInfo.State.RUNNING) continue
            stopping.add(info.id)
            stop(a, info.id, if (forced) WorkInfo.STOP_REASON_USER else WorkInfo.STOP_REASON_UNKNOWN)
        }
    }

    /** The scenario has ended: the observers go. */
    fun finish() = main.run {
        val a = attached
        attached = null
        a?.detach()
        met.clear()
        stopping.clear()
        due.clear()
        held = false
        forced = null
    }

    /** Gives each work the scheduler's verdict now (from any thread). */
    fun sync() = main.run { syncNow() }

    private fun syncNow() {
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

    private fun allowed(c: Constraints): Boolean {
        val (network, storage) = conditions()
        return (c.requiredNetworkType == NetworkType.NOT_REQUIRED || network) && (!c.requiresStorageNotLow() || storage)
    }

    private fun executed(id: UUID) {
        Handler(Looper.getMainLooper()).post {
            if (stopping.remove(id)) {
                due.add(id)
                syncNow()
            }
        }
    }

    private fun conditions(): Pair<Boolean, Boolean> = forced ?: world()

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
     * a foreground work too, which changes nothing for a work that its scheduler has stopped (as
     * the JVM's `JvmJobs` does).
     */
    private fun stop(a: Attached, id: UUID, reason: Int) {
        try {
            a.driver.stopRunningWorkWithReason(id, reason)
        } catch (_: IllegalStateException) {
            stopping.remove(id)
            return
        }
        val generation = works().firstOrNull { it.id == id }?.generation ?: 0
        WorkManagerImpl.getInstance(app()).stopForegroundWork(WorkGenerationalId(id.toString(), generation), reason)
    }

    private fun works(): List<WorkInfo> = attached?.live?.value ?: emptyList()

    private fun attach() {
        if (attached != null) return
        if (!WorkManager.isInitialized()) return
        attached = Attached(app(), this).also { it.attach() }
    }

    private fun Constraints.requiresAnything(): Boolean = requiredNetworkType != NetworkType.NOT_REQUIRED || requiresStorageNotLow()

    /** The platform's storage signals and WorkManager's test driver, while the scenario runs. */
    private class Attached(private val context: Context, private val jobs: AppJobs) {
        val driver: TestDriver =
            WorkManagerTestInitHelper.getTestDriver(context)
                ?: throw IllegalStateException("WorkManager is not in its test mode")

        val live: LiveData<List<WorkInfo>> =
            WorkManager.getInstance(context).getWorkInfosLiveData(
                WorkQuery.fromStates(WorkInfo.State.ENQUEUED, WorkInfo.State.RUNNING, WorkInfo.State.BLOCKED)
            )

        private val observer = Observer<List<WorkInfo>> { jobs.syncNow() }
        private val storage =
            object : BroadcastReceiver() {
                override fun onReceive(context: Context, intent: Intent) = jobs.syncNow()
            }
        private val processor = WorkManagerImpl.getInstance(context).processor
        private val executions = ExecutionListener { id, _ -> jobs.executed(UUID.fromString(id.workSpecId)) }

        fun attach() {
            live.observeForever(observer)
            @Suppress("DEPRECATION")
            val filter = IntentFilter(Intent.ACTION_DEVICE_STORAGE_LOW).apply { addAction(Intent.ACTION_DEVICE_STORAGE_OK) }
            context.registerReceiver(storage, filter, Context.RECEIVER_NOT_EXPORTED)
            processor.addExecutionListener(executions)
        }

        fun detach() {
            live.removeObserver(observer)
            try {
                context.unregisterReceiver(storage)
            } catch (_: IllegalArgumentException) {
            }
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
