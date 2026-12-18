package sunshine.jvm.device

import androidx.activity.ComponentActivity
import org.robolectric.Shadows.shadowOf
import org.robolectric.android.controller.ActivityController

/**
 * What the platform does around the app's process and activity on the JVM, beyond package 02's
 * `JvmAppProcess` (package 08; design D5.2; STEPS.md 4.8). `JvmAppProcess` calls it at each point
 * of its lifecycle; these are models of the platform's documented behaviour on API 37:
 *
 * - **A configuration change** (steps 44 to 49, VIEW-4) reaches the activity at once while it is
 *   in front; while it is stopped it waits until the activity is in front again, as the platform
 *   delivers it to a visible activity only; without an activity the next launch reads it. An
 *   activity that does not handle the change is relaunched (Robolectric's
 *   `ActivityController.configurationChange`), and its new window is made visible and focused as
 *   the platform's relaunch does (Robolectric's relaunch leaves it detached).
 * - **The end of the process** (steps 58, 61, 254, 54, 209): background work is the job
 *   scheduler's (`JvmJobs`): a process end stops the work that runs, and the scheduler starts it
 *   again; a force stop holds it until the app's next launch.
 * - **The screen** (step 57): off stops the activity (onPause, onStop, onSaveInstanceState); on
 *   resumes it only if it was in front when the screen went off (no lock screen, as on the
 *   emulator's default profile).
 * - **An update** (step 209) installs the same app with a higher version code over it: the
 *   process has ended and the saved state is gone; the data stay.
 * - **An end during a write** (step 61) is the end of step 58, which the step's definition posts
 *   to the front of the main thread's queue from the writing thread; the writing thread's own
 *   exception still reaches the app's code, which a real end would not run (the JVM cannot end a
 *   thread).
 */
class JvmLifecycle(private val device: JvmDevice, private val controller: () -> ActivityController<out ComponentActivity>?) {
    private var pendingConfiguration = false
    private var frontAtScreenOff = false

    /** The screen is on (step 57). */
    var screenOn: Boolean = true
        private set

    /** Before the activity is created: the window's state applies and the job scheduler is attached. */
    fun beforeCreate() {
        device.window.prepare()
        device.jobs.launched()
        pendingConfiguration = false
    }

    /** The activity came back to the front: a configuration change that waited reaches it now. */
    fun returned() {
        val c = controller() ?: return
        if (pendingConfiguration) deliver(c)
    }

    /** The window or a setting changed (JvmWindow). */
    fun configurationChanged() {
        val c = controller() ?: return
        if (!device.process.inFront) {
            pendingConfiguration = true
            return
        }
        deliver(c)
    }

    /** The screen turns off; [inFront] tells whether the activity was in front. */
    fun screenOff(inFront: Boolean) {
        screenOn = false
        frontAtScreenOff = inFront
    }

    /** The screen turns on: true when the activity returns to the front. */
    fun screenOnReturns(): Boolean {
        screenOn = true
        val back = frontAtScreenOff
        frontAtScreenOff = false
        return back
    }

    /** The process has ended: by the platform, from the recent apps or by an update ([forced] false), or by a force stop. */
    fun processEnded(forced: Boolean) {
        pendingConfiguration = false
        frontAtScreenOff = false
        device.jobs.processEnded(forced)
    }

    /** Step 209: a build of the same app with a higher version code is installed over it. */
    fun updated() {
        val app = device.process.app
        val info = shadowOf(app.packageManager).getInternalMutablePackageInfo(app.packageName)
        info.longVersionCode = info.longVersionCode + 1
        device.jobs.processEnded(forced = false)
    }

    /** The scenario has ended. */
    fun finished() {
        try {
            device.jobs.finish()
        } finally {
            device.window.finish()
        }
    }

    private fun deliver(c: ActivityController<out ComponentActivity>) {
        pendingConfiguration = false
        val before = c.get()
        c.configurationChange()
        if (c.get() !== before) {
            // Relaunched: the platform shows the new activity's window and gives it the focus.
            c.visible()
            c.windowFocusChanged(true)
        }
    }
}
