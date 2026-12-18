package sunshine.harness.ui

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.test.click
import androidx.compose.ui.test.isRoot
import androidx.compose.ui.test.performTouchInput
import sunshine.harness.run.ScenarioRun
import sunshine.harness.run.StepFailed
import sunshine.harness.run.Target

/**
 * Finding the elements that a `{target}` names (STEPS.md 3.2, 3.4) and tapping them (step 79).
 *
 * - `#<id>`: the element that carries the test id; two elements with one id fail.
 * - A visible text: the innermost element on the screen whose whole visible text (3.4) it is;
 *   it must be unique.
 * - `in {target}`: the second target narrows where the first is looked for.
 *
 * Touches go into the window's root through Compose's test input, at a screen position computed
 * here, never through an element's own click action: a covered element or one outside the screen
 * cannot be tapped (design D6.2).
 */
class Find(private val run: ScenarioRun) {
    private val tree: Tree get() = run.tree

    /** Every element that [target] names, inside [within] when given; for an id, every carrier. */
    fun all(target: Target, within: Node? = null): List<Node> {
        val nodes = within?.withDescendants() ?: tree.nodes()
        return when (target) {
            is Target.Id -> nodes.filter { it.id == target.id }

            is Target.Text -> {
                val matches = nodes.filter { it.visibleText() == target.text }
                matches.filter { m -> matches.none { other -> other !== m && other.sn.id != m.sn.id && m.contains(other) } }
            }
        }
    }

    /** The one element that [target] names, or null when there is none; fails when there are several. */
    fun oneOrNull(target: Target, within: Node? = null): Node? {
        val found = all(target, within)
        if (found.size > 1) {
            throw StepFailed(
                "$target names ${found.size} elements${within?.let { " in $it" } ?: ""}, and must name one: " +
                    found.joinToString("; ") { "${it.id?.let { id -> "#$id " } ?: ""}at ${it.describeBounds()}" }
            )
        }
        return found.firstOrNull()
    }

    /** The one element that [target] names; fails when there is none or several. */
    fun one(target: Target, within: Node? = null): Node =
        oneOrNull(target, within) ?: throw StepFailed("no element $target${within?.let { " in $it" } ?: ""} on the screen")

    /** The element of `{target}( in {target})`. */
    fun resolve(target: Target, inTarget: Target?): Node = one(target, inTarget?.let { one(it) })

    /**
     * Taps [node] (step 79): at the centre of its part that can be tapped where it is; when no
     * part of it can, it is first scrolled into view by the least scrolling, through its
     * scrolling ancestor, and then tapped.
     */
    fun tap(node: Node) {
        var target = node
        var visible = tappable(target)
        if (visible == null) {
            scrollIntoView(target)
            run.waitIdle()
            target = refind(node) ?: throw StepFailed("$node is no longer on the screen after scrolling it into view")
            visible = tappable(target) ?: throw StepFailed("$node cannot be tapped: no part of it is on the screen, also after scrolling")
        }
        tapAt(target.window, visible.center)
    }

    /** A tap at [screenPx], a position on the screen in px, into the window [window]. */
    fun tapAt(window: Int, screenPx: Offset) {
        if (tree.behindPlatform()) {
            throw StepFailed("the app's activity is behind a window of the platform (a permission dialog), which takes the tap")
        }
        val roots = tree.roots()
        val root = roots.getOrNull(window) ?: throw StepFailed("the window $window is gone")
        val local = screenPx - root.positionOnScreen
        run.appCode {
            run.device.fingerDown()
            run.compose.runWithoutImplicitWait {
                run.compose.onAllNodes(isRoot(), useUnmergedTree = true)[window].performTouchInput { click(local) }
            }
        }
    }

    /** The part of [node] that can be tapped where it is, on the screen in px, or null. */
    fun tappable(node: Node): Rect? {
        val visible = node.visiblePx
        if (visible.width <= 0f || visible.height <= 0f) return null
        val screen = Rect(0f, 0f, run.device.screen.widthPx.toFloat(), run.device.screen.heightPx.toFloat())
        val onScreen = visible.intersect(screen)
        return if (onScreen.width > 0f && onScreen.height > 0f) onScreen else null
    }

    private fun refind(node: Node): Node? = tree.nodes().firstOrNull { it.sn.id == node.sn.id && it.window == node.window }

    /** Scrolls the nearest scrolling ancestor of [node] by the least amount that brings it into view. */
    private fun scrollIntoView(node: Node) {
        var ancestor: SemanticsNode? = node.sn.parent
        while (ancestor != null && !ancestor.config.contains(SemanticsActions.ScrollBy)) ancestor = ancestor.parent
        val scroller =
            ancestor ?: throw StepFailed("$node cannot be tapped: no part of it is on the screen, and nothing scrolls it into view")
        val viewport = scroller.boundsInWindow
        val bounds = node.sn.positionInWindow.let { Rect(it.x, it.y, it.x + node.sn.size.width, it.y + node.sn.size.height) }
        val dy = when {
            bounds.top < viewport.top -> bounds.top - viewport.top
            bounds.bottom > viewport.bottom -> minOf(bounds.bottom - viewport.bottom, bounds.top - viewport.top)
            else -> 0f
        }
        val dx = when {
            bounds.left < viewport.left -> bounds.left - viewport.left
            bounds.right > viewport.right -> minOf(bounds.right - viewport.right, bounds.left - viewport.left)
            else -> 0f
        }
        val action = scroller.config[SemanticsActions.ScrollBy].action ?: throw StepFailed("the scrolling element of $node cannot scroll")
        // A semantics action measures and lays out: on the main thread only.
        run.appCode { run.device.main.run { action(dx, dy) } }
    }
}
