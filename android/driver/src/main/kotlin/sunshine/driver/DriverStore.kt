package sunshine.driver

import android.content.Context
import android.os.Bundle
import android.os.IBinder
import sunshine.harness.remote.Rpc
import sunshine.harness.remote.StoreMethods
import sunshine.harness.run.StepFailed

/**
 * The app's private files while no process of the app runs (change emulator-driver, O6, R9),
 * through the agent build's `StoreProvider` in the app's process `:store`, which the platform
 * starts for the first call. The main process is not started. [end] ends the `:store` process:
 * before each launch of the app and at the scenario's end, so that no second process of the app
 * runs beside the one the scenario starts.
 *
 * It starts only once no location grant "only this time" is held (L9, [beforeStart]): it runs under
 * the app's uid, and the platform takes such a grant back only once no process of the uid runs.
 *
 * The driver holds the Binder that the provider answers, through an unstable client: a client
 * that holds a provider stably is ended by the platform when the provider's process ends.
 */
class DriverStore(
    private val context: Context,
    private val beforeStart: () -> Unit,
    private val stopped: () -> Boolean,
    private val stopAgain: () -> Unit
) : Rpc.Endpoint {
    @Volatile private var store: IBinder? = null

    /** The package was stopped when `:store` started, whose start cleared that (P7); [end] stops it again. */
    @Volatile private var wasStopped = false

    override fun call(method: String, args: Bundle): Bundle = Rpc.over(connect()).call(method, args)

    private fun connect(): IBinder {
        store?.takeIf { it.pingBinder() }?.let { return it }
        // L9: the call starts `:store`; [beforeStart] waits until no grant "only this time" is held.
        beforeStart()
        wasStopped = wasStopped || stopped()
        val client = context.contentResolver.acquireUnstableContentProviderClient(StoreMethods.AUTHORITY)
            ?: throw StepFailed("the app's store (${StoreMethods.AUTHORITY}) could not be reached: is the agent build installed?")
        val answer =
            try {
                client.call(StoreMethods.CONNECT, null, null)
            } finally {
                client.close()
            }
        val binder = answer?.getBinder(StoreMethods.BINDER) ?: throw IllegalStateException("the app's store answered no Binder")
        store = binder
        return binder
    }

    /**
     * Before a scenario's setup (stage 4, L6): every component of the app back to its manifest's
     * state, as after a fresh install ([StoreMethods.RESET_COMPONENTS]); then `:store` ends.
     * Answers the components it changed.
     */
    fun resetComponents(): List<String> {
        val changed = call(StoreMethods.RESET_COMPONENTS, Bundle()).getStringArrayList(StoreMethods.CHANGED)!!
        end()
        return changed
    }

    /**
     * Ends the process `:store` if it runs, and waits until it has ended. A package that was stopped
     * before (a force stop, step 254, or the fresh install's state) is stopped again: the start of
     * `:store`'s provider cleared it (P7, run 50695564898), which no step of the scenario did. With
     * no process of the app, `am force-stop` writes no exit record; the force stop before had
     * already cancelled the app's jobs and alarms.
     */
    fun end() {
        val binder = store ?: return
        store = null
        try {
            exit(binder)
        } finally {
            if (wasStopped) {
                wasStopped = false
                stopAgain()
            }
        }
    }

    private fun exit(binder: IBinder) {
        // `isBinderAlive` learns of a death only through a death link; a ping asks the process itself.
        if (!binder.pingBinder()) return
        try {
            Rpc.call(binder, StoreMethods.EXIT)
        } catch (_: Rpc.Ended) {
            return
        }
        val until = System.nanoTime() + END_MS * 1_000_000
        while (binder.pingBinder()) {
            if (System.nanoTime() - until > 0) throw IllegalStateException("the app's process :store did not end within ${END_MS / 1000} s")
            Thread.sleep(POLL_MS)
        }
    }

    private companion object {
        const val END_MS = 5_000L
        const val POLL_MS = 10L
    }
}
