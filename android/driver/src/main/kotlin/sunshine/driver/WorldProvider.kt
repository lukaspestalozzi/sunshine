package sunshine.driver

import android.content.ContentProvider
import android.content.ContentValues
import android.net.Uri
import android.os.Binder
import android.os.Bundle
import android.os.IBinder
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import sunshine.harness.remote.Rpc

/**
 * Where the agent build of the app attaches (change emulator-driver, design D3): `call("attach")`
 * with the agent's Binder; the answer is the world's. Only the app's own uid may attach. It runs
 * in the driver's process, which is the instrumentation's (self-instrumenting).
 */
class WorldProvider : ContentProvider() {
    override fun call(method: String, arg: String?, extras: Bundle?): Bundle {
        check(method == "attach") { "the driver's provider has no method $method" }
        checkCaller()
        val agent = extras?.getBinder("agent") ?: throw IllegalArgumentException("attach needs the agent's Binder")
        attached.offer(agent)
        return Bundle().apply { putBinder("world", world) }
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

        /** The world's side (stage 1: only `ping`). */
        val world = Rpc.Server { method, _ ->
            when (method) {
                "ping" -> Bundle().apply { putString("pong", "driver") }
                else -> throw IllegalArgumentException("the world has no method $method")
            }
        }

        /** Forgets earlier attaches. */
        fun reset() = attached.clear()

        /** The next agent that attaches, within [ms]; null when none does. */
        fun awaitAgent(ms: Long): IBinder? = attached.poll(ms, TimeUnit.MILLISECONDS)
    }
}
