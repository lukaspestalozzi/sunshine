package sunshine.harness.ui

import android.content.Context
import android.os.Build
import android.os.SystemClock
import android.view.InputDevice
import android.view.KeyCharacterMap
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.view.WindowInsets
import android.view.accessibility.AccessibilityManager
import android.view.accessibility.AccessibilityNodeInfo
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.ExtractedTextRequest
import android.view.inputmethod.InputConnection
import androidx.activity.ComponentActivity
import androidx.activity.findViewTreeOnBackPressedDispatcherOwner
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.platform.ViewRootForTest
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.state.ToggleableState
import androidx.compose.ui.test.TouchInjectionScope
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.performTouchInput
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.test.platform.app.InstrumentationRegistry
import java.time.LocalDate
import java.time.LocalTime
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.time.format.DateTimeParseException
import java.time.temporal.ChronoUnit
import java.util.Locale
import java.util.WeakHashMap
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.sin
import sunshine.app.testhook.TestIds
import sunshine.harness.device.Device
import sunshine.harness.run.Advance
import sunshine.harness.run.Dir
import sunshine.harness.run.ScenarioRun
import sunshine.harness.run.StepFailed
import sunshine.harness.run.Target

/**
 * Typing, keys, back, sliders, switches, choices, the date and clock dialogs and scrolling (steps
 * 80 to 99), as a user does them, on both runs (design D6.2).
 *
 * - **Typing** goes through the focused field's input connection, as the on-screen keyboard
 *   sends it: one `commitText` per character, each a change of the text (FIND-2), with a frame
 *   of T between two characters and S standing still; a replacement is one batch edit. The
 *   keyboard's action key is the field's IME action ([imeAction]).
 * - **The on-screen keyboard** is shown as the window's insets report it: on the emulator the
 *   IME insets of the top window; on the JVM, which never dispatches IME insets, the model of
 *   STEPS.md 4.8: shown while the top window's insets controller requests the IME (the toolkit
 *   asks for it when a text field takes the focus and the platform hides it) and the view that
 *   holds its focus is a text editor.
 * - **Keys** (step 86) come from a hardware keyboard: the platform delivers them to the top
 *   window, before the IME (`dispatchKeyEventPreIme`) and then to the focused view. On the
 *   emulator the platform's own key injection delivers them, except while a text field holds the
 *   keyboard focus: there the IME, which the platform asks first, keeps a copy of the field's text
 *   that the typing above (through the field's own input connection) has made stale, and it may
 *   swallow a key while it reads the text again (emulator round 7: Gboard reset its input context
 *   after the typed `e` and the Backspace that followed never reached the field). There the key
 *   goes to the window as the IME hands on a key that it does not take, as on the JVM.
 * - **Back** (step 81, ANDROID-3) is the system back: on the emulator the platform's own back
 *   key. On the JVM the model of what the platform does (STEPS.md 4.8): with the keyboard shown
 *   the first back hides it (design D8 4), unless the app takes the back before the IME (it
 *   consumes the back key in `dispatchKeyEventPreIme`, or it holds an `OnBackInvokedCallback` of
 *   priority `PRIORITY_OVERLAY`); else a dialog gets it through its `OnBackPressedDispatcher`,
 *   the activity through its top `OnBackInvokedCallback` or its `OnBackPressedDispatcher`, and
 *   with no callback of the app the platform's default: Android 12 and newer move the task of a
 *   root activity to the background, older ones finish the activity.
 * - Touches go into a window's root through Compose's test input at screen positions (as step
 *   79 does), never through an element's own action, except where the platform's screen reader
 *   acts (step 87, and step 83 with the screen reader on), which goes through the window's
 *   accessibility node provider as the screen reader's actions do.
 */
class Controls(private val run: ScenarioRun) {
    private val tree: Tree get() = run.tree
    private val find: Find get() = run.find
    private val density: Float get() = run.device.screen.density
    private val onEmulator: Boolean get() = run.device.kind == Device.Kind.EMULATOR

    // --- Typing (steps 84, 85, 94) -------------------------------------------------------------

    /** Types [text] into the focused field, one character at a time (step 84). */
    fun type(text: String) {
        val field = focusedField() ?: throw StepFailed("no text field has the keyboard focus, so `$text` cannot be typed")
        typeInto(field, text)
    }

    /** Types [text] into the field of [target], which takes the focus first (step 84 with `in {target}`). */
    fun type(text: String, target: Node) {
        val field = focus(fieldOf(target))
        typeInto(field, text)
    }

    /** Replaces the whole text of [target]'s field with [text], in one change (step 85). */
    fun replaceText(target: Node, text: String) {
        val field = focus(fieldOf(target))
        val (connection, _) = connect(field)
        onMain {
            connection.beginBatchEdit()
            val length = connection.getExtractedText(ExtractedTextRequest(), 0)?.text?.length
                ?: field.state(SemanticsProperties.EditableText)?.text?.length ?: 0
            connection.setSelection(0, length)
            val accepted = connection.commitText(text, 1)
            connection.endBatchEdit()
            if (!accepted) throw StepFailed("the field $field did not accept the text `$text`")
        }
        run.waitIdle()
    }

    /** The keyboard's action key on the focused field: its IME action (search, done, go, …). */
    fun imeAction() {
        val field = focusedField() ?: throw StepFailed("no text field has the keyboard focus, so there is no keyboard action")
        val (connection, info) = connect(field)
        val action = info.imeOptions and EditorInfo.IME_MASK_ACTION
        onMain { connection.performEditorAction(action) }
        run.waitIdle()
    }

    /** The field that has the keyboard focus, in the top window that has one, or null. */
    fun focusedField(): Node? = tree.nodes()
        .filter { it.state(SemanticsProperties.Focused) == true && it.has(SemanticsProperties.EditableText) }
        .maxByOrNull { it.window }

