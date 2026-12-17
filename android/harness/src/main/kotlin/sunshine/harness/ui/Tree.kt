package sunshine.harness.ui

import android.os.Looper
import android.view.View
import android.view.ViewGroup
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.platform.ViewRootForTest
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.SemanticsPropertyKey
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.test.isRoot
import androidx.lifecycle.Lifecycle
import sunshine.harness.device.Device
import sunshine.harness.run.ScenarioRun

/**
 * The semantics reader (design D6.2): the app as both runs read it, from Compose's semantics tree
 * of every window of the app, unmerged: test ids (test tags), texts, roles, states, the readable
 * states of STEPS.md 10.3 as the app's own semantics properties, and bounds on the screen in px,
 * turned into pt by the screen's density. It reads the tree as it is, at idle; it never waits and
 * never triggers Compose's own synchronisation (the harness has its own idle, D5.3).
 */
class Tree(private val run: ScenarioRun) {
    /**
     * The roots of the app's windows, in the order in which they were created (the activity's
     * first, dialogs later); those of the activity behind a window of the platform ([behind])
     * when Compose's test API finds none.
     */
    fun roots(): List<SemanticsNode> = if (onEmulatorsMainThread()) behind() else composeRoots().ifEmpty { behind() }

    /**
     * On the emulator's main thread (step 239's judgement right after a frame, [sunshine.harness.app.Frames])
     * Compose's test API is not called, since it synchronises with the main thread: the roots come
     * from the activity's views, as [behind] reads them. On the JVM the test itself runs on the main thread.
     */
    private fun onEmulatorsMainThread(): Boolean = run.device.kind == Device.Kind.EMULATOR && Looper.myLooper() == Looper.getMainLooper()

    /** True when the app's activity is on the screen behind a window of the platform, which takes the taps. */
    fun behindPlatform(): Boolean = composeRoots().isEmpty() && behind().isNotEmpty()

