package sunshine.harness.ui

import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import sunshine.harness.run.RoleWord
import sunshine.harness.run.ScenarioRun
import sunshine.harness.side.UiNode

/**
 * What the platform's screen reader is told about an element (steps 120, 185 to 188, 190), read
 * from Compose's semantics tree as TalkBack receives it through Compose's accessibility delegate,
 * on the JVM and on the emulator alike (design D6.2).
 *
 * - **The accessible element** of a target is the node that carries its test id when that node
 *   speaks for itself (it merges its descendants, has an action, a role, a text or a
 *   description); else, when the id sits on a wrapper, the one node inside it that does.
 * - **Merged semantics**: a node that merges its descendants (`mergeDescendants`, every clickable)
 *   is one element for TalkBack, with the texts, descriptions and actions of every descendant
 *   that does not merge its own; this reader merges as Compose's `SemanticsNode.mergeConfig` does.
 * - **The name** (LOOK-5) is what TalkBack reads first: the merged content descriptions, joined by
 *   `, `; without one, the merged texts (an editable field's text included), joined by `, `.
 * - **The value** is the state description (`stateDescription`, which Compose passes on as the
 *   node's state description); a text field without one: its text.
 * - **The role** (step 187): `a button`, `a switch` by Compose's `Role`; `a slider` and `an
 *   adjustable control` by a range with the action that sets it (Compose then announces an
 *   `android.widget.SeekBar`, which TalkBack adjusts by swiping up and down: Android has no
 *   separate role for an adjustable control); `a link` by a link in its text (a `LinkAnnotation`,
 *   which Compose passes on as a span TalkBack announces as a link); `a heading` by `heading()`;
 *   `a text field` by an editable text; `a group of single choices` by `selectableGroup()`.
 * - **The actions** (step 188): the labels of the custom accessibility actions, which TalkBack
 *   lists in its actions menu.
 * - **A live region** (step 190): `liveRegion` on the element, on an ancestor (TalkBack announces
 *   a change anywhere inside a live region) or on a node inside it.
 * - **Controls** (step 120): every node that reacts to a tap (a click or long-click action), is
 *   focusable, or is announced as a button, link, switch, slider or text field, and is not inside
 *   another such node (a link inside its text is the text's). A tap handler without semantics (a
 *   bare `pointerInput`) is invisible to TalkBack and to this reader.
 */
class A11y(private val run: ScenarioRun) {
    /** The label that a screen reader reads for [node] (step 185): its accessible name. */
    fun label(node: Node): String = name(node)

    /** The accessible element of [node]: the node itself, or the one node inside it that speaks for it. */
    fun element(node: Node): Node {
        if (speaks(node.ui)) return node
        val inside = topSpeakers(node.ui)
        return if (inside.size == 1) Node(inside[0], run.tree) else node
    }

    /** The accessible name of [node] (step 185). */
    fun name(node: Node): String {
        val heard = merged(element(node).ui)
        val descriptions = heard.flatMap {
            it.get(SemanticsProperties.ContentDescription) ?: emptyList()
        }.filter { it.isNotBlank() }
        if (descriptions.isNotEmpty()) return descriptions.joinToString(", ")
        val texts = heard.flatMap { n ->
            val editable = n.get(SemanticsProperties.EditableText)?.text
            (if (editable != null) listOf(editable) else emptyList()) +
                (n.get(SemanticsProperties.Text)?.map { it.text } ?: emptyList())
        }.filter { it.isNotBlank() }
        return texts.joinToString(", ")
    }

    /** The accessible value of [node] (step 186), or null when it has none. */
    fun value(node: Node): String? {
        val heard = merged(element(node).ui)
        heard.firstNotNullOfOrNull { it.get(SemanticsProperties.StateDescription) }?.let { return it }
        return heard.firstNotNullOfOrNull { it.get(SemanticsProperties.EditableText)?.text }
    }

    /** Whether [node] is announced as [role] (step 187). */
    fun announcedAs(node: Node, role: RoleWord): Boolean {
        val e = element(node).ui
        return when (role) {
            RoleWord.BUTTON -> e.get(SemanticsProperties.Role) == Role.Button

            RoleWord.SWITCH -> e.get(SemanticsProperties.Role) == Role.Switch

            RoleWord.SLIDER, RoleWord.ADJUSTABLE -> adjustable(e)

            RoleWord.LINK -> link(e)

            RoleWord.HEADING -> merged(e).any { it.has(SemanticsProperties.Heading) }

            RoleWord.TEXT_FIELD -> textField(e)

            // A group is a container: the node with the id carries it, whatever speaks inside.
            RoleWord.SINGLE_CHOICES -> node.has(SemanticsProperties.SelectableGroup) ||
                e.has(SemanticsProperties.SelectableGroup)
        }
    }

    /** How [node] is announced, in the words of `{role}`, for failure messages. */
    fun describeRole(node: Node): String {
        val e = element(node)
        val words = RoleWord.entries.filter { it != RoleWord.ADJUSTABLE && announcedAs(e, it) }.map { it.words }
        val role = e.state(SemanticsProperties.Role)
        return when {
            words.isNotEmpty() -> words.joinToString(" and ")
            role != null -> "the role $role"
            else -> "no role"
        }
    }