    /** [target] when it is a text field, else the one text field inside it. */
    fun fieldOf(target: Node): Node {
        if (target.has(SemanticsProperties.EditableText)) return target
        val inside = target.withDescendants().filter { it.has(SemanticsProperties.EditableText) }
        return when (inside.size) {
            1 -> inside[0]
            0 -> throw StepFailed("$target is no text field and holds none")
            else -> throw StepFailed("$target holds ${inside.size} text fields, and the step needs one")
        }
    }

    /**
     * Gives [node] the keyboard focus, unless it has it: through its focus action (the action
     * with which the platform's accessibility services and a keyboard move the focus), or, where
     * it has none, by a tap. Returns the node as it is then.
     */
    fun focus(node: Node): Node {
        syncWindowFocus()
        if (node.state(SemanticsProperties.Focused) == true) return node
        val focusable = (listOf(node) + node.withDescendants()).firstOrNull { it.has(SemanticsActions.RequestFocus) }
        if (focusable != null) {
            val action = focusable.state(SemanticsActions.RequestFocus)?.action
            onMain { action?.invoke() }
        } else {
            find.tap(node)
        }
        run.waitIdle()
        val now = refind(node) ?: throw StepFailed("$node is gone after it was given the keyboard focus")
        val focused = now.withDescendants().any { it.state(SemanticsProperties.Focused) == true }
        if (!focused) throw StepFailed("$node did not take the keyboard focus")
        return now
    }

    private fun typeInto(field: Node, text: String) {
        val (connection, _) = connect(field)
        val points = text.codePoints().toArray()
        for ((i, point) in points.withIndex()) {
            val character = String(Character.toChars(point))
            val accepted = onMain { connection.commitText(character, 1) }
            if (!accepted) throw StepFailed("the field $field did not accept the character `$character` of `$text`")
            run.waitIdle()
            if (i < points.size - 1) {
                run.passT(Advance.FRAME_MS)
                run.waitIdle()
            }
        }
    }

    /** The input connection of [field]'s window, as the on-screen keyboard gets it, and the field's editor info. */
    private fun connect(field: Node): Pair<InputConnection, EditorInfo> {
        if (field.state(SemanticsProperties.Focused) != true) throw StepFailed("the field $field does not have the keyboard focus")
        syncWindowFocus()
        val view = viewOf(field.window)
        val info = EditorInfo()
        val connection = onMain { view.onCreateInputConnection(info) }
            ?: throw StepFailed("the field $field takes no text: its window offers no input connection")
        return connection to info
    }

    // --- The window focus ---------------------------------------------------------------------