    private fun composeRoots(): List<SemanticsNode> = run.compose.runWithoutImplicitWait {
        run.compose.onAllNodes(isRoot(), useUnmergedTree = true).fetchSemanticsNodes(atLeastOneRootRequired = false)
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
        val activity = run.device.process.activity ?: return emptyList()
        return run.device.main.run {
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

    /** Every node of every window, depth first, in the tree's order (the reading order). */
    fun nodes(): List<Node> = roots().flatMapIndexed { index, root -> Node(root, index, this).withDescendants() }

    /** The nodes that carry the test id [id]. */
    fun byId(id: String): List<Node> = nodes().filter { it.id == id }

    /** px per pt. */
    val density: Float get() = run.device.screen.density

    /** The tree as text, for the artifacts of a failed scenario (DX-5). */
    fun describe(): String = buildString {
        for ((index, root) in roots().withIndex()) {
            appendLine("window $index")
            describe(Node(root, index, this@Tree), 1)
        }
    }

    private fun StringBuilder.describe(node: Node, depth: Int) {
        append("  ".repeat(depth))
        append(node.id?.let { "#$it" } ?: "-")
        val text = node.ownText()
        if (text.isNotEmpty()) append(" \"").append(text.joinToString(" | ")).append('"')
        append(' ').append(node.describeBounds())
        if (node.hidden) append(" hidden")
        val states = node.sn.config.filter { (key, _) ->
            key.name !in DESCRIBED
        }.joinToString(", ") { (key, value) -> "${key.name}=$value" }
        if (states.isNotEmpty()) append(" {").append(states).append('}')
        appendLine()
        for (child in node.children) describe(child, depth + 1)
    }

    private companion object {
        val DESCRIBED = setOf("TestTag", "Text", "EditableText")
    }
}

/** One element: a node of the unmerged semantics tree. */
class Node internal constructor(
    /** Compose's node. */
    val sn: SemanticsNode,
    /** The window it belongs to, by its index in [Tree.roots]. */
    val window: Int,
    private val tree: Tree
) {
    /** Its test id (STEPS.md 10.2), or null. */
    val id: String? get() = sn.config.getOrNull(SemanticsProperties.TestTag)

    /** Its children, in the tree's order. */
    val children: List<Node> get() = sn.children.map { Node(it, window, tree) }

    /** Itself and every descendant, depth first. */
    fun withDescendants(): List<Node> = listOf(this) + children.flatMap { it.withDescendants() }

    /** True when [other] is this node or lies inside it. */
    fun contains(other: Node): Boolean {
        var n: SemanticsNode? = other.sn
        while (n != null) {
            if (n.id == sn.id && n.root === sn.root) return true
            n = n.parent
        }
        return false
    }

    /** A semantics property of the node, such as a readable state of 10.3, or null. */
    fun <T> state(key: SemanticsPropertyKey<T>): T? = sn.config.getOrNull(key)

    /** Whether the node carries the property [key] at all. */
    fun has(key: SemanticsPropertyKey<*>): Boolean = sn.config.contains(key)

    /**
     * Its own text: an editable field's text, or, while the field is empty, nothing (its
     * placeholder is a node below it); else the text it draws, one entry per block.
     */
    fun ownText(): List<String> {
        val editable = sn.config.getOrNull(SemanticsProperties.EditableText)?.text
        if (editable != null) return if (editable.isEmpty()) emptyList() else listOf(editable)
        return sn.config.getOrNull(SemanticsProperties.Text)?.map { it.text } ?: emptyList()
    }

    /**
     * Its visible text (STEPS.md 3.4): its own text and its descendants', in reading order, each
     * part trimmed, joined by one space, every run of white space made one space. A link inside a
     * line of text is no part of its own: the line's text holds it as drawn.
     */
    fun visibleText(): String = normalize(parts().joinToString(" "))

    private fun parts(): List<String> {
        val own = ownText()
        val below = children.filter { !(own.isNotEmpty() && it.has(SemanticsProperties.LinkTestMarker)) }.flatMap { it.parts() }
        return (own + below).map { it.trim() }.filter { it.isNotEmpty() }
    }

    /** Its bounds on the screen in px, unclipped. */
    val boundsPx: Rect
        get() {
            val p = sn.positionOnScreen
            return Rect(p.x, p.y, p.x + sn.size.width, p.y + sn.size.height)
        }

    /** The part of it that its window shows, on the screen in px (clipped by its ancestors and its window); empty when none. */
    val visiblePx: Rect
        get() {
            val inWindow = sn.boundsInWindow
            val offset = sn.positionOnScreen - sn.positionInWindow
            return inWindow.translate(offset)
        }

    /** Its bounds on the screen in pt. */
    val boundsPt: Rect get() = boundsPx.let {
        Rect(
            it.left / tree.density,
            it.top / tree.density,
            it.right / tree.density,
            it.bottom / tree.density
        )
    }

    /** Its bounds in pt as messages name them: `[left, top, right, bottom pt]`. */
    fun describeBounds(): String = boundsPt.let {
        "[%.1f, %.1f, %.1f, %.1f pt]".format(java.util.Locale.ROOT, it.left, it.top, it.right, it.bottom)
    }

    /**
     * Hidden (step 100): without size, hidden from the user by its semantics, or drawn fully
     * transparent.
     */
    val hidden: Boolean
        get() = sn.size.width <= 0 || sn.size.height <= 0 || has(SemanticsProperties.HideFromAccessibility) || invisible() || transparent()

    @Suppress("DEPRECATION")
    private fun invisible(): Boolean = has(SemanticsProperties.InvisibleToUser)

    private fun transparent(): Boolean = try {
        TRANSPARENT?.invoke(sn) as? Boolean ?: false
    } catch (e: ReflectiveOperationException) {
        false
    }

    override fun toString(): String = id?.let { "`#$it`" } ?: "`${visibleText()}`"

    companion object {
        /** Every run of white space made one space, the ends trimmed (3.4). */
        fun normalize(text: String): String = text.replace(Regex("\\s+"), " ").trim()

        /** Compose's own test of an element drawn with alpha 0 (not public API: read where it exists). */
        private val TRANSPARENT = try {
            SemanticsNode::class.java.getMethod("isTransparent\$ui_release")
        } catch (e: NoSuchMethodException) {
            try {
                SemanticsNode::class.java.getMethod("isTransparent\$androidx_compose_ui_ui")
            } catch (e: NoSuchMethodException) {
                null
            }
        }
    }
}
