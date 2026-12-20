package sunshine.driver

import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.util.Log
import sunshine.app.platform.Cancellable
import sunshine.emulator.OnDevice
import sunshine.harness.device.Device
import sunshine.harness.device.JobDump
import sunshine.harness.remote.Rpc
import sunshine.harness.remote.SideMethods
import sunshine.harness.run.StepFailed
import sunshine.harness.world.StorageCondition

/**
 * The platform's job scheduler from the driver (`Device.Jobs`; change emulator-driver, stage 4, L6).
 * The app's real WorkManager schedules its work as a job of the platform. The device is in airplane
 * mode, so the platform never starts that job by itself (it needs a network): the driver is the
 * scheduler's clock. While the driver runs the app's work in an online world, the device's own
 * network is on ([DriverDevice.realNetwork]): WorkManager tracks a foreground worker's network
 * constraint itself through the platform's `ConnectivityManager` and would stop it (reason 7,
 * `STOP_REASON_CONSTRAINT_CONNECTIVITY`) 1 s after it learns of none. It is off again once no work
 * is owed or runs, or the world's network ends, which stops the work as on a real device. The agent reports each change of the app's work over the seam ([reported]):
 * whether work is owed and what runs; the record outlives the app's process, as the platform's job
 * does. At each round of idle ([round]):
 *
 * - work is owed, none runs and the world's conditions hold (the radio online, storage not low):
 *   `cmd jobscheduler run -f` on the app's job, whose id is read from `dumpsys jobscheduler` each
 *   time (the platform gives the job a new id after a process end or a stop). The platform starts a
 *   process for it if none runs, which the process expects. Until the work runs (at most
 *   [FORCED_MS]), idle counts it as work in progress.
 * - work runs and a condition stopped holding: `cmd jobscheduler timeout`, as the platform stops a
 *   job whose constraints end; WorkManager owes it again.
 * - no job of the app is registered (after a force stop, step 254): nothing; WorkManager schedules
 *   it again at the app's next start.
 *
 * On API 34 and later WorkManager's jobs are in the namespace [NAMESPACE]. Step 213 has the
 * in-process run's two ways: the injected refusal (the default) in the agent, or `appops set
 * com.sunshine.app START_FOREGROUND ignore` in the driver's shell (`sunshine.foregroundRefusal=appops`),
 * restored at the scenario's end.
 */
class DriverJobs(private val device: DriverDevice) : Device.Jobs {
    /** The app op was changed by step 213 and is restored at the scenario's end. */
    private var appOpChanged = false

    /** Whether the app's WorkManager owes work, as the agent last reported it. */
    @Volatile private var owed = false

    /** When the owed work is due in S (its backoff or initial delay on WorkManager's clock, which is S), as the agent last reported it. */
    @Volatile private var dueMs = Long.MAX_VALUE

    /** The timer of S at [dueMs], so that an advance stops there and idle's round starts the work at its time. */
    private var dueTimer: Cancellable? = null

    /** The tags of the work that runs, as the agent last reported it; none without a process. */
    @Volatile private var running: List<String> = emptyList()

    /** When the driver last started the app's job (`SystemClock.elapsedRealtime`) and the work has not yet run; null otherwise. */
    @Volatile private var forcedAt: Long? = null

    /** When the driver last stopped the app's job and the work still runs; null otherwise. */
    @Volatile private var stoppedAt: Long? = null

    /** A start that did not lead to the work running: not tried again until the agent reports a change. */
    @Volatile private var gaveUp = false

    private fun call(method: String, args: Bundle = Bundle()): Bundle {
        val agent = device.process.agent?.takeIf { device.process.running }
            ?: throw StepFailed("the app's scheduler is reached from the driver only while the app runs ($method)")
        return Rpc.call(agent, method, args)
    }

