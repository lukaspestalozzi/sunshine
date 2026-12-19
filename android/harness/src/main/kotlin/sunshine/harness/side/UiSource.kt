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

    /**
     * The generation now (S2-D2): it moves on at every action, input, frame, event of S and advance;
     * the nodes read in an earlier one are stale.
     */
    fun generation(): Long

    /** True when the activity is on the screen behind a window of the platform, which takes the taps. */
    fun behindPlatform(): Boolean

    /**
     * The activity's window on the screen and its insets of the system bars and the cutout (left,
     * top, right, bottom), both in px; null when the app has no activity.
     */
    fun activityFrame(): Pair<Rect, Rect>?

    /** Where [node]'s inner layout begins, relative to the node, in px; zero when it is not attached (Fonts' text origin). */
    fun innerOffset(node: UiNode): Offset

    /** [node]'s vertical scroll position in px: the value of its `VerticalScrollAxisRange` (step 134). */
    fun verticalScroll(node: UiNode): Float

    /** The node's text layout as Compose's semantics give it, reduced to what the harness reads; null when it has none. */
    fun textLayout(node: UiNode): UiTextLayout?

    /**
     * The node's text laid out again in [fonts], with its own style, spans, constraints and density,
     * and drawn black on nothing: its alpha per pixel (S2-D4). The layout needs Compose's whole
     * layout input, so it runs where the node is.
     */
    fun renderText(node: UiNode, fonts: List<FontRef>): Coverage

    /**
     * Calls the node's semantics [action] on the main thread (a semantics action measures and lays
     * out): its own answer, false when it refuses; null when the node has no such action.
     */
    fun perform(node: UiNode, action: UiAction): Boolean?

    /**
     * Performs the accessibility action [wanted] on [node] as the platform's screen reader does,
     * through the window's accessibility node provider: on the node as the screen reader sees it
     * (itself, or the element it is merged into), else on the first element inside it that offers it.
     */
    fun accessibilityAction(node: UiNode, wanted: A11yAction): A11yResult

    /**
     * Touch events into the window [window], in order (S2-D5): before each step, T passes by its
     * `afterMs`; the steps that follow one another at one instant (`afterMs` 0) are injected as one
     * batch. Positions are on the screen, in px. The caller lets the finger down first
     * ([sunshine.harness.device.Device.fingerDown]).
     */
    fun touch(window: Int, steps: List<TouchStep>)

    /**
     * A tap at [screenPx] delivered straight to the decor view of the window [window], down and up
     * [tapMs] apart in the platform's time, as the platform delivers a tap outside a dialog's content.
     */
    fun tapWindow(window: Int, screenPx: Offset, tapMs: Long)

    /**
     * The input connection of the window [window], as the on-screen keyboard opens it, with the
     * focused field's IME action; null when the window offers none. Valid while the field keeps the focus.
     */
    fun textInput(window: Int): TextInput?

    /**
     * On the JVM, gives the window focus to the top window, as the platform does when a dialog opens
     * or closes (STEPS.md 4.8); true when a window's focus changed. The emulator's platform does it itself.
     */
    fun syncWindowFocus(): Boolean

    /** Whether the on-screen keyboard is shown, as the top window's insets report it (the JVM: STEPS.md 4.8's model). */
    fun keyboardShown(): Boolean

    /** A key [code] with the meta state [meta] pressed and released on a hardware keyboard, into the top window. */
    fun key(code: Int, meta: Int)

    /** The platform's back, as the platform routes it (on the JVM: STEPS.md 4.8's model). */
    fun back()

    /** Clears the focus of the activity's focused view, as the platform's `clearFocus`; false when the app has no activity. */
    fun clearViewFocus(): Boolean

    /** The locale of the window [window]'s resources. */
    fun locale(window: Int): java.util.Locale
}

/** A field's input connection as the on-screen keyboard holds it (S2-D5). */
interface TextInput {
    /** The field's IME action (EditorInfo's action: search, done, go, …). */
    val imeAction: Int

    /** Commits [text] as the keyboard does: one change of the field's text. False when the field refuses it. */
    fun commit(text: String): Boolean

