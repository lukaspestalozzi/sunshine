package sunshine.emulator.device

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
import sunshine.emulator.EmuApplication
import sunshine.emulator.OnDevice
import sunshine.harness.device.Device
import sunshine.harness.run.StepFailed
import sunshine.harness.world.StorageCondition
import sunshine.harness.world.World

/**
 * The job scheduler on the emulator (design D5.2, D6.2; STEPS.md 4.8): WorkManager in its test
 * mode (`HarnessPlatform` initialises it), whose `TestDriver` this part drives as the platform's
 * scheduler would, as the JVM's `JvmJobs` does.
 *
 * - **Constraints.** A work's network constraint holds while the world's network is online; its
 *   storage-not-low constraint while the world's storage is not low. The emulator's network is the
 *   harness's `SimulatedConnectivity` (D9 gap 2), so [EmuRadio] and [EmuFiles] call [sync] after
 *   each change; the platform's broadcasts `DEVICE_STORAGE_LOW` and `DEVICE_STORAGE_OK` and every
 *   change of the app's work do too. When a constraint stops holding, a running work is stopped
 *   with the constraint's reason and runs again once the constraints hold.
 * - **The end of the process** (steps 58 to 61, 60, 209): the work that runs is stopped, also
 *   where it runs in the foreground, and the scheduler starts it again where its constraints
 *   hold; a force stop (step 254) holds the app's work until its next launch.
 * - **A refused foreground job** (step 213, risk R6): by default R6's fall-back, documented as a
 *   model: [EmuApplication] fails the app's `startForegroundService` with
 *   `ForegroundServiceStartNotAllowedException`, as Android 12 and newer fail it for an app in the
 *   background and Android 15 once the app's daily time for data-sync jobs is used up, so that
 *   the start fails as the platform fails it (STEPS.md row 213). The platform's own switch,
 *   `appops set com.sunshine.app START_FOREGROUND ignore` (undone at the scenario's end), is
 *   kept for the instrumentation's argument `sunshine.foregroundRefusal=appops`: rounds 8 to 10
 *   showed that it is no failed start. The platform ignored `startForeground` silently
 *   (`Service.startForeground() not allowed due to app op`), WorkManager's `setForeground`
 *   succeeded, and 0.2 s later the platform listed the ignored job's notification (self-test
 *   213 "no notification of it is shown").
 *
 * WorkManager lives as long as the instrumented process: it outlives a modelled process end, as the
 * platform's scheduler does. Every member runs on the main thread.
 */
class EmuJobs(private val device: EmuDevice) : Device.Jobs {
    private var attached: Attached? = null
    private var forced: Pair<Boolean, Boolean>? = null

    private val met = HashSet<UUID>()
    private val stopping = HashSet<UUID>()
    private val due = HashSet<UUID>()
    private var held = false

    /** The app op was changed by step 213 and is restored at the scenario's end. */
    private var appOpChanged = false

    private val app: Context get() = device.process.app

    override fun constraints(network: Boolean, storageNotLow: Boolean) {
        forced = network to storageNotLow
        sync()
    }

    override fun refuseForeground() {
        when (val way = OnDevice.arg("foregroundRefusal") ?: INJECTED) {
            APPOPS -> {
                val out = device.shell.run("appops", "set", app.packageName, "START_FOREGROUND", "ignore")
                appOpChanged = true
                val mode = device.shell.run("appops", "get", app.packageName, "START_FOREGROUND").out
                if (!mode.contains("ignore")) {
                    throw StepFailed(
                        "the platform did not take the refusal of the app's foreground jobs: `appops set ${app.packageName} " +
                            "START_FOREGROUND ignore` answered `${out.toString().trim()}`, and the op reads `${mode.trim()}`"
                    )
                }
            }

            INJECTED -> EmuApplication.refuseForeground = true

            else -> throw StepFailed("sunshine.foregroundRefusal is `$way`: it is $INJECTED (the default) or $APPOPS")
        }
    }

    override fun running(): List<String> = device.main.run {
        works().filter { it.state == WorkInfo.State.RUNNING }.flatMap { it.tags.sorted() }
    }

    /** The app is launched: the scheduler is attached, and work that a force stop held may start. */
    fun launched() = device.main.run {
        attach()
        held = false
        syncNow()
    }

    /** The process has ended: by the platform, or by a force stop when [forced]. */
    fun processEnded(forced: Boolean) = device.main.run {
        val a = attached ?: return@run
        if (forced) held = true
        for (info in works()) {
            if (info.state != WorkInfo.State.RUNNING) continue
            stopping.add(info.id)
            stop(a, info.id, if (forced) WorkInfo.STOP_REASON_USER else WorkInfo.STOP_REASON_UNKNOWN)
        }
    }

    /**
     * Why a real end cannot carry the app's background work (change `emulator-real-ends`), or null:
     * WorkManager's test mode keeps it in this process, which ends.
     */
    fun carryProblem(): String? {
        if (EmuApplication.refuseForeground || appOpChanged ||
            forced != null
        ) {
            return "a refusal of foreground jobs or a forced condition of the scheduler"
        }
        if (attached == null) return null
        val open = WorkManager.getInstance(app)
            .getWorkInfos(WorkQuery.fromStates(WorkInfo.State.ENQUEUED, WorkInfo.State.RUNNING, WorkInfo.State.BLOCKED))
            .get(JOBS_MS, java.util.concurrent.TimeUnit.MILLISECONDS)
        return if (open.isEmpty()) null else "background work of the app (${open.size} not finished)"
    }

    /** The scenario has ended: the observers go and the app op is restored. */
    fun finish() {
        try {
            device.main.run {
                val a = attached
                attached = null
                a?.detach()
                met.clear()
                stopping.clear()
                due.clear()
                held = false
                forced = null
            }
        } finally {
            EmuApplication.refuseForeground = false
            if (appOpChanged) {
                appOpChanged = false
                device.shell.run("appops", "set", app.packageName, "START_FOREGROUND", "default")
            }
        }
    }

    /** Gives each work the scheduler's verdict now (from any thread). */
    fun sync() = device.main.run { syncNow() }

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
        WorkManagerImpl.getInstance(app).stopForegroundWork(WorkGenerationalId(id.toString(), generation), reason)
    }

    private fun works(): List<WorkInfo> = attached?.live?.value ?: emptyList()

    private fun attach() {
        if (attached != null) return
        if (!WorkManager.isInitialized()) return
        attached = Attached(app, this).also { it.attach() }
    }

    private fun Constraints.requiresAnything(): Boolean = requiredNetworkType != NetworkType.NOT_REQUIRED || requiresStorageNotLow()

    /** The platform's storage signals and WorkManager's test driver, while the scenario runs. */
    private class Attached(private val context: Context, private val jobs: EmuJobs) {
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

    companion object {
        /** The ways of step 213 (`sunshine.foregroundRefusal`). */
        const val APPOPS = "appops"
        const val INJECTED = "injected"

        /** How long a real end waits for WorkManager's list of the app's work. */
        const val JOBS_MS = 5_000L
    }
}
