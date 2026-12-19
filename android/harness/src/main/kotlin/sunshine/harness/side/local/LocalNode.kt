package sunshine.harness.side.local

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.semantics.SemanticsNode
import androidx.compose.ui.semantics.SemanticsPropertyKey
import androidx.compose.ui.semantics.getOrNull
import androidx.compose.ui.unit.IntSize
import sunshine.harness.side.UiNode

/** A [UiNode] over Compose's own node, in the app's process: every read is Compose's, as it is now. */
class LocalNode(
    private val node: SemanticsNode,
    override val window: Int,
    /** The generations of the source that read it (S2-D2). */
    private val generations: Generations = Generations.NONE,
    /** The generation in which it was read. */
    private val readAt: Long = generations.now
) : UiNode {
    /** Compose's node; in strict mode only within the generation in which it was read. */
    val sn: SemanticsNode
        get() {
            generations.check(this, readAt)
            return node
        }

    /** Its identity, readable in any generation: a holder finds the node again by it. */
    override val semanticsId: Int get() = node.id
    override val parent: UiNode? get() = sn.parent?.let { LocalNode(it, window, generations, readAt) }
    override val children: List<UiNode> get() = sn.children.map { LocalNode(it, window, generations, readAt) }

    override fun <T> get(key: SemanticsPropertyKey<T>): T? = sn.config.getOrNull(key)

    override fun has(key: SemanticsPropertyKey<*>): Boolean = sn.config.contains(key)

    override val entries: List<Pair<String, String>> get() = sn.config.map { (key, value) -> key.name to value.toString() }
    override val sizePx: IntSize get() = sn.size
    override val positionOnScreen: Offset get() = sn.positionOnScreen
    override val positionInWindow: Offset get() = sn.positionInWindow
    override val positionInRoot: Offset get() = sn.positionInRoot
    override val boundsInWindow: Rect get() = sn.boundsInWindow
    override val touchBoundsInRoot: Rect get() = sn.touchBoundsInRoot
    override val placed: Boolean get() = placed(sn)

    override val transparent: Boolean
        get() = try {
            TRANSPARENT?.invoke(sn) as? Boolean ?: false
        } catch (e: ReflectiveOperationException) {
            false
        }

    override val minTouchTargetPt: Size get() = sn.layoutInfo.viewConfiguration.minimumTouchTargetSize.let {
        Size(it.width.value, it.height.value)
    }
    override val mergesDescendants: Boolean get() = sn.config.isMergingSemanticsOfDescendants
    override val clearsSemantics: Boolean get() = sn.config.isClearingSemantics

    /** Where the node's inner layout begins, relative to the node; read on the main thread ([LocalUiSource.innerOffset]). */
    val innerOffset: Offset
        get() {
            val inner = sn.layoutInfo.coordinates
            return if (!inner.isAttached) Offset.Zero else inner.positionInRoot() - sn.positionInRoot
        }

    override fun toString(): String = "LocalNode(window $window, id ${node.id})"

    companion object {
        /**
         * Whether [node] lies where its window shows it: it and every node it lies in were placed. A
         * lazy list composes and measures the items next to its visible ones ahead of time without
         * placing them (the date dialog's next month, the years next to those shown); their nodes
         * stay in the tree at the list's corner, with bounds that look visible, until they are placed.
         */
        fun placed(node: SemanticsNode): Boolean = generateSequence(node.layoutInfo) { it.parentInfo }.all { it.isPlaced }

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
