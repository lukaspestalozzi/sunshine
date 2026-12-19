package sunshine.harness.ui

import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.SemanticsPropertyKey
import sunshine.harness.run.ScenarioRun
import sunshine.harness.side.UiNode
import sunshine.harness.side.UiWindow
import sunshine.harness.side.local.LocalNode

/**
 * The semantics reader (design D6.2): the app as both runs read it, from Compose's semantics tree
 * of every window of the app, unmerged: test ids (test tags), texts, roles, states, the readable
 * states of STEPS.md 10.3 as the app's own semantics properties, and bounds on the screen in px,
 * turned into pt by the screen's density. It reads the tree as it is, at idle; it never waits and
 * never triggers Compose's own synchronisation (the harness has its own idle, D5.3).
 */
class Tree(private val run: ScenarioRun) {
    /** The app's windows, in the order in which they were created (the activity's first, dialogs later). */
    fun windows(): List<UiWindow> = run.ui.windows()

    /** Compose's roots of [windows]. */
    @Deprecated("Read the windows' roots as UiNode through windows() (change emulator-driver, S2-D2).")
    fun roots(): List<SemanticsNode> = windows().map { (it.root as LocalNode).sn }

    /** True when the app's activity is on the screen behind a window of the platform, which takes the taps. */
    fun behindPlatform(): Boolean = run.ui.behindPlatform()

    /** Every node of every window, depth first, in the tree's order (the reading order). */
    fun nodes(): List<Node> = windows().flatMap { Node(it.root, this).withDescendants() }

    /** The nodes that carry the test id [id]. */
    fun byId(id: String): List<Node> = nodes().filter { it.id == id }

    /** px per pt. */
    val density: Float get() = run.device.screen.density

    /** The tree as text, for the artifacts of a failed scenario (DX-5). */
    fun describe(): String = buildString {
        for (window in windows()) {
            appendLine("window ${window.index}")
            describe(Node(window.root, this@Tree), 1)
        }
    }

    private fun StringBuilder.describe(node: Node, depth: Int) {
        append("  ".repeat(depth))
        append(node.id?.let { "#$it" } ?: "-")
        val text = node.ownText()
        if (text.isNotEmpty()) append(" \"").append(text.joinToString(" | ")).append('"')
        append(' ').append(node.describeBounds())
        if (node.hidden) append(" hidden")
        val states = node.ui.entries.filter { (name, _) ->
            name !in DESCRIBED
        }.joinToString(", ") { (name, value) -> "$name=$value" }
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
    /** The node as the app's side reads it. */
    val ui: UiNode,
    private val tree: Tree
) {
    internal constructor(sn: SemanticsNode, window: Int, tree: Tree) : this(LocalNode(sn, window), tree)

    /** Compose's node. */
    @Deprecated("Read the node through ui (change emulator-driver, S2-D2).")
    val sn: SemanticsNode get() = (ui as LocalNode).sn

    /** The window it belongs to, by its index in [Tree.windows]. */
    val window: Int get() = ui.window

    /** Compose's id of the node; unique within its window. */
    val semanticsId: Int get() = ui.semanticsId

    /** The node it lies in, or null for a window's root. */
    val parent: Node? get() = ui.parent?.let { Node(it, tree) }

    /** Its test id (STEPS.md 10.2), or null. */
    val id: String? get() = ui.get(SemanticsProperties.TestTag)

    /** Its children, in the tree's order. */
    val children: List<Node> get() = ui.children.map { Node(it, tree) }

    /** Itself and every descendant, depth first. */
    fun withDescendants(): List<Node> = listOf(this) + children.flatMap { it.withDescendants() }

    /** True when [other] is this node or lies inside it. */
    fun contains(other: Node): Boolean {
        var n: UiNode? = other.ui
        while (n != null) {
            if (n.semanticsId == ui.semanticsId && n.window == ui.window) return true
            n = n.parent
        }
        return false
    }

    /** A semantics property of the node, such as a readable state of 10.3, or null. */
    fun <T> state(key: SemanticsPropertyKey<T>): T? = ui.get(key)

    /** Whether the node carries the property [key] at all. */
    fun has(key: SemanticsPropertyKey<*>): Boolean = ui.has(key)

    /**
     * Its own text: an editable field's text, or, while the field is empty, nothing (its
     * placeholder is a node below it); else the text it draws, one entry per block.
     */
    fun ownText(): List<String> {
        val editable = ui.get(SemanticsProperties.EditableText)?.text
        if (editable != null) return if (editable.isEmpty()) emptyList() else listOf(editable)
        return ui.get(SemanticsProperties.Text)?.map { it.text } ?: emptyList()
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
            val p = ui.positionOnScreen
            return Rect(p.x, p.y, p.x + ui.sizePx.width, p.y + ui.sizePx.height)
        }

    /** The part of it that its window shows, on the screen in px (clipped by its ancestors and its window); empty when none. */
    val visiblePx: Rect
        get() {
            val inWindow = ui.boundsInWindow
            val offset = ui.positionOnScreen - ui.positionInWindow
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
        get() = ui.sizePx.width <= 0 || ui.sizePx.height <= 0 || has(SemanticsProperties.HideFromAccessibility) || invisible() ||
            ui.transparent

    @Suppress("DEPRECATION")
    private fun invisible(): Boolean = has(SemanticsProperties.InvisibleToUser)

    override fun toString(): String = id?.let { "`#$it`" } ?: "`${visibleText()}`"

    companion object {
        /** Every run of white space made one space, the ends trimmed (3.4). */
        fun normalize(text: String): String = text.replace(Regex("\\s+"), " ").trim()
    }
}
