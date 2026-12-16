package sunshine.emulator.device

import android.app.Activity
import android.os.Bundle
import android.os.Parcel
import android.util.Log
import androidx.test.runner.lifecycle.ActivityLifecycleMonitorRegistry
import androidx.test.runner.lifecycle.Stage
import java.util.Collections
import java.util.WeakHashMap

/**
 * The activities of an ended process on the emulator (design D6.2, D9 gap 1): the platform cannot
 * end the app's process under instrumentation without ending the harness, so [EmuAppProcess] ends
 * it as a killed process ends, seen from the app:
 *
 * - its activity becomes a *ghost*: the platform finishes it, so that its window goes and its task
 *   ends, but none of the app's code runs for it any more. The runner ([sunshine.emulator.HarnessRunner])
 *   skips the ghost's `onPause`, `onStop`, `onSaveInstanceState` and `onDestroy`, and the activity's
 *   own lifecycle callbacks (AndroidX's `Lifecycle` among them) are dropped, as a killed process
 *   runs no callback. AndroidX Test's lifecycle monitor still hears of each stage, so that it never
 *   reports a ghost as resumed.
 * - the state that the platform holds for the task (saved at the activity's last stop) is kept
 *   here, parcelled and read back (spike S4), and the next creation of the app's activity gets it
 *   in place of none ([icicle]), as the platform restores a task whose process it ended.
 *
 * Only the main thread changes a ghost; [awaitGone] waits on another thread until the platform has
 * destroyed every ghost.
 */
object EmuGhosts {
    private const val TAG = "SunshineGhosts"

    /**
     * The classes whose creation the kept state is for: the app's activity, and the self-test's
     * stub that the runner makes of it (`HarnessRunner.newActivity`).
     */
    private val APP_ACTIVITIES = setOf("sunshine.app.ui.MainActivity", "sunshine.harness.stub.StubActivity")

    private val ghosts: MutableSet<Activity> = Collections.synchronizedSet(Collections.newSetFromMap(WeakHashMap()))

    /** The state that the next creation of the app's activity gets, or null. */
    @Volatile var restore: Bundle? = null

    /** A new scenario: nothing is kept from an earlier one. */
    fun reset() {
        restore = null
        ghosts.clear()
    }

    /** Makes [activity] a ghost and has the platform finish it; on the main thread. */
    fun haunt(activity: Activity) {
        ghosts.add(activity)
        dropCallbacks(activity)
        if (!activity.isFinishing) activity.finish()
    }

    fun isGhost(activity: Activity): Boolean = activity in ghosts

    /** True while a ghost waits for the platform to destroy it. */
    fun pending(): Boolean = synchronized(ghosts) { ghosts.any { !it.isDestroyedByPlatform() } }

    /**
     * Called by the runner in place of a lifecycle call of the platform: true when [activity] is a
     * ghost, whose call is skipped (the monitor hears of [stage] all the same); false when the call
     * runs as usual.
     */
    fun skip(activity: Activity, stage: Stage?): Boolean {
        if (!isGhost(activity)) return false
        markCalled(activity)
        if (stage != null) signal(stage, activity)
        if (stage == Stage.DESTROYED) {
            destroyed.add(activity)
            ghosts.remove(activity)
        }
        return true
    }

    /**
     * The saved state for the creation of [activity]: the platform's own when it gives one, else
     * the state kept across the end of the process, once, for the app's activity.
     */
    fun icicle(activity: Activity, icicle: Bundle?): Bundle? {
        if (icicle != null || activity.javaClass.name !in APP_ACTIVITIES) return icicle
        val kept = restore ?: return null
        restore = null
        kept.classLoader = activity.classLoader
        return kept
    }

    /** Waits on the calling thread, at most [limitMs], until the platform has destroyed every ghost; false when one is left. */
    fun awaitGone(limitMs: Long = GONE_MS): Boolean {
        val until = System.nanoTime() + limitMs * 1_000_000
        while (pending()) {
            if (System.nanoTime() - until > 0) {
                Log.w(TAG, "a finished activity of the ended process was not destroyed within ${limitMs / 1000} s")
                return false
            }
            Thread.sleep(POLL_MS)
        }
        return true
    }

    /** [state] as the platform keeps it across the end of a process: written to a parcel and read back. */
    fun parcelled(state: Bundle, loader: ClassLoader): Bundle {
        val parcel = Parcel.obtain()
        try {
            parcel.writeBundle(state)
            parcel.setDataPosition(0)
            return parcel.readBundle(loader) ?: Bundle()
        } finally {
            parcel.recycle()
        }
    }

    private val destroyed: MutableSet<Activity> = Collections.synchronizedSet(Collections.newSetFromMap(WeakHashMap()))

    private fun Activity.isDestroyedByPlatform(): Boolean = this in destroyed

    /** The activity's own lifecycle callbacks (AndroidX's `Lifecycle`, `ReportFragment`) hear nothing more. */
    private fun dropCallbacks(activity: Activity) {
        try {
            val field = Activity::class.java.getDeclaredField("mActivityLifecycleCallbacks").also { it.isAccessible = true }
            val list = field.get(activity) as? MutableList<*> ?: return
            synchronized(list) { list.clear() }
        } catch (e: Throwable) {
            Log.w(TAG, "the lifecycle callbacks of the ended activity could not be dropped: $e")
        }
    }

    /** The platform checks after each lifecycle call that the activity called its super method. */
    private fun markCalled(activity: Activity) {
        try {
            Activity::class.java.getDeclaredField("mCalled").also { it.isAccessible = true }.setBoolean(activity, true)
        } catch (e: Throwable) {
            Log.w(TAG, "Activity.mCalled could not be set: $e")
        }
    }

    /** Tells AndroidX Test's lifecycle monitor of the ghost's stage (it would otherwise keep it as resumed). */
    private fun signal(stage: Stage, activity: Activity) {
        try {
            val monitor = ActivityLifecycleMonitorRegistry.getInstance()
            monitor.javaClass.getMethod("signalLifecycleChange", Stage::class.java, Activity::class.java).invoke(monitor, stage, activity)
        } catch (e: Throwable) {
            Log.w(TAG, "the lifecycle monitor could not hear of $stage: $e")
        }
    }

    private const val GONE_MS = 15_000L
    private const val POLL_MS = 10L
}