    /** The labels of the accessibility actions that [node] offers (step 188), in order. */
    fun actions(node: Node): List<String> =
        merged(element(node).ui).flatMap { n -> n.get(SemanticsActions.CustomActions)?.map { it.label } ?: emptyList() }

    /**
     * The live region that announces a change of [node] (step 190): its own, else an
     * ancestor's, else that of a node inside it; null when none.
     */
    fun liveRegion(node: Node): LiveRegionMode? {
        node.state(SemanticsProperties.LiveRegion)?.let { return it }
        var p: UiNode? = node.ui.parent
        while (p != null) {
            p.get(SemanticsProperties.LiveRegion)?.let { return it }
            p = p.parent
        }
        return node.withDescendants().firstNotNullOfOrNull { it.state(SemanticsProperties.LiveRegion) }
    }

    /** Whether [node] reacts to a tap, can take the focus, or is announced as a control (step 120). */
    fun isControl(node: Node): Boolean {
        val n = node.ui
        if (n.has(SemanticsActions.OnClick) || n.has(SemanticsActions.OnLongClick)) return true
        if (n.has(SemanticsProperties.Focused) || n.has(SemanticsActions.RequestFocus)) return true
        val role = n.get(SemanticsProperties.Role)
        if (role != null && role in CONTROL_ROLES) return true
        if (n.has(SemanticsProperties.LinkTestMarker)) return true
        val text = n.get(SemanticsProperties.Text)
        if (text != null && text.any { it.getLinkAnnotations(0, it.length).isNotEmpty() }) return true
        return adjustable(n) || textField(n)
    }

    /** Every control on the screen (step 120), in the tree's order: shown, in every window. */
    fun controls(): List<Node> {
        val all = run.tree.nodes().filter { isControl(it) && !hiddenWithAncestors(it) }
        // A control inside another (a link's span inside its text, a button's icon) is part of it.
        return all.filter { inner ->
            all.none { outer ->
                outer !== inner && outer.window == inner.window && outer.contains(inner) &&
                    outer.semanticsId != inner.semanticsId
            }
        }
    }

    /**
     * The nodes that TalkBack hears as one element at [node]: itself and, when it merges its
     * descendants, every descendant up to the next one that merges its own (as Compose's
     * `SemanticsNode.mergeConfig`), in the tree's order.
     */
    fun merged(node: UiNode): List<UiNode> {
        val out = arrayListOf(node)
        if (node.mergesDescendants) collect(node, out)
        return out
    }

    private fun collect(node: UiNode, out: MutableList<UiNode>) {
        if (node.clearsSemantics) return
        for (child in node.children) {
            if (child.mergesDescendants) continue
            out.add(child)
            collect(child, out)
        }
    }

    private fun adjustable(n: UiNode): Boolean =
        n.get(SemanticsProperties.ProgressBarRangeInfo) != null && n.has(SemanticsActions.SetProgress)

    private fun textField(n: UiNode): Boolean = n.has(SemanticsProperties.EditableText) || n.has(SemanticsActions.SetText)

    private fun link(node: UiNode): Boolean {
        val all = listOf(node) + descendants(node)
        return all.any { n ->
            n.has(SemanticsProperties.LinkTestMarker) ||
                (n.get(SemanticsProperties.Text)?.any { it.getLinkAnnotations(0, it.length).isNotEmpty() } ?: false)
        }
    }

    private fun descendants(node: UiNode): List<UiNode> = node.children.flatMap { listOf(it) + descendants(it) }

    /** Whether TalkBack would treat [node] as an element of its own. */
    private fun speaks(node: UiNode): Boolean = node.mergesDescendants ||
        node.has(SemanticsActions.OnClick) ||
        node.has(SemanticsProperties.Role) ||
        node.has(SemanticsProperties.ContentDescription) ||
        node.has(SemanticsProperties.Text) ||
        node.has(SemanticsProperties.EditableText) ||
        node.has(SemanticsProperties.StateDescription) ||
        node.has(SemanticsProperties.ProgressBarRangeInfo) ||
        node.has(SemanticsActions.CustomActions)

    /** The outermost nodes inside [node] that speak for themselves. */
    private fun topSpeakers(node: UiNode): List<UiNode> = node.children.flatMap { if (speaks(it)) listOf(it) else topSpeakers(it) }

    companion object {
        private val CONTROL_ROLES = setOf(Role.Button, Role.Switch, Role.Checkbox, Role.RadioButton, Role.Tab, Role.DropdownList)

        /** Hidden (step 100): the node, or one of its ancestors, is hidden. */
        fun hiddenWithAncestors(node: Node): Boolean {
            if (node.hidden) return true
            var n = node.ui.parent
            while (n != null) {
                @Suppress("DEPRECATION")
                if (n.has(SemanticsProperties.HideFromAccessibility) || n.has(SemanticsProperties.InvisibleToUser)) return true
                n = n.parent
            }
            return false
        }
    }
}