    /**
     * On the JVM: the top window has the window focus, as the platform gives it to a dialog that
     * opens and back to the activity when it closes (STEPS.md 4.8); Robolectric gives it to the
     * activity's window only. The toolkit starts text input only in a window that has it.
     */
    private fun syncWindowFocus() {
        if (onEmulator || !run.device.process.inFront) return
        val decors = (0 until rootCount()).map { viewOf(it).rootView }.distinct()
        val top = decors.lastOrNull() ?: return
        var changed = false
        onMain {
            for (decor in decors.sortedBy { if (it === top) 1 else 0 }) {
                val want = decor === top
                if (decor.hasWindowFocus() != want && windowFocus(decor, want)) changed = true
            }
        }
        if (changed) run.waitIdle()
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

    // --- The on-screen keyboard ---------------------------------------------------------------

    /** Whether the on-screen keyboard is shown (step 119), as the window's insets report it (JVM: the model above). */
    fun keyboardShown(): Boolean {
        val decor = topDecor() ?: return false
        return onMain { imeShown(decor) }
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

    // --- Keys (step 86) -----------------------------------------------------------------------

    /**
     * Presses [key] (step 86) on a hardware keyboard: on [target] (focused first) or on the
     * focused element. Returns the element that has the focus then, or null.
     */
    fun press(key: String, target: Node?): Node? {
        val (code, meta) = KEYS[key] ?: throw StepFailed("step 86 has no key `$key`; it has ${KEYS.keys.joinToString(", ") { "`$it`" }}")
        if (target != null) focus(target) else syncWindowFocus()
        val focused = tree.nodes().filter { it.state(SemanticsProperties.Focused) == true }.maxByOrNull { it.window }
        val decor = topDecor() ?: throw StepFailed("the app shows no window, so no key reaches it")
        val down = SystemClock.uptimeMillis()
        for (action in listOf(KeyEvent.ACTION_DOWN, KeyEvent.ACTION_UP)) {
            val event = KeyEvent(
                down, SystemClock.uptimeMillis(), action, code, 0, meta, KeyCharacterMap.VIRTUAL_KEYBOARD, 0, 0, InputDevice.SOURCE_KEYBOARD
            )
            deliver(decor, event)
        }
        run.waitIdle()
        return focused
    }

    /**
     * A key event as the platform delivers it: before the IME, then to the focused view. On the
     * emulator through the platform's key injection, unless a text field holds the focus (see
     * the class's notes on keys).
     */
    private fun deliver(decor: View, event: KeyEvent) {
        if (onEmulator && !onMain { decor.findFocus()?.onCheckIsTextEditor() == true }) {
            run.appCode { InstrumentationRegistry.getInstrumentation().sendKeySync(event) }
            return
        }
        onMain { decor.dispatchKeyEventPreIme(event) || decor.dispatchKeyEvent(event) }
    }

    // --- Back (step 81) -----------------------------------------------------------------------

    /** The platform's back (step 81, VIEW-2, ANDROID-3). */
    fun back() {
        if (!run.device.process.inFront) throw StepFailed("the app is not in the foreground, so the user cannot go back in it")
        if (onEmulator) {
            awaitTopFocus()
            val leaving = platformTakesBack()
            run.appCode {
                InstrumentationRegistry.getInstrumentation().sendKeyDownUpSync(KeyEvent.KEYCODE_BACK)
                run.device.process.awaitMoves(leaving)
            }
            run.waitIdle()
            return
        }
        val activity = run.device.process.activity ?: throw StepFailed("the app has no activity, so there is nothing to go back from")
        syncWindowFocus()
        val decor = topDecor() ?: activity.window.decorView
        onMain {
            if (imeShown(decor)) {
                if (!takesBackBeforeIme(decor, activity)) hideIme(decor)
            } else {
                backTo(decor, activity)
            }
        }
        run.waitIdle()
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
            if (decor != null && onMain { decor.hasWindowFocus() } && run.appCode { run.device.platformMotion() } == null) return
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
        val activity = run.device.process.activity ?: return false
        val decor = topDecor() ?: return false
        return onMain {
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
            val content = (0 until rootCount()).map { viewOf(it) }.firstOrNull { it.rootView === decor }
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

    // --- Dialogs (step 82) --------------------------------------------------------------------

    /** A tap outside the open dialog (step 82): on the screen, outside the dialog's content. */
    fun tapOutsideDialog() {
        val roots = tree.roots()
        val window = dialogWindow(roots) ?: throw StepFailed("no dialog is open, so there is nothing to tap outside of")
        val root = roots[window]
        val content =
            Rect(root.positionOnScreen, root.size.let { androidx.compose.ui.geometry.Size(it.width.toFloat(), it.height.toFloat()) })
        val screen = run.device.screen
        val insets = screen.insets
        val safe = Rect(
            insets.left.toFloat(),
            insets.top.toFloat(),
            (screen.widthPx - insets.right).toFloat(),
            (screen.heightPx - insets.bottom).toFloat()
        )
        val margin = 8 * density
        val candidates = listOf(
            Offset(safe.center.x, (content.bottom + safe.bottom) / 2) to (safe.bottom - content.bottom > 2 * margin),
            Offset(safe.center.x, (safe.top + content.top) / 2) to (content.top - safe.top > 2 * margin),
            Offset((safe.left + content.left) / 2, safe.center.y) to (content.left - safe.left > 2 * margin),
            Offset((content.right + safe.right) / 2, safe.center.y) to (safe.right - content.right > 2 * margin)
        )
        val point = candidates.firstOrNull { it.second }?.first
            ?: throw StepFailed("the dialog covers the whole screen (${content.describe(density)}), so there is no place outside it to tap")
        val decor = viewOf(window).rootView
        run.appCode { run.device.fingerDown() }
        onMain {
            val at = IntArray(2)
            decor.getLocationOnScreen(at)
            val x = point.x - at[0]
            val y = point.y - at[1]
            val down = SystemClock.uptimeMillis()
            val press = MotionEvent.obtain(down, down, MotionEvent.ACTION_DOWN, x, y, 0)
            val release = MotionEvent.obtain(down, down + TAP_MS, MotionEvent.ACTION_UP, x, y, 0)
            try {
                decor.dispatchTouchEvent(press)
                decor.dispatchTouchEvent(release)
            } finally {
                press.recycle()
                release.recycle()
            }
        }
        run.waitIdle()
    }

    /** The top window that is not the activity's own (a dialog), by its index in [Tree.roots], or null. */
    fun dialogWindow(roots: List<SemanticsNode> = tree.roots()): Int? {
        val activityDecor = run.device.process.activity?.window?.peekDecorView()
        for (i in roots.indices.reversed()) {
            val view = (roots[i].root as? ViewRootForTest)?.view ?: continue
            if (view.rootView !== activityDecor) return i
        }
        return null
    }

    // --- Drags (steps 80, 83) -----------------------------------------------------------------

    /** One drag of [pt] pt in [dir] that starts at [node]'s centre (step 80); it ends at rest, without a fling. */
    fun drag(node: Node, dir: Dir, pt: Double) {
        val part = find.tappable(node) ?: throw StepFailed("$node cannot be dragged: no part of it is on the screen")
        val d = (pt * density).toFloat()
        val by = when (dir) {
            Dir.LEFT -> Offset(-d, 0f)
            Dir.RIGHT -> Offset(d, 0f)
            Dir.UP -> Offset(0f, -d)
            Dir.DOWN -> Offset(0f, d)
        }
        stroke(node.window, part.center, part.center + by, moves = DRAG_MOVES, restMs = REST_MS)
    }

    /**
     * Dismisses a short notice (step 83) as the platform offers: a swipe to the side; with the
     * screen reader on, whose gestures do not swipe, its dismiss action.
     */
    fun dismiss(node: Node) {
        if (screenReaderOn()) {
            performAccessibility(node, "dismiss") { it.id == AccessibilityNodeInfo.ACTION_DISMISS }
            return
        }
        val part = find.tappable(node) ?: throw StepFailed("$node cannot be swiped away: no part of it is on the screen")
        val to = Offset(part.center.x + part.width, part.center.y)
        stroke(node.window, part.center, to, moves = SWIPE_MOVES, restMs = 0)
    }

    private fun screenReaderOn(): Boolean {
        val manager = run.device.process.app.getSystemService(Context.ACCESSIBILITY_SERVICE) as? AccessibilityManager ?: return false
        return manager.isEnabled && manager.isTouchExplorationEnabled
    }

    /** One stroke of a finger from [from] to [to] on the screen, a move a frame, resting [restMs] before it lifts. */
    private fun stroke(window: Int, from: Offset, to: Offset, moves: Int, restMs: Long) {
        val origin = rootOrigin(window)
        touch(window) {
            down(from - origin)
            for (i in 1..moves) moveTo(lerp(from, to, i.toFloat() / moves) - origin, Advance.FRAME_MS)
            if (restMs > 0) advanceEventTime(restMs)
            up()
        }
        run.waitIdle()
    }

    // --- The screen reader's actions (step 87) ------------------------------------------------

    /** Performs the accessibility action named [name] on [node] (step 87), as the platform's screen reader does. */
    fun accessibilityAction(node: Node, name: String) = performAccessibility(node, "`$name`") { it.label?.toString() == name }

    private fun performAccessibility(node: Node, what: String, matches: (AccessibilityNodeInfo.AccessibilityAction) -> Boolean) {
        val view = viewOf(node.window)
        val offered = ArrayList<String>()
        val done = onMain {
            val provider = view.accessibilityNodeProvider ?: throw StepFailed("the window of $node offers no accessibility nodes")
            // The node as the screen reader sees it: itself, or the element it is merged into; then the elements inside it.
            val candidates = generateSequence(node.sn) { it.parent }.toList() + node.sn.children.flatMap { descendants(it) }
            for (sn in candidates) {
                val info = provider.createAccessibilityNodeInfo(sn.id) ?: continue
                val action = info.actionList.firstOrNull(matches)
                if (action == null) {
                    if (sn === node.sn || offered.isEmpty()) offered += info.actionList.map { it.label?.toString() ?: actionName(it.id) }
                    continue
                }
                if (!provider.performAction(sn.id, action.id, null)) throw StepFailed("the accessibility action $what on $node was refused")
                return@onMain true
            }
            false
        }
        if (!done) {
            throw StepFailed(
                "$node offers no accessibility action $what; it offers ${offered.distinct().joinToString(", ") {
                    "`$it`"
                }}"
            )
        }
        run.waitIdle()
    }

    private fun descendants(sn: SemanticsNode): List<SemanticsNode> = listOf(sn) + sn.children.flatMap { descendants(it) }

    // --- Switches (step 88) -------------------------------------------------------------------

    /** Turns the switch [node] on or off (step 88): a tap unless it is already in that state. */
    fun turn(node: Node, on: Boolean) {
        val switch = toggleOf(node)
        val state = switch.state(SemanticsProperties.ToggleableState)
        if ((state == ToggleableState.On) == on) return
        find.tap(switch)
    }

    private fun toggleOf(node: Node): Node {
        if (node.has(SemanticsProperties.ToggleableState)) return node
        val inside = node.withDescendants().filter { it.has(SemanticsProperties.ToggleableState) }
        return when (inside.size) {
            1 -> inside[0]
            0 -> throw StepFailed("$node is no switch: it has no on/off state")
            else -> throw StepFailed("$node holds ${inside.size} switches, and the step needs one")
        }
    }

    // --- Sliders (steps 89 to 91) -------------------------------------------------------------

    /**
     * Drags the slider [node] to the stop whose value text is [text] (steps 89, 90): presses its
     * thumb and moves along the track until the value text reads [text]; lets go unless
     * [hold]. The value text is that of `#<id>-value` where the slider has one, else the
     * slider's own state description.
     */
    fun slide(node: Node, text: String, hold: Boolean) {
        if (held[run] != null) throw StepFailed("a slider is still held (step 90); the user lets go of it first (step 91)")
        val slider = sliderOf(node)
        val range = slider.state(SemanticsProperties.ProgressBarRangeInfo)
            ?: throw StepFailed("$node is no slider: it has no range")
        val track = find.tappable(slider) ?: throw StepFailed("$node cannot be dragged: no part of it is on the screen")
        val span = range.range.endInclusive - range.range.start
        val fraction = if (span > 0f) ((range.current - range.range.start) / span).coerceIn(0f, 1f) else 0f
        val y = track.center.y
        val ends = track.left + 1f to track.right - 1f
        var x = ends.first + fraction * (ends.second - ends.first)
        val origin = rootOrigin(slider.window)
        val before = valueText(slider)
        touch(slider.window) { down(Offset(x, y) - origin) }
        held[run] = Held(slider.window, Offset(x, y))
        try {
            run.waitIdle()
            val step = maxOf(2f, (ends.second - ends.first) / (4f * (range.steps + 1)))
            val target = number(text)
            val now = number(valueText(slider))
            var direction = if (target != null && now != null && target < now) -1f else 1f
            val seen = LinkedHashSet<String>()
            var turns = 0
            while (true) {
                val current = valueText(slider)
                seen += current
                if (current == text) break
                val next = x + direction * step
                if (next < ends.first || next > ends.second) {
                    turns++
                    if (turns > 1) {
                        throw StepFailed(
                            "the slider $node has no stop whose value text is `$text`: it showed ${seen.joinToString(", ") { "`$it`" }}" +
                                " (before the drag `$before`)"
                        )
                    }
                    direction = -direction
                    continue
                }
                x = next
                touch(slider.window) { moveTo(Offset(x, y) - origin, Advance.FRAME_MS) }
                held[run] = Held(slider.window, Offset(x, y))
                run.waitIdle()
            }
        } catch (e: Throwable) {
            letGo()
            throw e
        }
        if (!hold) letGo()
    }

    /** Lets go of the slider that step 90 holds (step 91). */
    fun letGo() {
        val h = held.remove(run) ?: throw StepFailed("no slider is held (step 90 holds one)")
        touch(h.window) { up() }
        run.waitIdle()
    }

    /** Whether a slider is held (step 90). */
    val holding: Boolean get() = held[run] != null

    private fun sliderOf(node: Node): Node {
        if (node.has(SemanticsProperties.ProgressBarRangeInfo)) return node
        return node.withDescendants().firstOrNull { it.has(SemanticsProperties.ProgressBarRangeInfo) }
            ?: throw StepFailed("$node is no slider: it has no range")
    }

    private fun valueText(slider: Node): String {
        val id =
            slider.id ?: generateSequence(slider.sn) { it.parent }.firstNotNullOfOrNull { it.config.getOrNull(SemanticsProperties.TestTag) }
        val shown = id?.let { tree.byId("$it-value").firstOrNull() }
        if (shown != null) return shown.visibleText()
        val fresh = refind(slider) ?: slider
        return fresh.state(SemanticsProperties.StateDescription)
            ?: throw StepFailed("the slider $slider shows no value text: no `#${id ?: "<id>"}-value` and no state description")
    }

    // --- The date dialog (steps 92, 95) -------------------------------------------------------

    /**
     * Picks [date] in the open date dialog (step 92) with its own controls, as a user does: the
     * year in the year list when it differs, the month with the month buttons, then the day; it
     * does not confirm. The texts are those of the dialog's locale (Material 3's date skeletons).
     */
    fun pickDate(date: LocalDate) {
        val window = dialogWindow() ?: throw StepFailed("no date dialog is open")
        val locale = localeOf(window)
        val dayFormat = skeleton("yMMMMEEEEd", locale)
        val monthFormat = skeleton("yMMMM", locale)
        var shown = shownMonth(window, dayFormat)
        if (shown.year != date.year) {
            val toggle = monthToggle(window, monthFormat, shown)
            find.tap(toggle)
            run.waitIdle()
            find.tap(yearItem(window, date.year))
            run.waitIdle()
            shown = shownMonth(window, dayFormat)
            if (shown.year != date.year) throw StepFailed("the date dialog shows $shown after the year ${date.year} was chosen")
        }
        var months = ChronoUnit.MONTHS.between(shown, YearMonth.from(date)).toInt()
        if (months != 0) {
            val (previous, next) = monthButtons(window, monthToggle(window, monthFormat, shown))
            val button = if (months > 0) next else previous
            while (months != 0) {
                find.tap(refind(button) ?: throw StepFailed("the date dialog's month button is gone"))
                run.waitIdle()
                months += if (months > 0) -1 else 1
            }
            shown = shownMonth(window, dayFormat)
            if (shown !=
                YearMonth.from(date)
            ) {
                throw StepFailed("the date dialog shows $shown, not ${YearMonth.from(date)}, after its month buttons")
            }
        }
        val wanted = dayFormat.format(date)
        val day = tree.nodes().firstOrNull { it.window == window && dayText(it) == wanted && placed(it.sn) }
            ?: throw StepFailed("the date dialog shows no day `$wanted`")
        find.tap(day)
        run.waitIdle()
        val after = refind(day)
        if (after?.state(SemanticsProperties.Selected) != true) {
            throw StepFailed("the date dialog did not select $date: the day `$wanted` is not selected after the tap")
        }
    }

    private fun dayText(node: Node): String? {
        if (node.state(SemanticsProperties.Role) != Role.Button || !node.has(SemanticsProperties.Selected)) return null
        return node.state(SemanticsProperties.Text)?.joinToString(" ") { it.text }
    }

    /**
     * The month that the dialog's calendar shows: that of the days that can be tapped. The days of
     * the month after it, which the calendar's list prepares ahead without placing them, are not.
     */
    private fun shownMonth(window: Int, dayFormat: DateTimeFormatter): YearMonth {
        val days = tree.nodes().filter { it.window == window && placed(it.sn) && find.tappable(it) != null }.mapNotNull { node ->
            dayText(node)?.let { text ->
                try {
                    LocalDate.parse(text, dayFormat)
                } catch (e: DateTimeParseException) {
                    null
                }
            }
        }
        if (days.isEmpty()) throw StepFailed("the date dialog shows no calendar whose days can be read")
        return days.groupingBy { YearMonth.from(it) }.eachCount().maxByOrNull { it.value }!!.key
    }

    /** The button that shows the month and year and opens the list of years. */
    private fun monthToggle(window: Int, monthFormat: DateTimeFormatter, shown: YearMonth): Node {
        val text = monthFormat.format(shown)
        return tree.nodes().firstOrNull {
            it.window == window && it.state(SemanticsProperties.Role) == Role.Button && it.visibleText() == text
        } ?: throw StepFailed("the date dialog has no button `$text` that opens its years")
    }

    /** The previous and next month buttons ([monthButtonsIn]). */
    private fun monthButtons(window: Int, toggle: Node): Pair<Node, Node> {
        val buttons = tree.nodes().filter {
            it.window == window && it.state(SemanticsProperties.Role) == Role.Button && it.sn.id != toggle.sn.id
        }
        val rows = buttons.map {
            RowButton(it.boundsPx, shown = placed(it.sn) && find.tappable(it) != null, selectable = it.has(SemanticsProperties.Selected))
        }
        val (previous, next) = monthButtonsIn(toggle.boundsPx, rows)
            ?: throw StepFailed("the date dialog has no buttons for the previous and the next month")
        return buttons[previous] to buttons[next]
    }

    /**
     * The entry of [year] in the dialog's list of years, scrolled into view. The list's entries are
     * the selectable buttons of the list that scrolls up and down: the calendar's days, which stay
     * in the tree behind the open list, are selectable buttons too, but their list scrolls sideways.
     * In a low window (landscape) the dialog shows only a band of the list (emulator round 11): the
     * entries above and below it are placed but hidden, so the list is scrolled by where the entry
     * lies against the band that is shown ([yearScroll]), not by the years that are placed.
     */
    private fun yearItem(window: Int, year: Int): Node {
        val word = Regex("(^|\\D)$year(\\D|$)")
        repeat(YEAR_SCROLLS) {
            val items = tree.nodes().filter {
                it.window == window && it.state(SemanticsProperties.Role) == Role.Button && it.has(SemanticsProperties.Selected) &&
                    scrollerAround(it)?.config?.contains(SemanticsProperties.VerticalScrollAxisRange) == true && placed(it.sn)
            }
            val item = items.firstOrNull { word.containsMatchIn(it.visibleText()) }
            if (item != null && find.tappable(item) != null) return item
            val list = items.firstOrNull()?.let { scrollerAround(it) }
                ?: throw StepFailed("the date dialog shows no list of years")
            val entries = items.mapNotNull { node ->
                Regex("\\d{4}").find(node.visibleText())?.value?.toInt()?.let { it to unclippedInWindow(node.sn) }
            }.toMap()
            val by = yearScroll(year, entries, unclippedInWindow(list), list.boundsInWindow)
                ?: throw StepFailed("the date dialog's list of years shows no part of itself")
            val action = list.config[SemanticsActions.ScrollBy].action ?: throw StepFailed("the date dialog's list of years cannot scroll")
            onMain { action(0f, by) }
            run.waitIdle()
        }
        throw StepFailed("the date dialog's list of years has no year $year")
    }

    private fun unclippedInWindow(sn: SemanticsNode): Rect =
        sn.positionInWindow.let { Rect(it.x, it.y, it.x + sn.size.width, it.y + sn.size.height) }

    private fun scrollerAround(node: Node): SemanticsNode? {
        var n: SemanticsNode? = node.sn.parent
        while (n != null && !n.config.contains(SemanticsActions.ScrollBy)) n = n.parent
        return n
    }

    private fun localeOf(window: Int): Locale {
        val view = viewOf(window)
        val locales = view.resources.configuration.locales
        return if (locales.isEmpty) Locale.getDefault() else locales[0]
    }

    // --- The clock dialog (steps 93, 96) ------------------------------------------------------

    /**
     * Sets the open clock dialog's hour and minute to [time] (step 93) with its own controls,
     * without confirming: on the dial, a tap on the hour and a tap on the minute (or, for a
     * minute between the dial's five-minute marks, a drag of the hand along its ray); in the
     * keyboard form, the hour and the minute typed into their fields.
     */
    fun pickClock(time: LocalTime) {
        val window = dialogWindow() ?: throw StepFailed("no clock dialog is open")
        val chips = inWindow(window).filter { it.state(SemanticsProperties.Role) == Role.RadioButton }
        val fields = inWindow(window).filter { it.has(SemanticsProperties.EditableText) }
        when {
            chips.size >= 2 -> dial(window, time)
            fields.size >= 2 -> keyboardForm(window, time)
            else -> throw StepFailed("the clock dialog shows neither its dial nor its keyboard form")
        }
    }

    private fun dial(window: Int, time: LocalTime) {
        val hourChip = { inWindow(window).filter { it.state(SemanticsProperties.Role) == Role.RadioButton }[0] }
        val minuteChip = { inWindow(window).filter { it.state(SemanticsProperties.Role) == Role.RadioButton }[1] }
        if (hourChip().state(SemanticsProperties.Selected) != true) {
            find.tap(hourChip())
            run.waitIdle()
        }
        val hour = dialItems(window)[time.hour]
            ?: throw StepFailed("the clock dialog's dial has no hour ${time.hour} (its hours: ${dialItems(window).keys.sorted()})")
        find.tap(hour)
        run.waitIdle()
        if (minuteChip().state(SemanticsProperties.Selected) != true) {
            find.tap(minuteChip())
            run.waitIdle()
        }
        val marks = dialItems(window)
        val mark = marks[time.minute]
        if (mark != null) {
            find.tap(mark)
        } else {
            if (marks.size < 3) throw StepFailed("the clock dialog's dial shows no minutes")
            val centres = marks.values.map { find.tappable(it)?.center ?: it.boundsPx.center }
            val centre = Offset(centres.map { it.x }.average().toFloat(), centres.map { it.y }.average().toFloat())
            val radius = centres.map { hypot(it.x - centre.x, it.y - centre.y) }.average().toFloat()
            val angle = time.minute * 2 * PI / 60
            val ray = Offset(sin(angle).toFloat(), -cos(angle).toFloat())
            stroke(window, centre + ray * (radius * 0.45f), centre + ray * (radius * 0.95f), moves = DRAG_MOVES / 2, restMs = REST_MS)
        }
        run.waitIdle()
        val shownHour = firstNumber(hourChip().visibleText())
        val shownMinute = firstNumber(minuteChip().visibleText())
        if (shownHour != time.hour || shownMinute != time.minute) {
            throw StepFailed(
                "the clock dialog shows ${hourChip().visibleText()}:${minuteChip().visibleText()} after its dial was set, expected $time"
            )
        }
    }

    /** The dial's numbers (hours or minutes, whichever it shows): the items that can be selected, by number. */
    private fun dialItems(window: Int): Map<Int, Node> = inWindow(window)
        .filter {
            it.has(SemanticsActions.OnClick) && it.has(SemanticsProperties.Selected) &&
                it.state(SemanticsProperties.Role) != Role.RadioButton
        }.mapNotNull { node ->
            val description = node.withDescendants().flatMap { it.state(SemanticsProperties.ContentDescription) ?: emptyList() }
            val number = description.firstNotNullOfOrNull { firstNumber(it) } ?: firstNumber(node.visibleText())
            number?.let { it to node }
        }.toMap()

    private fun keyboardForm(window: Int, time: LocalTime) {
        val fields = { inWindow(window).filter { it.has(SemanticsProperties.EditableText) } }
        replaceText(fields()[0], "%02d".format(Locale.ROOT, time.hour))
        replaceText(fields()[1], "%02d".format(Locale.ROOT, time.minute))
        val shown = fields().map { it.state(SemanticsProperties.EditableText)?.text ?: "" }
        if (shown.getOrNull(0)?.toIntOrNull() != time.hour || shown.getOrNull(1)?.toIntOrNull() != time.minute) {
            throw StepFailed("the clock dialog's fields show `${shown.joinToString(":")}` after typing, expected $time")
        }
    }

    // --- Choices (step 97) --------------------------------------------------------------------

    /** On the Settings page: taps the choice entry whose label is [label], then the option [option] (step 97, CFG-1). */
    fun choose(option: String, label: String) {
        val labels = tree.nodes().filter { it.window == 0 && it.ownText().any { t -> t.trim() == label } }
        val entries = labels.mapNotNull { node ->
            generateSequence(node.sn) { it.parent }.firstOrNull { it.config.contains(SemanticsActions.OnClick) }
                ?.let { sn -> tree.nodes().firstOrNull { it.sn.id == sn.id && it.window == node.window } }
        }.distinctBy { it.sn.id }
        val entry = when (entries.size) {
            1 -> entries[0]
            0 -> throw StepFailed("the Settings page has no choice entry `$label`")
            else -> throw StepFailed("the Settings page has ${entries.size} entries labelled `$label`, and the step needs one")
        }
        find.tap(entry)
        run.waitIdle()
        val id = TestIds.choiceOption(option)
        val window = dialogWindow() ?: throw StepFailed("a tap on the entry `$label` opened no choice dialog")
        val target = tree.nodes().firstOrNull { it.window == window && it.id == id }
        if (target == null) {
            val offered = inWindow(window).mapNotNull { it.id }.filter { it.startsWith("choice-option-") }
            throw StepFailed(
                "the choice dialog of `$label` has no option `$option` (#$id); it offers ${offered.joinToString(", ") {
                    "#$it"
                }}"
            )
        }
        find.tap(target)
    }

