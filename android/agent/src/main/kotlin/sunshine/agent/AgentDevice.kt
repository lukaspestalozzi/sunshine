package sunshine.agent

import android.app.Activity
import android.app.Application
import android.os.Build
import android.os.Bundle
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import android.view.InputDevice
import android.view.KeyCharacterMap
import android.view.KeyEvent
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsAnimation
import android.view.inspector.WindowInspector
import androidx.activity.ComponentActivity
import java.util.Collections
import java.util.WeakHashMap
import sunshine.app.platform.ConnectivitySource
import sunshine.app.platform.RealTasks
import sunshine.app.ui.MainActivity
import sunshine.harness.app.HarnessApplication
import sunshine.harness.device.Device
import sunshine.harness.remote.AgentSeam
import sunshine.harness.side.local.LocalDevice
import sunshine.harness.side.local.LooperMainThread

/**
 * The device as the agent holds it inside the app's process (change emulator-driver, steps 3b.2
 * and 3b.3): the main thread, the application and its activity, the on-screen keyboard's motion
 * on the app's windows, and the keys that only the platform's input can deliver, which the driver
 * injects as the shell (R7). The platform itself is driven from outside, by the driver's device.
 *
 * Not here: the compass's next reading (`platformMotion`), which comes with the driver's sensors.
 */
class AgentDevice(
    application: HarnessApplication,
    /** The platform's connectivity, as the start state gives it. */
    private val connectivity: (RealTasks) -> ConnectivitySource,
    /** The seam to the driver's world, once the attach has built it. */
    private val seam: () -> AgentSeam
) : LocalDevice {
    override val kind = Device.Kind.EMULATOR
    override val main = LooperMainThread()
    override val process = AgentProcess(application, main)

    override fun connectivity(app: HarnessApplication, tasks: RealTasks): ConnectivitySource = connectivity(tasks)

    /** The keyboard's motion last seen, and since when (`System.nanoTime`), for [platformMotion]'s bound. */
    private var motion: String? = null
    private var motionSince = 0L

    /** The IME's running animations per window, as the decor's insets animation callback reports them. */
    private val imeAnimations = Collections.synchronizedMap(WeakHashMap<View, Int>())

    /** The decors that carry the watch already. */
    private val watched = Collections.synchronizedSet(Collections.newSetFromMap(WeakHashMap<View, Boolean>()))

    /** Whether the hidden `getRequestedVisibleTypes` can be read in this process; logged once. */
    private var requestedReadable: Boolean? = null

    /**
     * The on-screen keyboard's motion on any window of the app, as the in-process run's
     * `EmuDevice.keyboard` has it (every window counts fully), bounded by [KEYBOARD_MS]. The
     * compass's next reading does not come to the agent (see the class's comment).
     */
    override fun platformMotion(): String? {
        if (process.activity == null) return null.also { motion = null }
        val now = main.run { appWindows().firstNotNullOfOrNull { keyboardMotion(it) } }
        if (now == null) {
            motion = null
            return null
        }
        if (now != motion) {
            motion = now
            motionSince = System.nanoTime()
        }
        return if (System.nanoTime() - motionSince > KEYBOARD_MS * 1_000_000) null else now
    }

    /** The root views of the app's windows (public `WindowInspector`, O9); on the main thread. */
    private fun appWindows(): List<View> = WindowInspector.getGlobalWindowViews()

    /**
     * The keyboard of [decor]'s window while it moves: asked for and not yet shown, asked away and
     * still shown, or its insets' animation running. The animation is watched through a callback
     * on the window's root view, which goes on to the app's own callbacks below it (public API);
     * the request is read from the window's `InsetsController` where this process may read it
     * (hidden API), else a text field with the window's focus stands for it.
     */
    private fun keyboardMotion(decor: View): String? {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return null
        watch(decor)
        val ime = WindowInsets.Type.ime()
        val running = (imeAnimations[decor] ?: 0) > 0
        val shown = decor.rootWindowInsets?.isVisible(ime) == true
        // Where the request cannot be read, a text field with the window's focus stands for it: the
        // app asks for the keyboard when a field takes the focus, and a keyboard that does not come
        // is waited for no longer than the bound.
        val wanted =
            requested(decor)?.let { it and ime != 0 } ?: (decor.hasWindowFocus() && decor.findFocus()?.onCheckIsTextEditor() == true)
        return when {
            running -> "the on-screen keyboard is moving"
            wanted && !shown -> "the on-screen keyboard is coming"
            !wanted && shown -> "the on-screen keyboard is going"
            else -> null
        }
    }

    private fun requested(decor: View): Int? {
        val controller = decor.windowInsetsController ?: return null
        val value = try {
            controller.javaClass.getMethod("getRequestedVisibleTypes").invoke(controller) as? Int
        } catch (e: ReflectiveOperationException) {
            null
        }
        if (requestedReadable == null) {
            requestedReadable = value != null
            Log.i(TAG, "the keyboard's request is ${if (value != null) "readable" else "not readable"} in the agent's process")
        }
        return value
    }

    private fun watch(decor: View) {
        if (!watched.add(decor)) return
        decor.setWindowInsetsAnimationCallback(
            object : WindowInsetsAnimation.Callback(DISPATCH_MODE_CONTINUE_ON_SUBTREE) {
                override fun onPrepare(animation: WindowInsetsAnimation) {
                    if (animation.typeMask and WindowInsets.Type.ime() != 0) imeAnimations.merge(decor, 1, Int::plus)
                }

                override fun onEnd(animation: WindowInsetsAnimation) {
                    if (animation.typeMask and WindowInsets.Type.ime() !=
                        0
                    ) {
                        imeAnimations.merge(decor, -1) { a, b -> (a + b).coerceAtLeast(0) }
                    }
                }

                override fun onProgress(insets: WindowInsets, running: MutableList<WindowInsetsAnimation>): WindowInsets = insets
            }
        )
    }

    /** The driver injects the key as the shell; the call returns once the platform has delivered it (R7). */
    override fun platformKey(event: KeyEvent) {
        seam().platformKey(event)
    }

    /** The back key, down and up, as `Instrumentation.sendKeyDownUpSync` sends it, injected by the driver. */
    override fun platformBack() {
        val down = SystemClock.uptimeMillis()
        for (action in listOf(KeyEvent.ACTION_DOWN, KeyEvent.ACTION_UP)) {
            platformKey(
                KeyEvent(
                    down, SystemClock.uptimeMillis(), action, KeyEvent.KEYCODE_BACK, 0, 0,
                    KeyCharacterMap.VIRTUAL_KEYBOARD, 0, 0, InputDevice.SOURCE_KEYBOARD
                )
            )
        }
    }

    private companion object {
        const val TAG = "SunshineAgent"

        /** How long a keyboard's motion is waited out at most, as in the in-process run. */
        const val KEYBOARD_MS = 4_000L
    }
}

