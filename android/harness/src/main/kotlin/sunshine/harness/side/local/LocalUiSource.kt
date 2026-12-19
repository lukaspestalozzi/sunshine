package sunshine.harness.side.local

import android.os.Looper
import android.view.View
import android.view.ViewGroup
import androidx.compose.ui.platform.ViewRootForTest
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.junit4.ComposeTestRule
import androidx.compose.ui.text.TextLayoutResult
import androidx.lifecycle.Lifecycle
import sunshine.harness.device.Device
import sunshine.harness.side.Coverage
import sunshine.harness.side.FontRef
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
class LocalUiSource(private val device: Device, private val compose: ComposeTestRule) : UiSource {
    override fun windows(): List<UiWindow> = roots().mapIndexed { index, root -> UiWindow(index, LocalNode(root, index)) }

    /**
     * The roots of the app's windows, in the order in which they were created (the activity's
     * first, dialogs later); those of the activity behind a window of the platform ([behind])
     * when Compose's test API finds none.
     */
    private fun roots(): List<SemanticsNode> = if (onEmulatorsMainThread()) behind() else composeRoots().ifEmpty { behind() }

    /**
     * On the emulator's main thread (step 239's judgement right after a frame, [sunshine.harness.app.Frames])
     * Compose's test API is not called, since it synchronises with the main thread: the roots come
     * from the activity's views, as [behind] reads them. On the JVM the test itself runs on the main thread.
     */
    private fun onEmulatorsMainThread(): Boolean = device.kind == Device.Kind.EMULATOR && Looper.myLooper() == Looper.getMainLooper()

    override fun behindPlatform(): Boolean = composeRoots().isEmpty() && behind().isNotEmpty()

    override fun textLayout(node: UiNode): UiTextLayout? = layoutOf(node)?.let { LocalText.reduce(it) }

    override fun renderText(node: UiNode, fonts: List<FontRef>): Coverage {
        val layout = layoutOf(node) ?: throw IllegalStateException("$node has no text layout")
        val bundled = Fonts.bundled(device)
        val files = fonts.map { ref ->
            bundled.firstOrNull { it.name == ref.name } ?: throw IllegalArgumentException("no bundled font file $ref")
        }
        return device.main.run { LocalText.render(device.process.app, layout, files) }
    }

    /** The node's text layout, as Compose's semantics give it; read on the main thread. */
    private fun layoutOf(node: UiNode): TextLayoutResult? {
        val action = node.get(SemanticsActions.GetTextLayoutResult)?.action ?: return null
        return device.main.run {
            val results = ArrayList<TextLayoutResult>()
            if (action(results)) results.firstOrNull() else null
        }
    }

    private fun composeRoots(): List<SemanticsNode> = compose.runWithoutImplicitWait {
        compose.onAllNodes(isRoot(), useUnmergedTree = true).fetchSemanticsNodes(atLeastOneRootRequired = false)
    }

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

    private fun collect(view: View, into: MutableList<ViewRootForTest>) {
        if (view is ViewRootForTest) {
            into.add(view)
            return
        }
        if (view is ViewGroup) for (i in 0 until view.childCount) collect(view.getChildAt(i), into)
    }
}