    // --- Scrolling (steps 98, 99) -------------------------------------------------------------

    /** Scrolls the scrolling element of [node] by [pt] pt, down (its content moves up) or up (step 98). */
    fun scroll(node: Node, down: Boolean, pt: Double) {
        val scroller = scrollerOf(node, null)
        val by = (pt * density).toFloat() * (if (down) 1 else -1)
        val action = scroller.config[SemanticsActions.ScrollBy].action ?: throw StepFailed("$node cannot be scrolled")
        onMain { action(0f, by) }
        run.waitIdle()
    }

    /** Scrolls the scrolling element of [node] until [target] lies wholly in its visible part, or fills it (step 99). */
    fun scrollUntil(node: Node, target: Target) {
        var down = true
        var turned = false
        repeat(SCROLL_TRIES) {
            val scroller = refindSn(scrollerOf(refind(node) ?: node, target))
            val viewport = scroller.boundsInWindow
            val element = find.oneOrNull(target)
            val action = scroller.config[SemanticsActions.ScrollBy].action ?: throw StepFailed("$node cannot be scrolled")
            if (element != null) {
                val bounds = element.sn.positionInWindow.let {
                    Rect(it.x, it.y, it.x + element.sn.size.width, it.y + element.sn.size.height)
                }
                val dy = when {
                    bounds.top < viewport.top -> bounds.top - viewport.top
                    bounds.bottom > viewport.bottom -> minOf(bounds.bottom - viewport.bottom, bounds.top - viewport.top)
                    else -> 0f
                }
                if (abs(dy) < 0.5f) return
                onMain { action(0f, dy) }
                run.waitIdle()
                val again = find.oneOrNull(target)
                if (again != null) {
                    val b = again.sn.positionInWindow.let { Rect(it.x, it.y, it.x + again.sn.size.width, it.y + again.sn.size.height) }
                    val v = refindSn(scroller).boundsInWindow
                    if (b.top >= v.top - 0.5f && (b.bottom <= v.bottom + 0.5f || abs(b.top - v.top) < 0.5f)) return
                }
                return@repeat
            }
            // Not composed yet (a lazy list): page through the content.
            val before = scrollOffset(scroller)
            onMain { action(0f, viewport.height * 0.8f * (if (down) 1 else -1)) }
            run.waitIdle()
            if (scrollOffset(refindSn(scroller)) == before) {
                if (turned) throw StepFailed("$target did not come into view in $node, which scrolled to both ends")
                turned = true
                down = !down
            }
        }
        throw StepFailed("$target did not come into view in $node after $SCROLL_TRIES scrolls")
    }