    /** The agent's report (`world.work`): the app's work changed. */
    fun reported(owed: Boolean, running: List<String>, dueMs: Long) {
        this.owed = owed
        this.dueMs = dueMs
        this.running = running
        gaveUp = false
        if (running.isNotEmpty()) forcedAt = null else stoppedAt = null
        // A start before the work's time: WorkManager deferred it to that time, and the start is over.
        if (owed && running.isEmpty() && dueMs > (device.world?.clock?.s?.nowMs() ?: Long.MIN_VALUE)) forcedAt = null
        timeDue(if (owed) dueMs else Long.MAX_VALUE)
    }

    /**
     * An advance of S passes the work's due time only by stopping at it (STEPS.md 5.4): the platform
     * would start the job at that instant, so a timer of S marks it, and the wait for idle there
     * starts the job ([round]).
     */
    @Synchronized
    private fun timeDue(atMs: Long) {
        dueTimer?.cancel()
        dueTimer = null
        if (atMs == Long.MAX_VALUE) return
        val clock = (device.world ?: return).clock.s
        val delay = atMs - clock.nowMs()
        if (delay > 0) dueTimer = clock.schedule(delay, "the app's background work is due") {}
    }

    /**
     * The app's process ended: nothing of it runs; the platform keeps the job, so the work stays owed,
     * and work that the end cut is owed again. Its next time (its backoff) is in the app's WorkManager, which no
     * process reads now: the next round starts the job, and WorkManager either runs the work or defers
     * it to its time and reports that time ([reported]). The platform may start the cut job again by
     * itself first, while the device's network is still on (seen on API 37): that start is expected.
     */
    fun processEnded() {
        if (running.isNotEmpty()) {
            owed = true
            dueMs = Long.MIN_VALUE
            device.process.expectStart(SERVICE_START)
        }
        running = emptyList()
        stoppedAt = null
        // The end changed the app's work: an earlier start that did not lead to a run no longer holds it back.
        forcedAt = null
        gaveUp = false
    }

    /** The world's conditions of the app's work: a network, storage not low. */
    private fun conditionsHold(): Boolean {
        val world = device.world ?: return false
        return device.radio.online && world.storage.condition != StorageCondition.LOW
    }

    /** One round of idle (`Device.AppProcess.scheduleRound`): what the platform still has to do, or null. */
    fun round(): String? {
        val now = SystemClock.elapsedRealtime()
        forcedAt?.let { at ->
            if (now - at < FORCED_MS) return "the platform's job of the app's background work was started and does not run yet"
            Log.w(TAG, "the app's job did not run within $FORCED_MS ms of its start; not started again until the app's work changes")
            forcedAt = null
            gaveUp = true
        }
        stoppedAt?.let { at ->
            if (now - at < FORCED_MS) return "the platform's job of the app's background work was stopped and still runs"
            Log.w(TAG, "the app's work still runs $FORCED_MS ms after its job was stopped")
            stoppedAt = null
        }
        val holds = conditionsHold()
        if (!holds || (!owed && running.isEmpty())) device.realNetwork(false)
        if (running.isNotEmpty() && !holds) {
            val id = jobId() ?: return null
            jobscheduler("timeout", id)
            stoppedAt = now
            return "the platform's job of the app's background work was stopped and still runs"
        }
        // WorkManager runs owed work only from its due time on (`WorkerWrapper`: "being executed
        // before schedule"), on its clock, which is S: a backoff after a run that the process's end
        // cut, or an initial delay. Until S reaches it, the platform would not run the job either.
        val due = (device.world ?: return null).clock.s.nowMs() >= dueMs
        if (owed && running.isEmpty() && holds && due && !gaveUp) {
            val id = jobId() ?: return null
            // Marked before the start, not after it: the app's greedy scheduler may run the work in its
            // process while the network comes up, and the agent's report of that run ([reported])
            // clears the mark; set after it, the mark would outlive the run and hold idle, and with it
            // S and the world's answers to the work, for FORCED_MS.
            forcedAt = now
            if (!device.process.running) device.process.expectStart(SERVICE_START)
            device.realNetwork(true)
            if (running.isNotEmpty()) return null
            jobscheduler("run", "-f", id)
            return forcedAt?.let { "the platform's job of the app's background work was started and does not run yet" }
        }
        return null
    }

