package sunshine.harness.ui

import android.view.View
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import java.util.Locale
import kotlin.math.max
import kotlin.math.min
import sunshine.app.testhook.TestIds
import sunshine.harness.run.ScenarioRun
import sunshine.harness.run.StepFailed
import sunshine.harness.run.Target

/**
 * Boxes on the screen (steps 124 to 133, 226 to 229), in pt (1 pt is 1 dp, SPEC 0.2), on the
 * screen's coordinates (its top left is 0, 0).
 *
 * - **Bounds** are an element's visible bounds (STEPS.md 6.11): the part of the node that its
 *   window shows, clipped by its ancestors (a scrolling element, a container) and its window, as
 *   Compose's semantics give it (`boundsInWindow`), shadows aside (Compose draws a shadow outside
 *   the node's bounds).
 * - **The touch target** (LOOK-5) of an element is the area in which a touch reaches it: Compose's
 *   touch bounds (`touchBoundsInRoot`: the bounds, grown to the platform's minimum touch target
 *   for an element that takes pointer input) of the element itself when it reacts to a touch (a
 *   tap, a long press, a slider, a scroll), else of the one element inside it that does; an
 *   element that neither does nor holds one has its bounds as its touch target. An element
 *   scrolled out of view, for which Compose gives no touch bounds, has its whole bounds grown to the
 *   platform's minimum touch target (`ViewConfiguration.minimumTouchTargetSize`) as Compose grows
 *   them: the touch target that it has when it is scrolled into view.
 * - **The window** is the app's window, the frame of its activity's root view; **the safe area**
 *   (VIEW-10) is the window less the insets of the system bars and the display cutout that the
 *   platform dispatches to that window.
 * - **The floating elements** are those of VIEW-10 that STEPS.md 6.11 lists, as far as they are
 *   shown (step 100's sense); **the crosshair's box** is the bounds of `#crosshair`.
 */
class Boxes(private val run: ScenarioRun) {
    private val density: Float get() = run.tree.density

    /** The box of [node] on the screen in pt: its visible bounds, as the layout steps measure them. */
    fun box(node: Node): Rect = toPt(node.visiblePx)

    /** [node]'s box, failing when the node is hidden or shows nothing. */
    fun shownBox(node: Node): Rect {
        if (A11y.hiddenWithAncestors(node)) throw StepFailed("$node is hidden, so it has no visible bounds")
        val b = box(node)
        if (b.width <= 0f || b.height <= 0f) throw StepFailed("$node shows nothing: its visible bounds are empty (${describe(b)})")
        return b
    }

    /** The one element of [target], shown, with its box in pt. */
    fun shown(target: Target): Pair<Node, Rect> {
        val node = run.find.oneOrNull(target) ?: throw StepFailed("$target is not on the screen")
        return node to shownBox(node)
    }

    /**
     * The box of [node] in pt as step 124 compares it: its visible bounds; but an element that lies
     * inside a scrolling element ([inScrolling]) is measured by its bounds in that element's
     * content, where the current scroll offset places them, clipped by nothing. "Visible bounds"
     * of an element in a scrolled-out part of a page are not defined by STEPS.md 6.11; step 100
     * counts such an element as shown, and checker c8 (`docs/generation/checks/c8.md`, STEPS.md
     * point 1) reads them so: "visible" as opposed to the touch target, so that the order of the
     * entries of a page taller than the window, such as `Settings` at 400 × 850 pt, can be read
     * without scrolling it. An element in view has the same box either way.
     */
    fun laidOut(node: Node): Rect = toPt(laidOutPx(node.sn))

    /** The one element of [target], shown, with its box as step 124 compares it ([laidOut]). */
    fun shownLaidOut(target: Target): Pair<Node, Rect> {
        val node = run.find.oneOrNull(target) ?: throw StepFailed("$target is not on the screen")
        if (A11y.hiddenWithAncestors(node)) throw StepFailed("$node is hidden, so it has no visible bounds")
        val b = laidOut(node)
        if (b.width <= 0f || b.height <= 0f) throw StepFailed("$node shows nothing: its visible bounds are empty (${describe(b)})")
        return node to b
    }