/** The app's process from inside it: its activity as the platform's lifecycle reports it. */
class AgentProcess(override val app: HarnessApplication, private val main: LooperMainThread) : LocalDevice.Process {
    override var activityClass: Class<out ComponentActivity> = MainActivity::class.java

    /** The app's activity while it exists, created and not destroyed. */
    @Volatile override var activity: ComponentActivity? = null
        private set

    @Volatile private var resumed = false

    @Volatile private var stopped = true

    init {
        app.registerActivityLifecycleCallbacks(
            object : Application.ActivityLifecycleCallbacks {
                override fun onActivityCreated(activity: Activity, savedInstanceState: Bundle?) {
                    if (activity is ComponentActivity) {
                        this@AgentProcess.activity = activity
                        resumed = false
                        stopped = true
                    }
                }

                override fun onActivityStarted(activity: Activity) {
                    if (activity === this@AgentProcess.activity) stopped = false
                }

                override fun onActivityResumed(activity: Activity) {
                    if (activity === this@AgentProcess.activity) resumed = true
                }

                override fun onActivityPaused(activity: Activity) {
                    if (activity === this@AgentProcess.activity) resumed = false
                }

                override fun onActivityStopped(activity: Activity) {
                    if (activity === this@AgentProcess.activity) stopped = true
                }

                override fun onActivitySaveInstanceState(activity: Activity, outState: Bundle) = Unit

                override fun onActivityDestroyed(activity: Activity) {
                    if (this@AgentProcess.activity === activity) {
                        this@AgentProcess.activity = null
                        resumed = false
                        stopped = true
                    }
                }
            }
        )
    }

    /** The agent runs inside the process, so the process runs while it answers. */
    override val running: Boolean get() = true

    override val inFront: Boolean get() = resumed && activity != null

    /**
     * Waits until the platform has ended the moves of the app's activity that the last key or back
     * started, as the in-process run's `EmuAppProcess.awaitMoves` does: with [leaving] first until
     * the platform's move begins (at most [LEAVE_MS]), then until a finishing activity is destroyed
     * and a paused one is stopped or resumed again (at most [MOVES_MS]; no failure after either).
     * A start of another app that the app asked for does not hold the wait here: the driver
     * watches what the app opens (`Device.Opened`) once that part comes to it.
     */
    override fun awaitMoves(leaving: Boolean) {
        if (Looper.myLooper() == Looper.getMainLooper()) return
        if (leaving) {
            val a = activity
            val begin = System.nanoTime() + LEAVE_MS * 1_000_000
            while (a != null && activity === a && resumed && !main.run { a.isFinishing } && System.nanoTime() - begin < 0) {
                Thread.sleep(POLL_MS)
            }
        }
        val until = System.nanoTime() + MOVES_MS * 1_000_000
        while (System.nanoTime() - until < 0) {
            val a = activity ?: return
            val finishing = main.run { a.isFinishing && !a.isDestroyed }
            val between = !finishing && !resumed && !stopped
            if (!finishing && !between) return
            Thread.sleep(POLL_MS)
        }
    }

    private companion object {
        const val POLL_MS = 10L
        const val MOVES_MS = 5_000L
        const val LEAVE_MS = 2_000L
    }
}
