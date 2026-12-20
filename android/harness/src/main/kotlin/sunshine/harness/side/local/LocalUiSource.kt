package sunshine.harness.side.local

import android.os.Looper
import android.os.SystemClock
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.accessibility.AccessibilityNodeInfo
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.platform.ViewRootForTest
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.TouchInjectionScope
import androidx.compose.ui.test.click
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.test.performTouchInput
import androidx.compose.ui.text.TextLayoutResult
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.lifecycle.Lifecycle
import sunshine.harness.device.Device
import sunshine.harness.run.StepFailed
import sunshine.harness.side.A11yAction
import sunshine.harness.side.A11yResult
import sunshine.harness.side.AppTime
import sunshine.harness.side.Coverage
import sunshine.harness.side.FontRef
import sunshine.harness.side.TextInput
import sunshine.harness.side.TouchEvent
import sunshine.harness.side.TouchStep
import sunshine.harness.side.UiAction
import sunshine.harness.side.UiNode
import sunshine.harness.side.UiSource
import sunshine.harness.side.UiTextLayout
import sunshine.harness.side.UiWindow
import sunshine.harness.ui.Fonts

/**
 * The [UiSource] in the app's own process (design D6.2): Compose's semantics tree of every window
 * of the app, unmerged, read as it is, at idle; it never waits and never triggers Compose's own
 * synchronisation (the harness has its own idle, D5.3).
 */
