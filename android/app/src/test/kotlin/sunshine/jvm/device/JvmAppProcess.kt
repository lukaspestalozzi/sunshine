package sunshine.jvm.device

import android.content.Intent
import android.os.Bundle
import android.os.Parcel
import androidx.activity.ComponentActivity
import androidx.test.core.app.ApplicationProvider
import org.robolectric.Robolectric
import org.robolectric.android.controller.ActivityController
import org.robolectric.shadows.ShadowLog
import sunshine.app.ui.MainActivity
import sunshine.harness.app.HarnessApplication
import sunshine.harness.device.Device
import sunshine.harness.device.EmulatorOnly
import sunshine.harness.side.local.LocalDevice

/**
 * The app's process and its activity on the JVM (design D5.2, D6.2; STEPS.md 4.8): a model of
 * what the platform does, built from Robolectric's `ActivityController`.
 *
 * - The process runs from the first launch until it ends; its end drops the app's object graph
 *   (`HarnessApplication.endProcess`); the platform, the world and S stay.
 * - A launch (the app's icon) starts the activity with a launcher intent; while the activity is
 *   in the background it comes back to the front instead (onRestart, onStart, onResume). After a
 *   process end with kept state, the launch builds the activity with that state, as the platform
 *   restores its task.
 * - The background (step 55): onPause, onStop, then onSaveInstanceState, as Android 9 and newer
 *   call it; the state is what the platform keeps.
 * - The end of the process by the platform (steps 58, 59): without telling the app (STEPS.md 58),
 *   so an activity in front gets no callback, and the platform holds no saved state of a resumed
 *   activity; the state saved at the last stop is parcelled and read back (spike S4), or dropped;
 *   the activity's window is removed without onDestroy, as a killed process gets none.
 * - The close from the recent apps (step 54): the activity is finished (onDestroy) and the
 *   process ends; nothing is kept, so the next start is a launch.
 * - A force stop (step 254): the process ends without onDestroy and nothing is kept; the app's
 *   enqueued background work stays in WorkManager, which reschedules it at the next start.
 * - An update while closed (step 209): the process ends, nothing is kept, the data stay.
 * - The screen off and on (step 57): onPause and onStop, then onRestart, onStart and onResume if
 *   the activity was in front.
 * - [lifecycle] (package 08, `JvmLifecycle.kt`) models the rest: configuration changes, the job
 *   scheduler at a process end, the screen, the update's version.
 * - The activity finishes itself (`finish()`, as the app does for Back on the map, ANDROID-3):
 *   the platform destroys it at once ([settleFinish], from the main thread's drain); the process
 *   and its graph stay, nothing is kept, and the next start is a launch.
 */