    /** The touch target of [node] in pt (see the class). */
    fun touch(node: Node): Rect {
        val toucher = if (touchable(node)) {
            node
        } else {
            val inside = node.withDescendants().drop(1).filter { touchable(it) && !A11y.hiddenWithAncestors(it) }
            val outer = inside.filter { i -> inside.none { o -> o !== i && o.contains(i) && o.sn.id != i.sn.id } }
            if (outer.size == 1) outer[0] else node
        }
        val sn = toucher.sn
        val offset = sn.positionOnScreen - sn.positionInRoot
        val inRoot = sn.touchBoundsInRoot
        if (inRoot.width > 0f && inRoot.height > 0f) return toPt(inRoot.translate(offset))
        // Out of view (scrolled away): Compose gives no touch bounds; its bounds grown as Compose
        // grows them, to the platform's minimum touch target, centred, when it reacts to a touch.
        val b = toucher.boundsPx
        if (!touchable(toucher)) return toPt(b)
        val min = sn.layoutInfo.viewConfiguration.minimumTouchTargetSize
        val dw = max(0f, (min.width.value * density - b.width) / 2)
        val dh = max(0f, (min.height.value * density - b.height) / 2)
        return toPt(Rect(b.left - dw, b.top - dh, b.right + dw, b.bottom + dh))
    }

    /** Whether [node] reacts to a touch of its own. */
    private fun touchable(node: Node): Boolean {
        val c = node.sn.config
        return c.contains(SemanticsActions.OnClick) || c.contains(SemanticsActions.OnLongClick) ||
            c.contains(SemanticsActions.SetProgress) || c.contains(SemanticsActions.ScrollBy)
    }

    /** The app's window on the screen, in pt. */
    fun window(): Rect = frame().first

    /** The safe area (VIEW-10) on the screen, in pt: the window less its insets of the system bars and the cutout. */
    fun safeArea(): Rect {
        val (w, insets) = frame()
        return Rect(w.left + insets.left, w.top + insets.top, w.right - insets.right, w.bottom - insets.bottom)
    }

    /** The window's frame in pt and its insets (left, top, right, bottom) in pt. */
    private fun frame(): Pair<Rect, Rect> {
        val activity = run.device.process.activity ?: throw StepFailed("the app has no window: it is not running")
        return run.device.main.run {
            val decor: View = activity.window.decorView
            val at = IntArray(2)
            decor.getLocationOnScreen(at)
            val window = Rect(at[0].toFloat(), at[1].toFloat(), (at[0] + decor.width).toFloat(), (at[1] + decor.height).toFloat())
            val all = ViewCompat.getRootWindowInsets(decor)
            val i = all?.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val insets = if (i == null) Rect.Zero else Rect(i.left.toFloat(), i.top.toFloat(), i.right.toFloat(), i.bottom.toFloat())
            toPt(window) to toPt(insets)
        }
    }

    /** The floating elements that are shown, by test id, in the order of STEPS.md 6.11. */
    fun floating(): List<Pair<String, Node>> = FLOATING.mapNotNull { id ->
        val node = run.find.oneOrNull(Target.Id(id)) ?: return@mapNotNull null
        if (A11y.hiddenWithAncestors(node)) return@mapNotNull null
        val b = box(node)
        if (b.width <= 0f || b.height <= 0f) null else id to node
    }

    /** The crosshair's box: the bounds of `#crosshair` (STEPS.md 6.11), in pt. */
    fun crosshairBox(): Rect {
        val node = run.find.oneOrNull(Target.Id(TestIds.CROSSHAIR)) ?: throw StepFailed("`#crosshair` is not on the screen")
        return shownBox(node)
    }

    /**
     * The content of the docked panel (step 130): the union of the visible bounds of the elements
     * inside [panel] that show something of their own (a test id, a text, an action), less those
     * that fill the whole panel (its background and layout containers).
     */
    fun contentOf(panel: Node): Rect? {
        val outer = box(panel)
        var union: Rect? = null
        for (n in panel.withDescendants().drop(1)) {
            if (A11y.hiddenWithAncestors(n)) continue
            val c = n.sn.config
            val own = n.id != null || n.ownText().isNotEmpty() || c.contains(SemanticsActions.OnClick) || A11y(run).isControl(n)
            if (!own) continue
            val b = box(n)
            if (b.width <= 0f || b.height <= 0f) continue
            if (same(b, outer)) continue
            union = union?.let { Rect(min(it.left, b.left), min(it.top, b.top), max(it.right, b.right), max(it.bottom, b.bottom)) } ?: b
        }
        return union
    }

