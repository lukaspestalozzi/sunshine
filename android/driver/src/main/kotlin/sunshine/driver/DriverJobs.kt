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
 * The app's real WorkManager schedules its work as a job of the platform. The device's own network
 * follows the world's ([DriverDevice.mirror], 5g N1): WorkManager tracks a foreground worker's
 * network constraint itself through the platform's `ConnectivityManager` and stops it (reason 7,
 * `STOP_REASON_CONSTRAINT_CONNECTIVITY`) once the world goes offline, as on a real device. The
 * agent reports each change of the app's work over the seam ([reported]): whether work is owed,
 * when it is due and what runs; the record outlives the app's process, as the platform's job does.
 * At each round of idle ([round]), by 5g.5's table:
 *
 * - work runs and a condition ended: the platform and WorkManager stop it by themselves; the round
 *   waits for the agent's report of the stop, at most [FORCED_MS], else the step fails by name.
 * - work is owed, due on S, and the conditions hold: while a process lives the platform or the
 *   app's in-process scheduler may start it by itself, for [BY_ITSELF_MS]; then `cmd jobscheduler
 *   run` on the app's job, whose id is read from `dumpsys jobscheduler` each time. That run is soft:
 *   the platform judges the network constraint and passes over the job's time, which is S's, and over
 *   low storage (`JobStatus.SOFT_OVERRIDE_CONSTRAINTS`), so [conditionsHold] judges the storage before it. Without a process the soft run comes at once, and
 *   the process it starts is expected. The work must run within [FORCED_MS], else the step fails and
 *   names the job's line of the dump; an answer of unmet constraints fails at once.
 * - no job of the app is registered (after a force stop, step 254): nothing; WorkManager schedules
 *   it again at the app's next start.
 *
 * On API 34 and later WorkManager's jobs are in the namespace [NAMESPACE]. Step 213 has the
 * two ways: the injected refusal (the default) in the agent, or `appops set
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

    /** Whether the app's work runs, as the agent last reported it (N7: a process with running work is not empty). */
    val workRuns: Boolean get() = running.isNotEmpty()

    /** Whether the app's WorkManager owes work or runs it, as the agent last reported it: a restart of the device keeps it owed (L12). */
    val owesWork: Boolean get() = owed || running.isNotEmpty()

    /** When the driver last started the app's job (`SystemClock.elapsedRealtime`) and the work has not yet run; null otherwise. */
    @Volatile private var startedAt: Long? = null

    /** When a round first found the work running while a condition had ended; null otherwise. */
    @Volatile private var stoppingSince: Long? = null

    /** When a round first found the work due with a process alive and not running; null otherwise. */
    @Volatile private var dueSince: Long? = null

    /** When the platform first refused the soft run for unmet constraints while the world is online; null otherwise. */
    @Volatile private var refusedSince: Long? = null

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
        dueSince = null
        refusedSince = null
        if (running.isNotEmpty()) startedAt = null else stoppingSince = null
        // A start before the work's time: WorkManager deferred it to that time, and the start is over.
        if (owed && running.isEmpty() && dueMs > (device.world?.clock?.s?.nowMs() ?: Long.MIN_VALUE)) startedAt = null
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
        stoppingSince = null
        dueSince = null
        refusedSince = null
        // The end changed the app's work: an earlier start is over with the process.
        startedAt = null
    }

    /** The world's conditions of the app's work: a network, storage not low. */
    private fun conditionsHold(): Boolean {
        val world = device.world ?: return false
        return device.radio.online && world.storage.condition != StorageCondition.LOW
    }

    /** One round of idle (`Device.AppProcess.scheduleRound`): what the platform still has to do, or null. */
    fun round(): String? {
        val now = SystemClock.elapsedRealtime()
        val world = device.world ?: return null
        val holds = conditionsHold()
        if (running.isNotEmpty() && !holds) {
            val since = stoppingSince ?: now.also { stoppingSince = it }
            if (now - since < FORCED_MS) return "the app's background work runs while ${ended()}; the platform stops it"
            throw StepFailed("the platform did not stop the app's work within ${FORCED_MS / 1000} s of ${ended()}: ${jobLine()}")
        }
        stoppingSince = null
        // WorkManager runs owed work only from its due time on (`WorkerWrapper`: "being executed
        // before schedule"), on its clock, which is S: a backoff after a run that the process's end
        // cut, or an initial delay. Until S reaches it, the platform would not run the job either.
        if (!owed || running.isNotEmpty() || !holds || world.clock.s.nowMs() < dueMs) {
            dueSince = null
            refusedSince = null
            return null
        }
        startedAt?.let { at ->
            if (now - at < FORCED_MS) return "the platform's job of the app's background work was started and does not run yet"
            throw StepFailed("the app's work did not run within ${FORCED_MS / 1000} s of the start of its job: ${jobLine()}")
        }
        if (device.process.running) {
            val since = dueSince ?: now.also { dueSince = it }
            if (now - since < BY_ITSELF_MS) return "the app's background work is due; the platform may start it by itself"
        }
        val id = jobId() ?: return null
        // Marked before the start, not after it: the app's in-process scheduler may run the work at
        // once, and the agent's report of that run ([reported]) clears the mark.
        // L7, L9: without a process, the run starts the main process: `:store` ends and a grant once is gone first.
        if (!device.process.running) device.process.beforeStart()
        startedAt = SystemClock.elapsedRealtime()
        val answer = jobscheduler("run", id)
        if (JobDump.runRefused(answer)) {
            // The job scheduler learns of a network that just validated a moment after the platform's
            // default network has it (API 31, run 50689940427): the soft run is tried again, for a while.
            startedAt = null
            val since = refusedSince ?: now.also { refusedSince = it }
            if (now - since < FORCED_MS) return "the platform's job scheduler does not count the device's network yet"
            throw StepFailed(
                "the platform does not count the device's network as usable ${FORCED_MS / 1000} s into an online world: " +
                    "`cmd jobscheduler run` answered `$answer`"
            )
        }
        refusedSince = null
        // After the answer, before the next round takes the arrival (arrivals wait for this thread, L2).
        if (!device.process.running) device.process.expectStart(SERVICE_START)
        return startedAt?.let { "the platform's job of the app's background work was started and does not run yet" }
    }

    /** The condition of the app's work that ended, for a failure's text. */
    private fun ended(): String = if (!device.radio.online) "the network's end" else "storage running low"

    /** The app's line of `dumpsys jobscheduler` (its job, or that it has none), for a failure's text. */
    private fun jobLine(): String = JobDump.jobLine(device.shell.run("dumpsys", "jobscheduler", WorldProvider.APP).out, uid())
        ?: "no job of ${WorldProvider.APP} in `dumpsys jobscheduler`"

    /** Runs `cmd jobscheduler <args>` on the app's job; its answer, trimmed. */
    private fun jobscheduler(vararg args: String): String {
        val namespace = if (Build.VERSION.SDK_INT >= 34) listOf("-n", NAMESPACE) else emptyList()
        val command = listOf("cmd", "jobscheduler", args[0]) + args.drop(1).dropLast(1) + namespace + listOf(WorldProvider.APP, args.last())
        val answer = device.shell.run(*command.toTypedArray()).toString().trim()
        Log.i(TAG, "${command.joinToString(" ")}: $answer")
        return answer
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
        startedAt = null
        stoppingSince = null
        dueSince = null
        refusedSince = null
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

        /** How long a started job may take to run its work, or work whose condition ended to stop, in real ms. */
        const val FORCED_MS = 10_000L

        /** How long owed, due work may take to start by itself while a process of the app lives, in real ms. */
        const val BY_ITSELF_MS = 2_000L
    }
}
