package sunshine.agent

import android.content.Context
import android.os.Bundle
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
 * (R8), and each change syncs the scheduler. Storage is never low: the driver's `Device.Files` is
 * not yet there. The driver answers step 213 with [refuseForeground], the in-process run's
 * injected refusal (`EmuApplication`); its `appops` way runs in the driver's shell.
 *
 * A process that ends ends with its scheduler: the next process's attaches at its platform's
 * start ([launched]), and the platform's restart of the process for its work (steps 58 to 61) is
 * not modelled yet.
 */
class AgentJobs(main: LocalDevice.MainThread, app: Context, private val network: () -> SimulatedConnectivity?) : Rpc.Handler {
    private val scheduler = AppJobs(main, { app }) {
        checkNotNull(network()) { "the app's scheduler reads the network before the app's platform exists" }.online() to true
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
            else -> throw IllegalArgumentException("the agent's scheduler has no method $method")
        }
        return out
    }
}