    fun toPt(r: Rect): Rect = Rect(r.left / density, r.top / density, r.right / density, r.bottom / density)

    fun toPt(p: Offset): Offset = Offset(p.x / density, p.y / density)

    companion object {
        /** Sizes and distances are met within ±0.5 pt unless a step gives a tolerance (STEPS.md 6.11, 3.8). */
        const val EPS = 0.5f

        /** The floating elements of VIEW-10 (STEPS.md 6.11); `#slowed-notice` is the website's and never shown on Android. */
        val FLOATING = listOf(
            TestIds.COORDINATES_LABEL, TestIds.SETTINGS_BUTTON, TestIds.LOCATION_BUTTON, TestIds.ATTRIBUTION_BUTTON,
            TestIds.OVERLAY_TOGGLE, TestIds.OVERLAY_STATUS_CARD, TestIds.ATTRIBUTION, TestIds.FIRST_RUN_HINT,
            TestIds.DEBUG_BOX, TestIds.SUN_PANEL, TestIds.OFFLINE_NOTICE, "slowed-notice"
        )

        /**
         * How far apart [a] and [b] lie: the largest gap between them along x or y; negative when
         * they overlap (by the smaller overlap of the two axes, negated).
         */
        fun separation(a: Rect, b: Rect): Float {
            val gx = max(a.left - b.right, b.left - a.right)
            val gy = max(a.top - b.bottom, b.top - a.bottom)
            return max(gx, gy)
        }

        /** The gap by which [a] lies on [side] of [b] (negative: it reaches over the edge by that much). */
        fun gapOn(a: Rect, side: String, b: Rect): Float = when (side) {
            "above" -> b.top - a.bottom
            "below" -> a.top - b.bottom
            "left of" -> b.left - a.right
            "right of" -> a.left - b.right
            else -> throw IllegalArgumentException("no side $side")
        }

        /** Whether [a] and [b] share an area larger than the tolerance in both directions. */
        fun overlap(a: Rect, b: Rect): Boolean = separation(a, b) < -EPS

        /** Whether [inner] lies inside [outer] with at least [margin] to each edge, within the tolerance. */
        fun inside(outer: Rect, inner: Rect, margin: Float = 0f): Boolean =
            inner.left >= outer.left + margin - EPS && inner.top >= outer.top + margin - EPS &&
                inner.right <= outer.right - margin + EPS && inner.bottom <= outer.bottom - margin + EPS

        fun same(a: Rect, b: Rect): Boolean = kotlin.math.abs(a.left - b.left) <= EPS && kotlin.math.abs(a.top - b.top) <= EPS &&
            kotlin.math.abs(a.right - b.right) <= EPS && kotlin.math.abs(a.bottom - b.bottom) <= EPS

        /**
         * Whether [sn] lies inside a scrolling element: one of its ancestors has a scroll range
         * (Compose's `verticalScroll`, `horizontalScroll` and lazy lists give one).
         */
        fun inScrolling(sn: SemanticsNode): Boolean {
            var p = sn.parent
            while (p != null) {
                val c = p.config
                if (c.contains(SemanticsProperties.VerticalScrollAxisRange) || c.contains(SemanticsProperties.HorizontalScrollAxisRange)) {
                    return true
                }
                p = p.parent
            }
            return false
        }

        /**
         * [laidOut] in px on the screen: the node's bounds unclipped ([Node.boundsPx]) when it lies
         * inside a scrolling element, else its visible bounds ([Node.visiblePx]).
         */
        fun laidOutPx(sn: SemanticsNode): Rect {
            val p = sn.positionOnScreen
            if (inScrolling(sn)) return Rect(p.x, p.y, p.x + sn.size.width, p.y + sn.size.height)
            return sn.boundsInWindow.translate(p - sn.positionInWindow)
        }

        /** `[left, top, right, bottom pt]`. */
        fun describe(r: Rect): String = String.format(Locale.ROOT, "[%.1f, %.1f, %.1f, %.1f pt]", r.left, r.top, r.right, r.bottom)

        /** A size in pt as messages write it. */
        fun pt(v: Float): String = String.format(Locale.ROOT, "%.1f pt", v)
    }
}