class JvmAppProcess(private val device: JvmDevice) :
    Device.AppProcess,
    LocalDevice.Process {
    override var activityClass: Class<out ComponentActivity> = MainActivity::class.java

    override val app: HarnessApplication get() = ApplicationProvider.getApplicationContext()

    private var controller: ActivityController<out ComponentActivity>? = null

    /** The platform's lifecycle beyond this file (package 08). */
    val lifecycle = JvmLifecycle(device) { controller }

    private var processRunning = false
    private var resumed = false

    /** The state that the platform keeps for the app's task, saved at the last stop. */
    private var keptState: Bundle? = null

    /** The state that the next launch restores (after a process end with kept state). */
    private var restoreState: Bundle? = null

    override val running: Boolean get() = processRunning

    override val inFront: Boolean get() = resumed

    /** The JVM's platform makes no moves of its own after a key or back. */
    override fun awaitMoves(leaving: Boolean) = Unit

    override val activity: ComponentActivity? get() = controller?.get()

    override fun launch() {
        if (!processRunning) {
            processRunning = true
            // The process starts: its platform is built from the world (HarnessApplication.platformFactory).
            app.platform
        }
        val current = controller
        when {
            current == null -> create()
            !resumed -> toForeground()
            else -> Unit // already in front: the icon changes nothing
        }
    }

    private fun create() {
        val intent = Intent(Intent.ACTION_MAIN)
            .addCategory(Intent.CATEGORY_LAUNCHER)
            .setClass(app, activityClass)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        val state = restoreState
        restoreState = null
        lifecycle.beforeCreate()
        val built = Robolectric.buildActivity(activityClass, intent)
        controller = built
        if (state != null) built.setup(state) else built.setup()
        built.windowFocusChanged(true)
        resumed = true
    }

    override fun close() {
        val c = controller
        if (c != null) {
            if (resumed) background(c)
            c.destroy()
            controller = null
        }
        keptState = null
        restoreState = null
        endGraph()
    }

    override fun toBackground() {
        val c = controller ?: return
        if (resumed) background(c)
    }

    override fun toForeground() {
        val c = controller ?: return
        if (resumed) return
        c.restart()
        c.resume()
        c.windowFocusChanged(true)
        resumed = true
        lifecycle.returned()
    }

    override fun endProcess(keepState: Boolean) = end(keepState, forced = false)

    override fun forceStop() = end(keepState = false, forced = true)

    private fun end(keepState: Boolean, forced: Boolean) {
        val c = controller
        if (c != null) {
            // Without telling the app: a resumed activity has no saved state that the platform holds.
            if (resumed) keptState = null
            resumed = false
            detach(c)
            controller = null
        }
        restoreState = if (keepState) keptState?.let { parcelled(it) } else null
        keptState = null
        endGraph()
        lifecycle.processEnded(forced)
    }

    override fun restartDevice(): Unit = throw EmulatorOnly("a restart of the device")

    override fun update() {
        if (controller != null || processRunning) endProcess(keepState = false)
        restoreState = null
        lifecycle.updated()
    }

    override fun screenOff() {
        lifecycle.screenOff(resumed)
        val c = controller ?: return
        if (resumed) background(c)
    }

    override fun screenOn() {
        if (lifecycle.screenOnReturns()) toForeground()
    }

    override fun log(): List<String> = ShadowLog.getLogs().map {
        val level = "??VDIWEA".getOrElse(it.type) { '?' }
        "${it.timeString?.let { t -> "$t " } ?: ""}$level ${it.tag}: ${it.msg}${it.throwable?.let { t -> " $t" } ?: ""}"
    }

    /**
     * Completes a finish that the activity asked for itself: Robolectric only marks it as
     * finishing, where the platform goes on to pause, stop and destroy it. Called after every
     * drain of the main looper ([JvmMainThread]).
     */
    fun settleFinish() {
        val c = controller ?: return
        val activity = c.get()
        if (!activity.isFinishing || activity.isDestroyed) return
        controller = null
        try {
            if (resumed) {
                c.pause()
                c.stop()
            }
            c.destroy()
        } finally {
            resumed = false
            keptState = null
            restoreState = null
        }
    }

    /** The scenario ends: the activity and the process end, nothing is kept. */
    fun end() {
        val c = controller
        controller = null
        try {
            if (c != null) {
                if (resumed) {
                    c.pause()
                    c.stop()
                }
                c.destroy()
            }
        } finally {
            resumed = false
            keptState = null
            restoreState = null
            try {
                if (processRunning) endGraph()
            } finally {
                lifecycle.finished()
            }
        }
    }

    private fun background(c: ActivityController<out ComponentActivity>) {
        c.pause()
        c.stop()
        val state = Bundle()
        c.saveInstanceState(state)
        keptState = state
        resumed = false
    }

    /** Removes the activity's window as a killed process leaves it: no onDestroy. */
    private fun detach(c: ActivityController<out ComponentActivity>) {
        val activity = c.get()
        val decor = activity.window?.peekDecorView()
        if (decor != null && decor.isAttachedToWindow) activity.windowManager.removeViewImmediate(decor)
    }

    private fun endGraph() {
        processRunning = false
        resumed = false
        app.endProcess()
    }

    /** The state as the platform keeps it across a process end: written to a parcel and read back (spike S4). */
    private fun parcelled(state: Bundle): Bundle {
        val parcel = Parcel.obtain()
        try {
            parcel.writeBundle(state)
            parcel.setDataPosition(0)
            return parcel.readBundle(app.classLoader) ?: Bundle()
        } finally {
            parcel.recycle()
        }
    }
}
