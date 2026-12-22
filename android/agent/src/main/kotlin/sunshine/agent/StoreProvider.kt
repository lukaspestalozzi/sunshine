package sunshine.agent

import android.content.ContentProvider
import android.content.ContentValues
import android.net.Uri
import android.os.Binder
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.Process
import sunshine.harness.remote.Rpc
import sunshine.harness.remote.StoreMethods

/**
 * The app's private files while the app's main process does not run (change emulator-driver, O6,
 * R9): a `GIVEN` that writes tiles or settings before the first launch, a `THEN` that reads them
 * after the process ended. The provider lives in the process `:store` of the agent build, which
 * the platform starts for the driver's call; its [AgentApplication] sees the process's name and
 * builds nothing of the app. The main process is not started, so the scenario's next launch is the
 * cold start it states. While the main process runs, its agent applies the operations instead.
 *
 * `call("connect")` answers a Binder that serves [StoreMethods.RUN] and [StoreMethods.EXIT] with
 * [Rpc]'s failures as data. The driver holds that Binder, not the provider: a client that holds a
 * provider of a process that ends is ended with it. [StoreMethods.EXIT] ends the process once its
 * answer is sent, so that no second process of the app lingers when the scenario goes on.
 */
class StoreProvider : ContentProvider() {
    private val server by lazy {
        Rpc.Server(
            StoreMethods.handler(context!!) {
                // After the answer has left: the Binder thread returns it first.
                Handler(Looper.getMainLooper()).postDelayed({ Process.killProcess(Process.myPid()) }, EXIT_DELAY_MS)
            }
        )
    }

    override fun call(method: String, arg: String?, extras: Bundle?): Bundle {
        check(method == StoreMethods.CONNECT) { "the store has no method $method" }
        checkCaller()
        return Bundle().apply { putBinder(StoreMethods.BINDER, server) }
    }

    private fun checkCaller() {
        val uid = Binder.getCallingUid()
        val driver = context!!.packageManager.getPackageUid(StoreMethods.DRIVER, 0)
        check(uid == driver) { "only ${StoreMethods.DRIVER} may use the app's store; the caller's uid is $uid" }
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

    private companion object {
        const val EXIT_DELAY_MS = 50L
    }
}
