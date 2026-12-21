package sunshine.driver

import android.content.ContentProvider
import android.content.ContentValues
import android.content.Context
import android.net.Uri
import android.os.Binder
import android.os.Bundle
import android.os.IBinder
import android.os.SystemClock
import java.io.File
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicInteger
import sunshine.harness.remote.Rpc
import sunshine.harness.remote.StartState

/**
 * Where the agent build of the app attaches (change emulator-driver, design D3, O7):
 * `call("attach")` with the agent's Binder. While a [Run] is in progress the answer is the world's
 * Binder with the start state; otherwise it is "no run" at once, and the app's process ends. Only
 * the app's own uid may attach. It runs in the driver's process, which is the instrumentation's
 * (self-instrumenting); a call starts that process when it is not running.
 */
class WorldProvider : ContentProvider() {
    /** A run in progress: it answers the attach of each process of the app with the world and the start state. */
    fun interface Run {
        fun attach(agent: IBinder, number: Int): StartState.Answer.Run
    }

    override fun call(method: String, arg: String?, extras: Bundle?): Bundle {
        check(method == "attach") { "the driver's provider has no method $method" }
        checkCaller()
        val agent = extras?.getBinder("agent") ?: throw IllegalArgumentException("attach needs the agent's Binder")
        val current = run
        if (current == null) {
            // Stage 5, L12: a phase ended with a restart of the device and the next has not yet begun.
            if (checkpoint(context!!).exists()) return StartState.write(StartState.Answer.Resuming)
            noRuns.offer(SystemClock.elapsedRealtime())
            return StartState.write(StartState.Answer.NoRun)
        }
        val answer = current.attach(agent, attaches.incrementAndGet())
        attached.offer(agent)
        return StartState.write(answer)
    }

    private fun checkCaller() {
        val uid = Binder.getCallingUid()
        val app = context!!.packageManager.getPackageUid(APP, 0)
        check(uid == app) { "only $APP may attach; the caller's uid is $uid" }
    }

    override fun onCreate(): Boolean = true

    override fun query(
        uri: Uri,
        projection: Array<out String>?,
        selection: String?,
        selectionArgs: Array<out String>?,
        sortOrder: String?
    ) = null

    override fun getType(uri: Uri): String? = null

    override fun insert(uri: Uri, values: ContentValues?): Uri? = null

    override fun delete(uri: Uri, selection: String?, selectionArgs: Array<out String>?): Int = 0

    override fun update(uri: Uri, values: ContentValues?, selection: String?, selectionArgs: Array<out String>?): Int = 0

    companion object {
        const val APP = "com.sunshine.app"

        private val attached = LinkedBlockingQueue<IBinder>()
        private val noRuns = LinkedBlockingQueue<Long>()
        private val attaches = AtomicInteger()

        @Volatile private var run: Run? = null

        /** The checkpoint of a scenario's phase that ended with a restart of the device (stage 5, L12). */
        fun checkpoint(context: Context): File = File(context.filesDir, "checkpoint.json")

        /** A run begins: the app's processes attach to it from now on, numbered from 1. */
        fun begin(run: Run) {
            attached.clear()
            noRuns.clear()
            attaches.set(0)
            this.run = run
        }

        /** The run ends: a process that attaches from now on is told that no run is in progress. */
        fun end() {
            run = null
            attached.clear()
            noRuns.clear()
        }

        /** The next agent that attaches, within [ms]; null when none does. */
        fun awaitAgent(ms: Long): IBinder? = attached.poll(ms, TimeUnit.MILLISECONDS)

        /** When the next "no run" answer was given (`SystemClock.elapsedRealtime`), within [ms]; null when none was. */
        fun awaitNoRun(ms: Long): Long? = noRuns.poll(ms, TimeUnit.MILLISECONDS)
    }
}