    private fun scrollOffset(scroller: SemanticsNode): Float? =
        scroller.config.getOrNull(SemanticsProperties.VerticalScrollAxisRange)?.value?.invoke()

    /** The scrolling element of [node]: itself, the one inside it (that holding [target]), or the nearest around it. */
    private fun scrollerOf(node: Node, target: Target?): SemanticsNode {
        if (node.has(SemanticsActions.ScrollBy)) return node.sn
        val inside = node.withDescendants().filter { it.has(SemanticsActions.ScrollBy) }
        if (inside.isNotEmpty()) {
            val holding = target?.let { t -> find.oneOrNull(t) }?.let { element -> inside.lastOrNull { it.contains(element) } }
            return (holding ?: inside.first()).sn
        }
        return scrollerAround(node)
            ?: throw StepFailed("$node does not scroll: neither it nor an element in it or around it can be scrolled")
    }

    // --- Helpers ------------------------------------------------------------------------------

    private fun inWindow(window: Int): List<Node> = tree.nodes().filter { it.window == window }

    private fun refind(node: Node): Node? = tree.nodes().firstOrNull { it.sn.id == node.sn.id && it.window == node.window }

    private fun refindSn(sn: SemanticsNode): SemanticsNode =
        tree.nodes().firstOrNull { it.sn.id == sn.id && it.sn.root === sn.root }?.sn ?: sn