    private fun jobscheduler(vararg args: String) {
        val namespace = if (Build.VERSION.SDK_INT >= 34) listOf("-n", NAMESPACE) else emptyList()
        val command = listOf("cmd", "jobscheduler", args[0]) + args.drop(1).dropLast(1) + namespace + listOf(WorldProvider.APP, args.last())
        val out = device.shell.run(*command.toTypedArray())
        Log.i(TAG, "${command.joinToString(" ")}: ${out.toString().trim()}")
    }

    /** The id of the app's job that WorkManager registered, from `dumpsys jobscheduler`; null when none is. */
    private fun jobId(): String? = JobDump.jobId(device.shell.run("dumpsys", "jobscheduler", WorldProvider.APP).out, uid())

    private var uidCache: Int? = null

    private fun uid(): Int = uidCache ?: OnDevice.appContext.packageManager.getPackageUid(WorldProvider.APP, 0).also { uidCache = it }

    override fun constraints(network: Boolean, storageNotLow: Boolean): Unit =
        throw StepFailed("the driver's scheduler follows the world's network and storage; no step states the constraints")

    override fun refuseForeground() {
        when (val way = OnDevice.arg("foregroundRefusal") ?: INJECTED) {
            APPOPS -> {
                val out = device.shell.run("appops", "set", WorldProvider.APP, "START_FOREGROUND", "ignore")
                appOpChanged = true
                val mode = device.shell.run("appops", "get", WorldProvider.APP, "START_FOREGROUND").out
                if (!mode.contains("ignore")) {
                    throw StepFailed(
                        "the platform did not take the refusal of the app's foreground jobs: `appops set ${WorldProvider.APP} " +
                            "START_FOREGROUND ignore` answered `${out.toString().trim()}`, and the op reads `${mode.trim()}`"
                    )
                }
            }

            INJECTED -> call(SideMethods.JOBS_REFUSE_FOREGROUND)

            else -> throw StepFailed("sunshine.foregroundRefusal is `$way`: it is $INJECTED (the default) or $APPOPS")
        }
    }

    override fun running(): List<String> =
        if (device.process.running) call(SideMethods.JOBS_RUNNING).getStringArrayList(SideMethods.VALUE)!! else emptyList()

    /** Step 38 (`DriverFiles.low`): the app's process listens for the storage monitor's broadcast [action]. */
    fun listenStorage(action: String) {
        call(SideMethods.JOBS_STORAGE_LISTEN, Bundle().apply { putString(SideMethods.ACTION, action) })
    }

    /** Waits up to [ms] real ms until the app's process has heard it. Whether it came. */
    fun storageHeard(ms: Long): Boolean =
        call(SideMethods.JOBS_STORAGE_HEARD, Bundle().apply { putLong(SideMethods.VALUE, ms) }).getBoolean(SideMethods.VALUE)

    /** The scenario has ended: the app op is restored, and the record of the app's work goes. */
    fun finish() {
        owed = false
        dueMs = Long.MAX_VALUE
        timeDue(Long.MAX_VALUE)
        running = emptyList()
        forcedAt = null
        stoppedAt = null
        gaveUp = false
        if (!appOpChanged) return
        appOpChanged = false
        device.shell.run("appops", "set", WorldProvider.APP, "START_FOREGROUND", "default")
    }

    companion object {
        private const val TAG = "DriverJobs"
        private const val APPOPS = "appops"
        private const val INJECTED = "injected"

        /** The hosting type of a process that the platform starts for a job (`am_proc_start`: `service`, `bound-service`). */
        const val SERVICE_START = "service"

        /** WorkManager's namespace of its jobs on API 34 and later. */
        const val NAMESPACE = "androidx.work.systemjobscheduler"

        /** How long a started job may take to run its work, or a stopped one to stop it, in real ms. */
        const val FORCED_MS = 10_000L
    }
}
