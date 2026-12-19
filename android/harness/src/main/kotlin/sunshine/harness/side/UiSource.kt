package sunshine.harness.side

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.semantics.SemanticsPropertyKey
import androidx.compose.ui.unit.IntSize

/**
 * The app's user interface as the harness reads it (change emulator-driver, design-stages-2-3.md
 * S2-D1): in the test's own process today ([sunshine.harness.side.local.LocalUiSource]), across
 * processes in stage 3. Members join this interface in the commit that first moves a caller onto
 * them (S2-D7).
 */
interface UiSource {
    /** The app's windows that Compose draws, in the order of their creation (the window index). */
    fun windows(): List<UiWindow>

    /** True when the activity is on the screen behind a window of the platform, which takes the taps. */
    fun behindPlatform(): Boolean
}

/** One window of the app that Compose draws, as read at one idle point. */
class UiWindow(
    /** Its index in [UiSource.windows]. */
    val index: Int,
    /** The root of its unmerged semantics tree. */
    val root: UiNode
)

/**
 * One node of a window's unmerged semantics tree: a reading, valid from the idle point at which
 * it was read until the app may have changed (S2-D2).
 */
interface UiNode {
    /** The window it belongs to, by its index in [UiSource.windows]. */
    val window: Int

    /** Compose's id of the node; unique within its window. */
    val semanticsId: Int
    val parent: UiNode?
    val children: List<UiNode>

    /** A semantics property of the node, or null when it does not carry [key]. */
    fun <T> get(key: SemanticsPropertyKey<T>): T?

    /** Whether the node carries the property [key] at all. */
    fun has(key: SemanticsPropertyKey<*>): Boolean

    /** Every entry as its key's name and its value's text, for the tree's description. */
    val entries: List<Pair<String, String>>
    val sizePx: IntSize
    val positionOnScreen: Offset
    val positionInWindow: Offset
    val positionInRoot: Offset

    /** Its bounds in its window, clipped by its ancestors. */
    val boundsInWindow: Rect

    /** The bounds that take its touches, in its window's root (Compose's touchBoundsInRoot). */
    val touchBoundsInRoot: Rect

    /** It and every node it lies in were placed (a lazy list's items prepared ahead are not). */
    val placed: Boolean

    /** Drawn fully transparent (Compose's own test, where it exists). */
    val transparent: Boolean

    /** The smallest touch target that its window's configuration asks for, in pt (dp). */
    val minTouchTargetPt: Size

    /** It merges the semantics of its descendants (Compose's isMergingSemanticsOfDescendants). */
    val mergesDescendants: Boolean

    /** It clears the semantics of its descendants (Compose's isClearingSemantics). */
    val clearsSemantics: Boolean

    /** Where the node's inner layout begins, relative to the node; zero when it is not attached. */
    val innerOffset: Offset
}
