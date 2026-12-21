package sunshine.harness.ui

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.semantics.SemanticsActions
import sunshine.harness.run.ScenarioRun
import sunshine.harness.run.StepFailed
import sunshine.harness.run.Target
import sunshine.harness.side.TouchEvent
import sunshine.harness.side.TouchStep
import sunshine.harness.side.UiAction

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
    private val locate: Locate get() = Locate(tree)

    /** Every element that [target] names, inside [within] when given; for an id, every carrier. */
    fun all(target: Target, within: Node? = null): List<Node> = locate.all(target, within)

    /** The one element that [target] names, or null when there is none; fails when there are several. */
    fun oneOrNull(target: Target, within: Node? = null): Node? = locate.oneOrNull(target, within)

    /** The one element that [target] names; fails when there is none or several. */
    fun one(target: Target, within: Node? = null): Node = locate.one(target, within)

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
            val name = node.toString()
            scrollIntoView(target)
            run.waitIdle()
            target = refind(node) ?: throw StepFailed("$name is no longer on the screen after scrolling it into view")
            visible = tappable(target) ?: throw StepFailed("$name cannot be tapped: no part of it is on the screen, also after scrolling")
        }
        tapAt(target.window, visible.center)
    }

    /** A tap at [screenPx], a position on the screen in px, into the window [window]. */
    fun tapAt(window: Int, screenPx: Offset) {
        if (tree.behindPlatform()) {
            throw StepFailed("the app's activity is behind a window of the platform (a permission dialog), which takes the tap")
        }
        if (tree.windows().getOrNull(window) == null) throw StepFailed("the window $window is gone")
        run.appCode {
            run.device.fingerDown()
            run.ui.touch(window, listOf(TouchStep(0, TouchEvent.Click(screenPx))))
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

    private fun refind(node: Node): Node? = tree.nodes().firstOrNull { it.semanticsId == node.semanticsId && it.window == node.window }

    /** Scrolls the nearest scrolling ancestor of [node] by the least amount that brings it into view. */
    private fun scrollIntoView(node: Node) {
        var ancestor: Node? = node.parent
        while (ancestor != null && !ancestor.has(SemanticsActions.ScrollBy)) ancestor = ancestor.parent
        val scroller =
            ancestor ?: throw StepFailed("$node cannot be tapped: no part of it is on the screen, and nothing scrolls it into view")
        val viewport = scroller.ui.boundsInWindow
        val bounds = node.ui.positionInWindow.let { Rect(it.x, it.y, it.x + node.ui.sizePx.width, it.y + node.ui.sizePx.height) }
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
        val name = node.toString()
        run.appCode { run.ui.perform(scroller.ui, UiAction.ScrollBy(dx, dy)) }
            ?: throw StepFailed("the scrolling element of $name cannot scroll")
    }
}

/**
 * The targets' resolution over one reading of the tree (STEPS.md 3.3): what [Find] does without
 * touching the app, so that the agent can resolve targets too (change emulator-driver, O4).
 */
class Locate(private val tree: Tree) {
    /** Every element that [target] names, inside [within] when given; for an id, every carrier. */
    fun all(target: Target, within: Node? = null): List<Node> {
        val nodes = within?.withDescendants() ?: tree.nodes()
        return when (target) {
            is Target.Id -> nodes.filter { it.id == target.id }

            is Target.Text -> {
                val matches = nodes.filter { it.visibleText() == target.text }
                matches.filter { m -> matches.none { other -> other !== m && other.semanticsId != m.semanticsId && m.contains(other) } }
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
}