    /** Replaces the field's whole text in one batch edit; [knownLength] is the text's length where the connection does not tell it. */
    fun replaceAll(text: String, knownLength: Int): Boolean

    /** The keyboard's action key: the field's [imeAction]. */
    fun editorAction()
}

/** One window of the app that Compose draws, as read at one idle point. */
class UiWindow(
    /** Its index in [UiSource.windows]. */
    val index: Int,
    /** The root of its unmerged semantics tree. */
    val root: UiNode,
    /** It is the activity's own window, not a dialog's. */
    val isActivity: Boolean
)

/**
 * A node read in an earlier generation was read again (S2-D2): its holder must find it again after
 * an action, input, frame, event of S or advance. It is the harness's error, never the app's.
 */
class StaleNode(node: UiNode, readAt: Long, now: Long) :
    IllegalStateException("the harness read $node of generation $readAt again in generation $now; it must find the node again (S2-D2)")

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
}

/** A text layout, reduced (S2-D4): the text laid out, the layout's size, its lines, and its font sizes. */
class UiTextLayout(
    /** The text laid out. */
    val text: String,
    val sizePx: IntSize,
    val lines: List<Line>,
    /** The font size of the layout's style and of every span that sets one, in px, when they are given. */
    val fontSizesPx: List<Float>
) {
    /** One line: its offsets in [text] and its box in px from the layout's top left. */
    class Line(
        val start: Int,
        val end: Int,
        /** The end of the part that is drawn (Compose's getLineEnd with visibleEnd). */
        val visibleEnd: Int,
        val top: Float,
        val bottom: Float,
        val left: Float,
        val right: Float,
        val ellipsized: Boolean
    )

    /** The line that holds [offset]: the last line that starts at or before it (Compose's getLineForOffset). */
    fun lineForOffset(offset: Int): Int = lines.indexOfLast { it.start <= offset }.coerceAtLeast(0)
}

/** A font file that the app ships, by its name as [sunshine.harness.ui.Fonts.bundled] lists it. */
data class FontRef(val name: String)

/** Coverages 0 to 1, row by row. */
class Coverage(val width: Int, val height: Int, val values: FloatArray) {
    fun at(x: Int, y: Int): Float = if (x in 0 until width && y in 0 until height) values[y * width + x] else 0f
}

/** A semantics action that the harness calls (S2-D1); the members join with their callers (S2-D8). */
sealed interface UiAction {
    data object RequestFocus : UiAction

    data class ScrollBy(val dx: Float, val dy: Float) : UiAction

    data class ScrollToIndex(val index: Int) : UiAction
}

/** An accessibility action as the screen reader asks for it. */
sealed interface A11yAction {
    /** The action of this label (a custom action). */
    data class Labelled(val label: String) : A11yAction

    /** The platform's action of this id (AccessibilityNodeInfo.ACTION_DISMISS and its kin). */
    data class Standard(val id: Int) : A11yAction
}

/** What became of an [A11yAction]. */
sealed interface A11yResult {
    data object Done : A11yResult

    /** The node and those inside it offer no such action; they offer [offered], by label or name. */
    data class NotOffered(val offered: List<String>) : A11yResult

    data object Refused : A11yResult

    /** The window offers no accessibility nodes. */
    data object NoProvider : A11yResult
}

/** One touch event; before it, T passes by [afterMs] (0 for events at one instant with the one before). */
data class TouchStep(val afterMs: Long, val event: TouchEvent)

/** A touch event, as Compose's touch injection makes it. */
sealed interface TouchEvent {
    /** The finger [pointer] comes down at [at]. */
    data class Down(val pointer: Int, val at: Offset) : TouchEvent

    /** Each finger of [to] is moved to its position, then one move event [delayMs] after the one before. */
    data class Move(val to: Map<Int, Offset>, val delayMs: Long = 0) : TouchEvent

    /** The finger [pointer] is lifted. */
    data class Up(val pointer: Int) : TouchEvent

    /** Compose's click at [at]: down, its default pause, up. */
    data class Click(val at: Offset) : TouchEvent

    /** The events' time advances by [ms] (Compose's advanceEventTime). */
    data class Hold(val ms: Long) : TouchEvent
}