    private fun rootCount(): Int = tree.roots().size

    /** The view of window [window]: the Compose view that holds its semantics. */
    private fun viewOf(window: Int): View {
        val root = tree.roots().getOrNull(window) ?: throw StepFailed("the window $window is gone")
        return (root.root as? ViewRootForTest)?.view ?: throw StepFailed("the window $window has no view")
    }

    /** The decor view of the top window. */
    private fun topDecor(): View? {
        val roots = tree.roots()
        if (roots.isEmpty()) return run.device.process.activity?.window?.peekDecorView()
        return viewOf(roots.size - 1).rootView
    }

    private fun rootOrigin(window: Int): Offset = tree.roots().getOrNull(window)?.positionOnScreen
        ?: throw StepFailed("the window $window is gone")

    private fun touch(window: Int, block: TouchInjectionScope.() -> Unit) {
        run.appCode {
            run.device.fingerDown()
            run.compose.runWithoutImplicitWait {
                run.compose.onAllNodes(isRoot(), useUnmergedTree = true)[window].performTouchInput(block)
            }
        }
    }

    private fun <T> onMain(block: () -> T): T = run.appCode { run.device.main.run(block) }

    /** A slider held by step 90, until step 91. */
    private class Held(val window: Int, val at: Offset)

    private val held: MutableMap<ScenarioRun, Held> get() = HELD

