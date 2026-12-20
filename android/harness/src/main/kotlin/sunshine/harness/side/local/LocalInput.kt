package sunshine.harness.side.local

import android.os.Build
import android.os.SystemClock
import android.view.InputDevice
import android.view.KeyCharacterMap
import android.view.KeyEvent
import android.view.View
import android.view.WindowInsets
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.ExtractedTextRequest
import android.view.inputmethod.InputConnection
import androidx.activity.ComponentActivity
import androidx.activity.findViewTreeOnBackPressedDispatcherOwner
import androidx.compose.ui.platform.ViewRootForTest
import androidx.compose.ui.semantics.SemanticsNode
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import java.util.Locale
import sunshine.harness.device.Device
import sunshine.harness.run.StepFailed
import sunshine.harness.side.TextInput

/**
 * The keyboard, the keys, the back and the window focus in the app's own process (S2-D5): the
 * code that `Controls` and `steps/Layout` ran on the activity's views, moved here unchanged
 * (change emulator-driver, S2-D8). `Controls`' notes on typing, keys and back say what it models.
 */
internal class LocalInput(
    private val device: LocalDevice,
    /** The roots of the app's windows, as [LocalUiSource] reads them. */
    private val roots: () -> List<SemanticsNode>
) {
    private val onEmulator: Boolean get() = device.kind == Device.Kind.EMULATOR

    // --- Typing -------------------------------------------------------------------------------

    fun textInput(window: Int): TextInput? {
        val view = viewOf(window)
        val info = EditorInfo()
        val connection = device.main.run { view.onCreateInputConnection(info) } ?: return null
        device.main.run {
            val t = connection.getExtractedText(android.view.inputmethod.ExtractedTextRequest(), 0)
            android.util.Log.i("SunshineSeam", "agent new connection: text=" + t?.text + " sel=" + t?.selectionStart + ".." + t?.selectionEnd + " info.initialSel=" + info.initialSelStart + ".." + info.initialSelEnd + " surrounding=" + info.getInitialTextBeforeCursor(50, 0))
        }
        return Connected(connection, info.imeOptions and EditorInfo.IME_MASK_ACTION)
    }

    private inner class Connected(private val connection: InputConnection, override val imeAction: Int) : TextInput {
        override fun commit(text: String): Boolean = device.main.run {
            val styled = connection.getTextBeforeCursor(50, InputConnection.GET_TEXT_WITH_STYLES)
            val composing = (styled as? android.text.Spanned)?.let { android.text.SpannableString(it) }?.let { android.view.inputmethod.BaseInputConnection.getComposingSpanStart(it).toString() + ".." + android.view.inputmethod.BaseInputConnection.getComposingSpanEnd(it) }
            android.util.Log.i("SunshineSeam", "agent before commit '" + text + "': before cursor=" + styled + " composing=" + composing)
            connection.finishComposingText()
            val r = connection.commitText(text, 1)
            android.util.Log.i("SunshineSeam", "agent commit '" + text + "' -> " + r + " field=" + connection.getExtractedText(android.view.inputmethod.ExtractedTextRequest(), 0)?.text)
            r
        }

        override fun replaceAll(text: String, knownLength: Int): Boolean = device.main.run {
            connection.beginBatchEdit()
            val length = connection.getExtractedText(ExtractedTextRequest(), 0)?.text?.length ?: knownLength
            connection.setSelection(0, length)
            val accepted = connection.commitText(text, 1)
            connection.endBatchEdit()
            accepted
        }

        override fun editorAction() {
            device.main.run { connection.performEditorAction(imeAction) }
        }
    }

    // --- The window focus ---------------------------------------------------------------------

    fun syncWindowFocus(): Boolean {
        if (onEmulator || !device.process.inFront) return false
        val decors = (0 until roots().size).map { viewOf(it).rootView }.distinct()
        val top = decors.lastOrNull() ?: return false
        var changed = false
        device.main.run {
            for (decor in decors.sortedBy { if (it === top) 1 else 0 }) {
                val want = decor === top
                if (decor.hasWindowFocus() != want && windowFocus(decor, want)) changed = true
            }
        }
        return changed
    }

    /** Tells [decor]'s window that it gained or lost the window focus, as the window manager does. */
    private fun windowFocus(decor: View, focus: Boolean): Boolean {
        val root = decor.parent ?: return false
        for (method in root.javaClass.methods.filter { it.name == "windowFocusChanged" }) {
            val types = method.parameterTypes
            if (types.isEmpty() || types.any { it != java.lang.Boolean.TYPE }) continue
            val args = Array<Any>(types.size) { i -> if (i == 0) focus else true }
            try {
                method.invoke(root, *args)
            } catch (e: java.lang.reflect.InvocationTargetException) {
                throw e.targetException
            }
            return true
        }
        return false
    }

    fun clearViewFocus(): Boolean {
        val activity = device.process.activity ?: return false
        device.main.run {
            val view: View? = activity.window.decorView.findFocus()
            view?.clearFocus()
        }
        return true
    }

    // --- The on-screen keyboard ---------------------------------------------------------------

    fun keyboardShown(): Boolean {
        val decor = topDecor() ?: return false
        return device.main.run { imeShown(decor) }
    }

    private fun imeShown(decor: View): Boolean {
        if (onEmulator) return ViewCompat.getRootWindowInsets(decor)?.isVisible(WindowInsetsCompat.Type.ime()) == true
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return false
        val controller = decor.windowInsetsController ?: return false
        val requested = try {
            controller.javaClass.getMethod("getRequestedVisibleTypes").invoke(controller) as? Int
        } catch (e: ReflectiveOperationException) {
            null
        } ?: return false
        return requested and WindowInsets.Type.ime() != 0 && decor.findFocus()?.onCheckIsTextEditor() == true
    }

    private fun hideIme(decor: View) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) decor.windowInsetsController?.hide(WindowInsets.Type.ime())
    }

    // --- Keys ---------------------------------------------------------------------------------

    fun key(code: Int, meta: Int) {
        val decor = topDecor() ?: throw StepFailed("the app shows no window, so no key reaches it")
        val down = SystemClock.uptimeMillis()
        for (action in listOf(KeyEvent.ACTION_DOWN, KeyEvent.ACTION_UP)) {
            val event = KeyEvent(
                down, SystemClock.uptimeMillis(), action, code, 0, meta, KeyCharacterMap.VIRTUAL_KEYBOARD, 0, 0, InputDevice.SOURCE_KEYBOARD
            )
            deliver(decor, event)
        }
    }

    /**
     * A key event as the platform delivers it: before the IME, then to the focused view. On the
     * emulator through the platform's key injection, unless a text field holds the focus.
     */
    private fun deliver(decor: View, event: KeyEvent) {
        if (onEmulator && !device.main.run { decor.findFocus()?.onCheckIsTextEditor() == true }) {
            device.platformKey(event)
            return
        }
        device.main.run { decor.dispatchKeyEventPreIme(event) || decor.dispatchKeyEvent(event) }
    }

    // --- Back ---------------------------------------------------------------------------------

    fun back() {
        if (onEmulator) {
            awaitTopFocus()
            val leaving = platformTakesBack()
            device.platformBack()
            device.process.awaitMoves(leaving)
            return
        }
        val activity = device.process.activity ?: throw StepFailed("the app has no activity, so there is nothing to go back from")
        val decor = topDecor() ?: activity.window.decorView
        device.main.run {
            if (imeShown(decor)) {
                if (!takesBackBeforeIme(decor, activity)) hideIme(decor)
            } else {
                backTo(decor, activity)
            }
        }
    }

    /**
     * On the emulator: waits until the app's top window has the window focus and the keyboard's
     * motion has ended, for at most [FOCUS_MS], without failing after it (the step that reads the
     * screen then says what differs). The platform sends the back key to the window that has the
     * input focus: in round 10 (self-test, step 81 closes an open dialog) the key went out 25 ms
     * after the dialog opened, while the input dispatcher had no focused window yet, and reached
     * the activity's window, whose keyboard took it; the dialog stayed open.
     */
    private fun awaitTopFocus() {
        val until = System.nanoTime() + FOCUS_MS * 1_000_000
        while (System.nanoTime() - until < 0) {
            val decor = topDecor()
            if (decor != null && device.main.run { decor.hasWindowFocus() } && device.platformMotion() == null) return
            Thread.sleep(FOCUS_POLL_MS)
        }
    }

    /**
     * True when the app takes the back before the IME: by a callback of overlay priority, and
     * without predictive back also in its pre-IME key handling. With predictive back (the app's
     * `enableOnBackInvokedCallback`, the default from a target of Android 16 on) the platform
     * sends the back to the window's back callbacks before the IME and never to the pre-IME key
     * handling, where only a callback of overlay priority comes before the keyboard's (round 4 of
     * the emulator's self-test, group F).
     */
    private fun takesBackBeforeIme(decor: View, activity: ComponentActivity): Boolean {
        if (!predictiveBack(activity)) {
            val down = SystemClock.uptimeMillis()
            if (decor.dispatchKeyEventPreIme(KeyEvent(down, down, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_BACK, 0))) {
                decor.dispatchKeyEventPreIme(KeyEvent(down, SystemClock.uptimeMillis(), KeyEvent.ACTION_UP, KeyEvent.KEYCODE_BACK, 0))
                return true
            }
        }
        if (decor !== activity.window.decorView) return false
        val overlay = topCallback(activity, PRIORITY_OVERLAY) ?: return false
        invokeCallback(overlay)
        return true
    }

    /** Whether the app has predictive back: its opt-in as the platform reads it, else its target (Android 16 on). */
    private fun predictiveBack(activity: ComponentActivity): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return false
        val info = activity.applicationInfo
        val optedIn = try {
            info.javaClass.getMethod("isOnBackInvokedCallbackEnabled").invoke(info) as? Boolean
        } catch (e: ReflectiveOperationException) {
            null
        }
        return optedIn == true || info.targetSdkVersion >= ANDROID_16
    }

    /**
     * Whether the back goes to the platform's own default (emulator, round 8): the activity's window
     * is on top, no keyboard is shown, and the app has no back of its own, neither a callback in the
     * window's dispatcher nor an enabled one in the activity's. The platform then moves the activity
     * some 30 to 100 ms after the key, which the step awaits ([Device.AppProcess.awaitMoves]).
     */
    private fun platformTakesBack(): Boolean {
        val activity = device.process.activity ?: return false
        val decor = topDecor() ?: return false
        return device.main.run {
            decor === activity.window.decorView &&
                !imeShown(decor) &&
                topCallback(activity, 0) == null &&
                !activity.onBackPressedDispatcher.hasEnabledCallbacks()
        }
    }

    /**
     * The back without the keyboard. Without a back of the app the platform's default (API 37)
     * finishes the activity, also the root of its task: the emulator's rounds 6, 7 and 8 showed a
     * `CLOSE` transition of the task with no activity left and the activity destroyed, where the
     * model had moved a launcher's root activity to the back as Android 12 does (round 8, group
     * T4). The app's own back finishes its activity on the map (ANDROID-3), so only the self-test
     * meets this default.
     */
    private fun backTo(decor: View, activity: ComponentActivity) {
        if (decor !== activity.window.decorView) {
            val content = (0 until roots().size).map { viewOf(it) }.firstOrNull { it.rootView === decor }
            val owner = (content ?: decor).findViewTreeOnBackPressedDispatcherOwner()
            if (owner != null && owner !== activity) {
                owner.onBackPressedDispatcher.onBackPressed()
            } else {
                // A popup: its window takes the back key itself.
                val down = SystemClock.uptimeMillis()
                decor.dispatchKeyEvent(KeyEvent(down, down, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_BACK, 0))
                decor.dispatchKeyEvent(KeyEvent(down, SystemClock.uptimeMillis(), KeyEvent.ACTION_UP, KeyEvent.KEYCODE_BACK, 0))
            }
            return
        }
        val callback = topCallback(activity, 0)
        when {
            callback != null -> invokeCallback(callback)
            activity.onBackPressedDispatcher.hasEnabledCallbacks() -> activity.onBackPressedDispatcher.onBackPressed()
            else -> activity.finish()
        }
    }

    /**
     * The app's top `OnBackInvokedCallback` of at least [minPriority] in the activity's window, or
     * null: the platform's own dispatcher read by reflection (its callbacks are not public).
     */
    private fun topCallback(activity: ComponentActivity, minPriority: Int): Any? {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return null
        val dispatcher: Any = activity.onBackInvokedDispatcher
        val actual = field(dispatcher, "mActualDispatcher") ?: dispatcher
        val byPriority = fields(actual).firstNotNullOfOrNull { it as? java.util.TreeMap<*, *> } ?: return null
        for ((priority, list) in byPriority.descendingMap()) {
            val p = priority as? Int ?: continue
            if (p < minPriority) break
            // The platform's own callbacks (the compatibility back key, the IME's) are what the model stands for.
            val callback = (list as? List<*>)?.lastOrNull { it != null && !it.javaClass.name.startsWith("android.") } ?: continue
            return callback
        }
        return null
    }

    private fun invokeCallback(callback: Any) {
        val method = try {
            Class.forName("android.window.OnBackInvokedCallback").getMethod("onBackInvoked")
        } catch (e: ReflectiveOperationException) {
            throw StepFailed("the app's back callback ${callback.javaClass.name} cannot be invoked: $e")
        }
        try {
            method.invoke(callback)
        } catch (e: java.lang.reflect.InvocationTargetException) {
            throw e.targetException
        }
    }

    // --- Windows ------------------------------------------------------------------------------

    fun locale(window: Int): Locale {
        val view = viewOf(window)
        val locales = view.resources.configuration.locales
        return if (locales.isEmpty) Locale.getDefault() else locales[0]
    }

    /** The view of window [window]: the Compose view that holds its semantics. */
    private fun viewOf(window: Int): View {
        val root = roots().getOrNull(window) ?: throw StepFailed("the window $window is gone")
        return (root.root as? ViewRootForTest)?.view ?: throw StepFailed("the window $window has no view")
    }

    /** The decor view of the top window. */
    private fun topDecor(): View? {
        val roots = roots()
        if (roots.isEmpty()) return device.process.activity?.window?.peekDecorView()
        return viewOf(roots.size - 1).rootView
    }

    companion object {
        /** Android 16's API level: from this target on, predictive back is the app's default. */
        private const val ANDROID_16 = 36

        /** How long the back waits on the emulator for the top window's focus ([awaitTopFocus]), and how often it looks. */
        private const val FOCUS_MS = 2_000L
        private const val FOCUS_POLL_MS = 20L

        /** `OnBackInvokedDispatcher.PRIORITY_OVERLAY`. */
        private const val PRIORITY_OVERLAY = 1_000_000

        private fun field(o: Any, name: String): Any? {
            var c: Class<*>? = o.javaClass
            while (c != null) {
                try {
                    val f = c.getDeclaredField(name)
                    f.isAccessible = true
                    return f.get(o)
                } catch (e: NoSuchFieldException) {
                    c = c.superclass
                } catch (e: ReflectiveOperationException) {
                    return null
                } catch (e: RuntimeException) {
                    return null
                }
            }
            return null
        }

        private fun fields(o: Any): List<Any?> {
            val values = ArrayList<Any?>()
            var c: Class<*>? = o.javaClass
            while (c != null) {
                for (f in c.declaredFields) {
                    try {
                        f.isAccessible = true
                        values += f.get(o)
                    } catch (e: ReflectiveOperationException) {
                        // not readable
                    } catch (e: RuntimeException) {
                        // not readable
                    }
                }
                c = c.superclass
            }
            return values
        }
    }
}
