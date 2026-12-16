package sunshine.jvm.device

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import androidx.lifecycle.LiveData
import androidx.lifecycle.Observer
import androidx.work.Constraints
import androidx.work.NetworkType
import androidx.work.WorkInfo
import androidx.work.WorkManager
import androidx.work.WorkQuery
import androidx.work.testing.TestDriver
import androidx.work.testing.WorkManagerTestInitHelper
import java.lang.reflect.InvocationHandler
import java.lang.reflect.InvocationTargetException
import java.lang.reflect.Proxy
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
 *   (`STOP_REASON_UNKNOWN`), and the scheduler starts it again at once where its constraints
 *   hold: the platform goes on with the work that it owes the app (ANDROID-3). The JVM cannot end
 *   the work's thread, so the stopped worker hears of its stop, which a killed process would not.
 * - **A force stop** (step 254): the work that runs is stopped (`STOP_REASON_USER`) and no work
 *   of the app starts until its next launch, when WorkManager reschedules it (as its
 *   `ForceStopRunnable` does): the scheduler's starts are held meanwhile.
 * - Delays (an initial delay, a backoff, a period) are not modelled: the test driver's own.
 *
 * WorkManager lives as long as the scenario's platform (`HarnessPlatform` initialises its test
 * mode once): it outlives a process end, as the platform's scheduler does.
 */
class JvmJobs(private val device: JvmDevice) : Device.Jobs {
    private var attached: Attached? = null
    private var forced: Pair<Boolean, Boolean>? = null
    private val met = HashSet<UUID>()
    private var held = false
    private val heldStarts = ArrayList<Array<Any?>>()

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

    /** The app is launched (JvmLifecycle): the scheduler is attached, and work that a force stop held starts. */
    fun launched() {
        attach()
        if (held) {
            held = false
            val starts = heldStarts.toList()
            heldStarts.clear()
            attached?.let { a -> starts.forEach { args -> a.forward(START_WORK, args) } }
        }
        sync()
    }

    /** The process has ended (JvmLifecycle): by the platform, or by a force stop when [forced]. */
    fun processEnded(forced: Boolean) {
        val a = attached ?: return
        if (forced) held = true
        for (info in works()) {
            if (info.state != WorkInfo.State.RUNNING) continue
            stop(a, info.id, if (forced) WorkInfo.STOP_REASON_USER else WorkInfo.STOP_REASON_UNKNOWN)
        }
    }

    /** The scenario has ended: the observers go. */
    fun finish() {
        val a = attached ?: return
        attached = null
        a.detach()
        met.clear()
        heldStarts.clear()
        held = false
        forced = null
    }

    /** Gives each constrained work the scheduler's verdict now. */
    fun sync() {
        val a = attached ?: return
        for (info in works()) {
            if (info.state != WorkInfo.State.ENQUEUED && info.state != WorkInfo.State.RUNNING) {
                met.remove(info.id)
                continue
            }
            if (!info.constraints.requiresAnything()) continue
            val ok = allowed(info.constraints)
            if (ok && info.id !in met) {
                met.add(info.id)
                a.driver.setAllConstraintsMet(info.id)
            } else if (!ok && info.id in met) {
                met.remove(info.id)
                a.unmet(info.id)
                if (info.state == WorkInfo.State.RUNNING) stop(a, info.id, reasonFor(info.constraints))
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

    private fun stop(a: Attached, id: UUID, reason: Int) {
        try {
            a.driver.stopRunningWorkWithReason(id, reason)
        } catch (_: IllegalStateException) {
            // It ended meanwhile.
        }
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
        val driver: TestDriver = WorkManagerTestInitHelper.getTestDriver(context)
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

        private val launcherField = driver.javaClass.getDeclaredField("launcher").also { it.isAccessible = true }
        private val launcher: Any = launcherField.get(driver)

        fun attach() {
            live.observeForever(observer)
            connectivity?.registerDefaultNetworkCallback(network)
            @Suppress("DEPRECATION")
            val filter = IntentFilter(Intent.ACTION_DEVICE_STORAGE_LOW).apply { addAction(Intent.ACTION_DEVICE_STORAGE_OK) }
            context.registerReceiver(storage, filter, Context.RECEIVER_NOT_EXPORTED)
            launcherField.set(driver, holdingLauncher())
        }

        fun detach() {
            live.removeObserver(observer)
            try {
                connectivity?.unregisterNetworkCallback(network)
            } catch (_: IllegalArgumentException) {
            }
            context.unregisterReceiver(storage)
            launcherField.set(driver, launcher)
        }

        /** The test driver's state of [id] without its met constraints. */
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

        /** Calls the scheduler's own launcher. */
        fun forward(method: java.lang.reflect.Method, args: Array<Any?>) {
            try {
                method.invoke(launcher, *args)
            } catch (e: InvocationTargetException) {
                throw e.targetException
            }
        }

        /** The scheduler's launcher, whose starts wait while a force stop holds the app's work. */
        private fun holdingLauncher(): Any {
            val face = Class.forName(WORK_LAUNCHER, true, launcher.javaClass.classLoader)
            val handler =
                InvocationHandler { proxy, method, args ->
                    val a = args ?: emptyArray()
                    when {
                        method.name == "startWork" && jobs.held -> {
                            val full = if (a.size == 1) arrayOf(a[0], null) else arrayOf(*a)
                            jobs.heldStarts.add(full)
                            null
                        }

                        method.name == "toString" && a.isEmpty() -> "JvmJobs' launcher over $launcher"

                        method.name == "hashCode" && a.isEmpty() -> System.identityHashCode(proxy)

                        method.name == "equals" && a.size == 1 -> proxy === a[0]

                        else -> forwardResult(method, a)
                    }
                }
            return Proxy.newProxyInstance(face.classLoader, arrayOf(face), handler)
        }

        private fun forwardResult(method: java.lang.reflect.Method, args: Array<Any?>): Any? = try {
            method.invoke(launcher, *args)
        } catch (e: InvocationTargetException) {
            throw e.targetException
        }
    }

    private companion object {
        const val WORK_LAUNCHER = "androidx.work.impl.WorkLauncher"

        /** `WorkLauncher.startWork(token, extras)`. */
        val START_WORK: java.lang.reflect.Method by lazy {
            Class.forName(WORK_LAUNCHER).methods.first { it.name == "startWork" && it.parameterCount == 2 }
        }
    }
}