class LocalUiSource(
    private val device: LocalDevice,
    /** Compose's test rule, for its roots and touches; null in the agent, which has [views] only. */
    private val compose: ComposeTestRule?,
    /** T, as the toolkit's clock has it. */
    private val clock: UiClock,
    /** T, which passes between the touches of a stroke. */
    private val time: AppTime,
    /** The generations of the nodes it reads; each action and input ends one (S2-D2). */
    private val generations: Generations,
    /**
     * The roots from the app's views and the touches by [ViewTouch], as the agent has them
     * (`sunshine.touch=view`, step 3a.5), instead of through Compose's test API.
     */
    private val views: Boolean = false
) : UiSource {
    init {
        require(compose != null || views) { "without Compose's test rule the roots and touches come from the views (views = true)" }
    }

    private val input = LocalInput(device) { roots() }

    /** Touches as the agent sends them; T is Compose's test clock here. */
    private val viewTouch =
        ViewTouch(
            object : ViewTouch.Clock {
                override val nowMs: Long get() = clock.nowMs

                override fun advance(ms: Long) = clock.advance(ms)

                override fun runCurrent() = clock.runCurrent()
            }
        )

    override fun windows(): List<UiWindow> {
        val roots = roots()
        val activityDecor = if (roots.isEmpty()) null else device.process.activity?.window?.peekDecorView()
        return roots.mapIndexed { index, root ->
            UiWindow(index, LocalNode(root, index, generations), isActivity = viewOf(root).rootView === activityDecor)
        }
    }

    /** The Compose view that holds [node]'s window. */
    private fun viewOf(node: SemanticsNode): View =
        (node.root as? ViewRootForTest)?.view ?: throw IllegalStateException("the semantics node ${node.id} has no view")

    /**
     * The roots of the app's windows, in the order in which they were created (the activity's
     * first, dialogs later); those of the activity behind a window of the platform ([behind])
     * when Compose's test API finds none. With [views], every root that the app shows, read from its
     * views ([ViewRoots]).
     */
    private fun roots(): List<SemanticsNode> = when {
        views -> device.main.run { ViewRoots.shown().map { it.semanticsOwner.unmergedRootSemanticsNode } }
        onEmulatorsMainThread() -> behind()
        else -> composeRoots().ifEmpty { behind() }
    }

    /**
     * On the emulator's main thread (step 239's judgement right after a frame, [sunshine.harness.app.Frames])
     * Compose's test API is not called, since it synchronises with the main thread: the roots come
     * from the activity's views, as [behind] reads them. On the JVM the test itself runs on the main thread.
     */
    private fun onEmulatorsMainThread(): Boolean = device.kind == Device.Kind.EMULATOR && Looper.myLooper() == Looper.getMainLooper()

    override fun generation(): Long = generations.now

    override fun behindPlatform(): Boolean = if (views) viewsBehindPlatform() else composeRoots().isEmpty() && behind().isNotEmpty()

    /** R6: there is a root, and the activity is started but not resumed. */
    private fun viewsBehindPlatform(): Boolean {
        val activity = device.process.activity ?: return false
        return device.main.run {
            ViewRoots.shown().isNotEmpty() && !activity.lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)
        }
    }

    override fun innerOffset(node: UiNode): Offset = device.main.run { (node as LocalNode).innerOffset }

    override fun verticalScroll(node: UiNode): Float {
        val range = node.get(SemanticsProperties.VerticalScrollAxisRange) ?: error("the node has no vertical scroll position")
        return device.main.run { range.value() }
    }

    override fun activityFrame(): Pair<Rect, Rect>? {
        val activity = device.process.activity ?: return null
        return device.main.run {
            val decor: View = activity.window.decorView
            val at = IntArray(2)
            decor.getLocationOnScreen(at)
            val window = Rect(at[0].toFloat(), at[1].toFloat(), (at[0] + decor.width).toFloat(), (at[1] + decor.height).toFloat())
            val all = ViewCompat.getRootWindowInsets(decor)
            val i = all?.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val insets = if (i == null) Rect.Zero else Rect(i.left.toFloat(), i.top.toFloat(), i.right.toFloat(), i.bottom.toFloat())
            window to insets
        }
    }

    override fun textLayout(node: UiNode): UiTextLayout? = layoutOf(node)?.let { LocalText.reduce(it) }

    override fun renderText(node: UiNode, fonts: List<FontRef>): Coverage {
        val layout = layoutOf(node) ?: throw IllegalStateException("$node has no text layout")
        val bundled = Fonts.bundled(device.process.app)
        val files = fonts.map { ref ->
            bundled.firstOrNull { it.name == ref.name } ?: throw IllegalArgumentException("no bundled font file $ref")
        }
        return device.main.run { LocalText.render(device.process.app, layout, files) }
    }

    override fun perform(node: UiNode, action: UiAction): Boolean? = acting {
        when (action) {
            is UiAction.RequestFocus -> node.get(SemanticsActions.RequestFocus)?.action?.let { device.main.run { it() } }
            is UiAction.ScrollBy -> node.get(SemanticsActions.ScrollBy)?.action?.let { device.main.run { it(action.dx, action.dy) } }
            is UiAction.ScrollToIndex -> node.get(SemanticsActions.ScrollToIndex)?.action?.let { device.main.run { it(action.index) } }
        }
    }

    /** Runs an action or an input on the app, then ends the generation of the nodes read before it (S2-D2). */
    private inline fun <T> acting(block: () -> T): T = try {
        block()
    } finally {
        generations.end()
    }

    override fun accessibilityAction(node: UiNode, wanted: A11yAction): A11yResult = acting { accessibilityActionNow(node, wanted) }

    private fun accessibilityActionNow(node: UiNode, wanted: A11yAction): A11yResult {
        val sn = (node as LocalNode).sn
        val view = viewOf(sn)
        val matches: (AccessibilityNodeInfo.AccessibilityAction) -> Boolean = when (wanted) {
            is A11yAction.Labelled -> { it -> it.label?.toString() == wanted.label }
            is A11yAction.Standard -> { it -> it.id == wanted.id }
        }
        val offered = ArrayList<String>()
        return device.main.run {
            val provider = view.accessibilityNodeProvider ?: return@run A11yResult.NoProvider
            // The node as the screen reader sees it: itself, or the element it is merged into; then the elements inside it.
            val candidates = generateSequence(sn) { it.parent }.toList() + sn.children.flatMap { descendants(it) }
            for (candidate in candidates) {
                val info = provider.createAccessibilityNodeInfo(candidate.id) ?: continue
                val action = info.actionList.firstOrNull(matches)
                if (action == null) {
                    if (candidate === sn || offered.isEmpty()) offered += info.actionList.map { it.label?.toString() ?: actionName(it.id) }
                    continue
                }
                return@run if (provider.performAction(candidate.id, action.id, null)) A11yResult.Done else A11yResult.Refused
            }
            A11yResult.NotOffered(offered)
        }
    }

    override fun touch(window: Int, steps: List<TouchStep>) = acting { touchNow(window, steps) }

    private fun touchNow(window: Int, steps: List<TouchStep>) {
        var first = 0
        while (first < steps.size) {
            time.passT(steps[first].afterMs)
            var end = first + 1
            while (end < steps.size && steps[end].afterMs == 0L) end++
            val batch = steps.subList(first, end)
            if (views) {
                injectByViews(window, batch)
                first = end
                continue
            }
            val origin = roots().getOrNull(window)?.positionOnScreen ?: throw StepFailed("the window $window is gone")
            val rule = rule()
            rule.runWithoutImplicitWait {
                rule.onAllNodes(isRoot(), useUnmergedTree = true)[window].performTouchInput {
                    for (step in batch) inject(step.event, origin)
                }
            }
            first = end
        }
    }

    /**
     * One injection into the window's root by [ViewTouch]: each position as Compose's own makes it,
     * in the root node's coordinates (`at - origin`) and then in the root's (its bounds' corner).
     */
    private fun injectByViews(window: Int, batch: List<TouchStep>) {
        val root = roots().getOrNull(window) ?: throw StepFailed("the window $window is gone")
        val (origin, corner) = device.main.run { root.positionOnScreen to root.boundsInRoot.topLeft }
        viewTouch.inject(
            viewOf(root),
            batch.map {
                it.event
            },
            { at -> if (at.isValid()) at - origin + corner else at }
        ) { send -> device.main.run(send) }
    }

    /** One event into the window whose root lies at [origin] on the screen. */
    private fun TouchInjectionScope.inject(event: TouchEvent, origin: Offset) {
        when (event) {
            is TouchEvent.Down -> down(event.pointer, event.at - origin)

            is TouchEvent.Move -> {
                for ((pointer, at) in event.to) updatePointerTo(pointer, at - origin)
                move(event.delayMs)
            }

            is TouchEvent.Up -> up(event.pointer)

            is TouchEvent.Click -> click(event.at - origin)

            is TouchEvent.Hold -> advanceEventTime(event.ms)
        }
    }

    override fun tapWindow(window: Int, screenPx: Offset, tapMs: Long) = acting { tapWindowNow(window, screenPx, tapMs) }

    private fun tapWindowNow(window: Int, screenPx: Offset, tapMs: Long) {
        val root = roots().getOrNull(window) ?: throw StepFailed("the window $window is gone")
        val decor = viewOf(root).rootView
        device.main.run {
            val at = IntArray(2)
            decor.getLocationOnScreen(at)
            val x = screenPx.x - at[0]
            val y = screenPx.y - at[1]
            val down = SystemClock.uptimeMillis()
            val press = MotionEvent.obtain(down, down, MotionEvent.ACTION_DOWN, x, y, 0)
            val release = MotionEvent.obtain(down, down + tapMs, MotionEvent.ACTION_UP, x, y, 0)
            try {
                decor.dispatchTouchEvent(press)
                decor.dispatchTouchEvent(release)
            } finally {
                press.recycle()
                release.recycle()
            }
        }
    }

    override fun textInput(window: Int): TextInput? = input.textInput(window)?.let { connected ->
        object : TextInput {
            override val imeAction: Int get() = connected.imeAction

            override fun commit(text: String): Boolean = acting { connected.commit(text) }

            override fun replaceAll(text: String, knownLength: Int): Boolean = acting { connected.replaceAll(text, knownLength) }

            override fun editorAction() = acting { connected.editorAction() }
        }
    }

    /** Ends the generation only when a window's focus changed: otherwise the app saw nothing (S2-D2). */
    override fun syncWindowFocus(): Boolean {
        var changed = true
        try {
            changed = input.syncWindowFocus()
            return changed
        } finally {
            if (changed) generations.end()
        }
    }

    override fun keyboardShown() = input.keyboardShown()

    override fun key(code: Int, meta: Int) = acting { input.key(code, meta) }

    override fun back() = acting { input.back() }

    override fun clearViewFocus() = acting { input.clearViewFocus() }

    override fun locale(window: Int) = input.locale(window)

    private fun descendants(sn: SemanticsNode): List<SemanticsNode> = listOf(sn) + sn.children.flatMap { descendants(it) }

    /** The node's text layout, as Compose's semantics give it; read on the main thread. */
    private fun layoutOf(node: UiNode): TextLayoutResult? {
        val action = node.get(SemanticsActions.GetTextLayoutResult)?.action ?: return null
        return device.main.run {
            val results = ArrayList<TextLayoutResult>()
            if (action(results)) results.firstOrNull() else null
        }
    }

    private fun composeRoots(): List<SemanticsNode> {
        val rule = rule()
        return rule.runWithoutImplicitWait {
            rule.onAllNodes(isRoot(), useUnmergedTree = true).fetchSemanticsNodes(atLeastOneRootRequired = false)
        }
    }

    private fun rule(): ComposeTestRule = checkNotNull(compose) { "without Compose's test rule only the views are read (views = true)" }

    /**
     * The roots of the app's activity read from its views: on the emulator's main thread, and while
     * a window of the platform in front pauses the activity (the
     * permission dialog for notifications at a download, Android 13 and later): the activity is
     * still on the screen under the dialog's scrim, and the platform goes on drawing it, but
     * Compose's test API reads only the roots of a resumed activity (emulator round 6, package
     * 39's finding). They are read from the activity's views; none while it is stopped or ends.
     */
    private fun behind(): List<SemanticsNode> {
        val activity = device.process.activity ?: return emptyList()
        return device.main.run {
            val shown = activity.lifecycle.currentState.isAtLeast(Lifecycle.State.STARTED)
            if (activity.isFinishing || activity.isDestroyed || !shown) {
                emptyList()
            } else {
                val found = ArrayList<ViewRootForTest>()
                collect(activity.window.decorView, found)
                found.map { it.semanticsOwner.unmergedRootSemanticsNode }
            }
        }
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

    private fun collect(view: View, into: MutableList<ViewRootForTest>) {
        if (view is ViewRootForTest) {
            into.add(view)
            return
        }
        if (view is ViewGroup) for (i in 0 until view.childCount) collect(view.getChildAt(i), into)
    }
}