    companion object {
        /** Android 16's API level: from this target on, predictive back is the app's default. */
        private const val ANDROID_16 = 36

        /** How long the back waits on the emulator for the top window's focus ([awaitTopFocus]), and how often it looks. */
        private const val FOCUS_MS = 2_000L
        private const val FOCUS_POLL_MS = 20L

        /** The keys of step 86: the key code and the meta state. */
        val KEYS: Map<String, Pair<Int, Int>> = linkedMapOf(
            "Tab" to (KeyEvent.KEYCODE_TAB to 0),
            "Shift+Tab" to (KeyEvent.KEYCODE_TAB to (KeyEvent.META_SHIFT_ON or KeyEvent.META_SHIFT_LEFT_ON)),
            "Enter" to (KeyEvent.KEYCODE_ENTER to 0),
            "Space" to (KeyEvent.KEYCODE_SPACE to 0),
            "Escape" to (KeyEvent.KEYCODE_ESCAPE to 0),
            "Backspace" to (KeyEvent.KEYCODE_DEL to 0),
            "ArrowLeft" to (KeyEvent.KEYCODE_DPAD_LEFT to 0),
            "ArrowRight" to (KeyEvent.KEYCODE_DPAD_RIGHT to 0),
            "ArrowUp" to (KeyEvent.KEYCODE_DPAD_UP to 0),
            "ArrowDown" to (KeyEvent.KEYCODE_DPAD_DOWN to 0),
            "+" to (KeyEvent.KEYCODE_PLUS to 0),
            "=" to (KeyEvent.KEYCODE_EQUALS to 0),
            "-" to (KeyEvent.KEYCODE_MINUS to 0)
        )

        /** `OnBackInvokedDispatcher.PRIORITY_OVERLAY`. */
        const val PRIORITY_OVERLAY = 1_000_000

        private val HELD: MutableMap<ScenarioRun, Held> = java.util.Collections.synchronizedMap(WeakHashMap())

        private const val TAP_MS = 50L
        private const val DRAG_MOVES = 20
        private const val SWIPE_MOVES = 6
        private const val REST_MS = 100L
        private const val YEAR_SCROLLS = 30
        private const val SCROLL_TRIES = 60

        /** Material 3's formats of a date skeleton (`DateFormat.getBestDateTimePattern`) in [locale]. */
        fun skeleton(skeleton: String, locale: Locale): DateTimeFormatter =
            DateTimeFormatter.ofPattern(android.text.format.DateFormat.getBestDateTimePattern(locale, skeleton), locale)

        /**
         * Whether [node] lies where its window shows it: it and every node it lies in were placed. A
         * lazy list composes and measures the items next to its visible ones ahead of time without
         * placing them (the date dialog's next month, the years next to those shown); their nodes
         * stay in the tree at the list's corner, with bounds that look visible, until they are placed.
         */
        fun placed(node: SemanticsNode): Boolean = generateSequence(node.layoutInfo) { it.parentInfo }.all { it.isPlaced }

        /**
         * How far step 92 scrolls the date dialog's list of years to show the entry of [year], in px
         * (positive: on to later years), or null when the dialog shows no part of the list.
         * [entries] are the list's placed entries by year with their bounds unclipped, [list] the
         * list's bounds unclipped and [shown] the part of it that the dialog shows, all in the
         * window. A placed entry is brought to the middle of the shown part, also when it lies
         * outside it: in landscape the dialog shows a band of two rows of a list that is placed
         * with six. An entry that is not placed lies beyond the list's own bounds; the list moves
         * toward it by 0.8 of its height, so that it is placed at the next look and not passed.
         */
        fun yearScroll(year: Int, entries: Map<Int, Rect>, list: Rect, shown: Rect): Float? {
            if (shown.height <= 0f || shown.width <= 0f) return null
            val entry = entries[year]
            if (entry != null) return entry.center.y - shown.center.y
            val up = entries.isNotEmpty() && entries.keys.min() > year
            return list.height * 0.8f * (if (up) -1 else 1)
        }

        /**
         * Of [buttons], the indices of the date dialog's previous and next month buttons: those
         * that the window shows, right of the month's [toggle] and level with it, that select no
         * day, left to right. In a low window (landscape, emulator round 13) the calendar shows a
         * band of two rows of its month; its first rows lie hidden behind the row of the toggle,
         * and their days are buttons right of it and level with it too.
         */
        fun monthButtonsIn(toggle: Rect, buttons: List<RowButton>): Pair<Int, Int>? {
            val row = buttons.indices.filter { i ->
                val b = buttons[i]
                b.shown && !b.selectable && b.bounds.left >= toggle.right && b.bounds.top < toggle.bottom && b.bounds.bottom > toggle.top
            }.sortedBy { buttons[it].bounds.left }
            if (row.size < 2) return null
            return row.first() to row.last()
        }

        /** The first whole number in [text], or null. */
        fun firstNumber(text: String): Int? = Regex("\\d+").find(text)?.value?.toIntOrNull()

        /** The first decimal number in [text], or null. */
        fun number(text: String): Double? =
            Regex("[-−]?\\d+(?:[.,]\\d+)?").find(text)?.value?.replace('−', '-')?.replace(',', '.')?.toDoubleOrNull()

        private fun lerp(a: Offset, b: Offset, t: Float) = Offset(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)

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

        private fun actionName(id: Int): String = when (id) {
            AccessibilityNodeInfo.ACTION_CLICK -> "click"
            AccessibilityNodeInfo.ACTION_LONG_CLICK -> "long click"
            AccessibilityNodeInfo.ACTION_FOCUS -> "focus"
            AccessibilityNodeInfo.ACTION_ACCESSIBILITY_FOCUS -> "accessibility focus"
            AccessibilityNodeInfo.ACTION_CLEAR_ACCESSIBILITY_FOCUS -> "clear accessibility focus"
            AccessibilityNodeInfo.ACTION_SCROLL_FORWARD -> "scroll forward"
            AccessibilityNodeInfo.ACTION_SCROLL_BACKWARD -> "scroll backward"
            AccessibilityNodeInfo.ACTION_DISMISS -> "dismiss"
            AccessibilityNodeInfo.ACTION_EXPAND -> "expand"
            AccessibilityNodeInfo.ACTION_COLLAPSE -> "collapse"
            else -> "action $id"
        }

        private fun Rect.describe(density: Float): String =
            "[%.1f, %.1f, %.1f, %.1f pt]".format(Locale.ROOT, left / density, top / density, right / density, bottom / density)
    }
}

/** A button of a dialog for [Controls.monthButtonsIn]: its bounds unclipped, whether the window shows a part of it, whether it selects. */
class RowButton(val bounds: Rect, val shown: Boolean, val selectable: Boolean)
