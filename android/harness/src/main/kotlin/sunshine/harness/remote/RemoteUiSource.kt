package sunshine.harness.remote

import android.os.Bundle
import android.os.Parcel
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.semantics.SemanticsPropertyKey
import androidx.compose.ui.unit.IntSize
import java.util.Locale
import sunshine.harness.remote.Wire.readBool
import sunshine.harness.remote.Wire.readIntSize
import sunshine.harness.remote.Wire.readOffset
import sunshine.harness.remote.Wire.readRect
import sunshine.harness.remote.Wire.readSizePt
import sunshine.harness.run.ProcessGone
import sunshine.harness.side.A11yAction
import sunshine.harness.side.A11yResult
import sunshine.harness.side.Coverage
import sunshine.harness.side.FontRef
import sunshine.harness.side.StaleNode
import sunshine.harness.side.TextInput
import sunshine.harness.side.TouchStep
import sunshine.harness.side.UiAction
import sunshine.harness.side.UiNode
import sunshine.harness.side.UiSource
import sunshine.harness.side.UiTextLayout
import sunshine.harness.side.UiWindow
import sunshine.harness.side.codec.SemanticsCodec

/** The names of the agent's methods on the user interface and of their arguments (R6, R7). */
object UiMethods {
    const val WINDOWS = "ui.windows"
    const val GENERATION = "ui.generation"
    const val BEHIND_PLATFORM = "ui.behindPlatform"
    const val ACTIVITY_FRAME = "ui.activityFrame"
    const val INNER_OFFSET = "ui.innerOffset"
    const val VERTICAL_SCROLL = "ui.verticalScroll"
    const val TEXT_LAYOUT = "ui.textLayout"
    const val RENDER_TEXT = "ui.renderText"
    const val PERFORM = "ui.perform"
    const val A11Y = "ui.accessibilityAction"
    const val TOUCH = "ui.touch"
    const val TAP_WINDOW = "ui.tapWindow"
    const val TEXT_INPUT = "ui.textInput"
    const val INPUT_COMMIT = "ui.input.commit"
    const val INPUT_REPLACE = "ui.input.replaceAll"
    const val INPUT_EDITOR_ACTION = "ui.input.editorAction"
    const val SYNC_WINDOW_FOCUS = "ui.syncWindowFocus"
    const val KEYBOARD_SHOWN = "ui.keyboardShown"
    const val KEY = "ui.key"
    const val BACK = "ui.back"
    const val CLEAR_VIEW_FOCUS = "ui.clearViewFocus"
    const val LOCALE = "ui.locale"

    const val VALUE = "value"
    const val BYTES = "bytes"
    const val WINDOW = "window"
    const val NODE = "node"
    const val FONTS = "fonts"
    const val MS = "ms"
    const val INPUT = "input"
    const val TEXT = "text"
    const val LENGTH = "length"
    const val CODE = "code"
    const val META = "meta"
}

/**
 * The app's user interface read across processes (change emulator-driver, design-stages-2-3.md
 * R6, R7): one snapshot of every window per generation, read once and shared by the reads of that
 * generation; a node read in an earlier generation throws [StaleNode] (S2-D2). Actions and input
 * name their node by its window and id, and the agent finds the live node.
 */
class RemoteUiSource(
    private val agent: Tracked,
    /** Whether a process of the app is attached; without one the app has no window (step 3b.2). */
    private val attached: () -> Boolean = { true },
    /**
     * The attach number of the process that answers now (stage 4, L3): a generation counts within
     * one process, so it is read with the number in its upper half, and a node of a process that
     * ended is stale in the next one. Always 0 in the loopback.
     */
    private val epoch: () -> Int = { 0 }
) : UiSource {
    private var snapshot: Pair<Long, List<UiWindow>>? = null

    /**
     * The generation that the agent's last answer carried (R6); a call only when it is not known.
     * Without a process of the app, [NO_PROCESS], which no node read from a process has.
     */
    override fun generation(): Long {
        if (!attached()) return NO_PROCESS
        return inProcess(agent.generation ?: agent.call(UiMethods.GENERATION, Bundle()).getLong(UiMethods.VALUE))
    }

    /** The agent's [generation] within the process that answers now. */
    private fun inProcess(generation: Long): Long = (epoch().toLong() shl 32) + generation

    override fun windows(): List<UiWindow> {
        if (!attached()) {
            snapshot = null
            return emptyList()
        }
        val now = generation()
        snapshot?.let { (at, windows) -> if (at == now) return windows }
        val bytes = Rpc.getBytes(agent.call(UiMethods.WINDOWS, Bundle()), UiMethods.BYTES)!!
        val read = Wire.read(bytes) { readSnapshot(it) }
        snapshot = read
        return read.second
    }

    /** Throws [StaleNode] when [node], read in [readAt], is of an older generation than now. */
    internal fun check(node: UiNode, readAt: Long) {
        val now = generation()
        if (readAt != now) throw StaleNode(node, readAt, now)
    }

    private fun readSnapshot(p: Parcel): Pair<Long, List<UiWindow>> {
        val generation = inProcess(p.readLong())
        val windows =
            List(p.readInt()) {
                val index = p.readInt()
                val isActivity = p.readBool()
                UiWindow(index, readNode(p, index, generation, null), isActivity)
            }
        return generation to windows
    }

    private fun readNode(p: Parcel, window: Int, generation: Long, parent: RemoteNode?): RemoteNode {
        val node =
            RemoteNode(
                source = this,
                window = window,
                readAt = generation,
                semanticsId = p.readInt(),
                parentNode = parent,
                size = p.readIntSize(),
                onScreen = p.readOffset(),
                inWindow = p.readOffset(),
                inRoot = p.readOffset(),
                bounds = p.readRect(),
                touchBounds = p.readRect(),
                isPlaced = p.readBool(),
                isTransparent = p.readBool(),
                minTouchTarget = p.readSizePt(),
                merges = p.readBool(),
                clears = p.readBool(),
                semantics = SemanticsCodec.read(p)
            )
        node.kids = List(p.readInt()) { readNode(p, window, generation, node) }
        return node
    }

    private fun nodeArgs(node: UiNode): Bundle {
        (node as RemoteNode).check()
        return Bundle().apply {
            putInt(UiMethods.WINDOW, node.window)
            putInt(UiMethods.NODE, node.semanticsId)
        }
    }

    override fun behindPlatform(): Boolean = attached() && agent.call(UiMethods.BEHIND_PLATFORM, Bundle()).getBoolean(UiMethods.VALUE)

    override fun activityFrame(): Pair<Rect, Rect>? {
        if (!attached()) return null
        val v = agent.call(UiMethods.ACTIVITY_FRAME, Bundle()).getFloatArray(UiMethods.VALUE) ?: return null
        return Rect(v[0], v[1], v[2], v[3]) to Rect(v[4], v[5], v[6], v[7])
    }

    override fun innerOffset(node: UiNode): Offset =
        agent.call(UiMethods.INNER_OFFSET, nodeArgs(node)).getFloatArray(UiMethods.VALUE)!!.let { Offset(it[0], it[1]) }

    override fun verticalScroll(node: UiNode): Float = agent.call(UiMethods.VERTICAL_SCROLL, nodeArgs(node)).getFloat(UiMethods.VALUE)

    override fun textLayout(node: UiNode): UiTextLayout? {
        val bytes = Rpc.getBytes(agent.call(UiMethods.TEXT_LAYOUT, nodeArgs(node)), UiMethods.BYTES) ?: return null
        return Wire.read(bytes) { Wire.readTextLayout(it) }
    }

    override fun renderText(node: UiNode, fonts: List<FontRef>): Coverage {
        val args = nodeArgs(node).apply { putStringArrayList(UiMethods.FONTS, ArrayList(fonts.map { it.name })) }
        return Wire.read(Rpc.getBytes(agent.call(UiMethods.RENDER_TEXT, args), UiMethods.BYTES)!!) { Wire.readCoverage(it) }
    }

    override fun perform(node: UiNode, action: UiAction): Boolean? {
        val args = nodeArgs(node).apply { Rpc.putBytes(this, UiMethods.BYTES, Wire.bytes { Wire.writeAction(it, action) }) }
        val out = agent.call(UiMethods.PERFORM, args)
        return if (out.containsKey(UiMethods.VALUE)) out.getBoolean(UiMethods.VALUE) else null
    }

    override fun accessibilityAction(node: UiNode, wanted: A11yAction): A11yResult {
        val args = nodeArgs(node).apply { Rpc.putBytes(this, UiMethods.BYTES, Wire.bytes { Wire.writeA11yAction(it, wanted) }) }
        return Wire.read(Rpc.getBytes(agent.call(UiMethods.A11Y, args), UiMethods.BYTES)!!) { Wire.readA11yResult(it) }
    }

    override fun touch(window: Int, steps: List<TouchStep>) {
        val args =
            Bundle().apply {
                putInt(UiMethods.WINDOW, window)
                Rpc.putBytes(this, UiMethods.BYTES, Wire.bytes { Wire.writeTouch(it, steps) })
            }
        delivered { agent.call(UiMethods.TOUCH, args) }
    }

    /**
     * An input the app received, whose handling ended the app's process as a step meant (an armed
     * cut, step 61 or 219): the input was delivered, so the action is done.
     */
    private inline fun delivered(call: () -> Unit) {
        try {
            call()
        } catch (e: ProcessGone) {
            // The step's end came during the input's handling; the step goes on.
        }
    }

    override fun tapWindow(window: Int, screenPx: Offset, tapMs: Long) {
        val args =
            Bundle().apply {
                putInt(UiMethods.WINDOW, window)
                putFloatArray(UiMethods.VALUE, floatArrayOf(screenPx.x, screenPx.y))
                putLong(UiMethods.MS, tapMs)
            }
        delivered { agent.call(UiMethods.TAP_WINDOW, args) }
    }

    override fun textInput(window: Int): TextInput? {
        val out = agent.call(UiMethods.TEXT_INPUT, Bundle().apply { putInt(UiMethods.WINDOW, window) })
        if (!out.containsKey(UiMethods.INPUT)) return null
        val id = out.getInt(UiMethods.INPUT)
        val action = out.getInt(UiMethods.VALUE)
        return object : TextInput {
            override val imeAction: Int = action

            private fun args() = Bundle().apply { putInt(UiMethods.INPUT, id) }

            override fun commit(text: String): Boolean =
                agent.call(UiMethods.INPUT_COMMIT, args().apply { putString(UiMethods.TEXT, text) }).getBoolean(UiMethods.VALUE)

            override fun replaceAll(text: String, knownLength: Int): Boolean {
                val args =
                    args().apply {
                        putString(UiMethods.TEXT, text)
                        putInt(UiMethods.LENGTH, knownLength)
                    }
                return agent.call(UiMethods.INPUT_REPLACE, args).getBoolean(UiMethods.VALUE)
            }

            override fun editorAction() {
                agent.call(UiMethods.INPUT_EDITOR_ACTION, args())
            }
        }
    }

    override fun syncWindowFocus(): Boolean = agent.call(UiMethods.SYNC_WINDOW_FOCUS, Bundle()).getBoolean(UiMethods.VALUE)

    override fun keyboardShown(): Boolean = agent.call(UiMethods.KEYBOARD_SHOWN, Bundle()).getBoolean(UiMethods.VALUE)

    override fun key(code: Int, meta: Int) {
        val args =
            Bundle().apply {
                putInt(UiMethods.CODE, code)
                putInt(UiMethods.META, meta)
            }
        agent.call(UiMethods.KEY, args)
    }

    override fun back() {
        agent.call(UiMethods.BACK, Bundle())
    }

    override fun clearViewFocus(): Boolean = agent.call(UiMethods.CLEAR_VIEW_FOCUS, Bundle()).getBoolean(UiMethods.VALUE)

    override fun locale(window: Int): Locale = Locale.forLanguageTag(
        agent.call(
            UiMethods.LOCALE,
            Bundle().apply {
                putInt(UiMethods.WINDOW, window)
            }
        ).getString(UiMethods.VALUE)!!
    )

    companion object {
        /** The generation while no process of the app runs. */
        const val NO_PROCESS = -1L
    }
}

/** A node of a snapshot (R6): its values as read at one idle point; any read after the generation ended throws [StaleNode]. */
class RemoteNode internal constructor(
    private val source: RemoteUiSource,
    override val window: Int,
    private val readAt: Long,
    override val semanticsId: Int,
    private val parentNode: RemoteNode?,
    private val size: IntSize,
    private val onScreen: Offset,
    private val inWindow: Offset,
    private val inRoot: Offset,
    private val bounds: Rect,
    private val touchBounds: Rect,
    private val isPlaced: Boolean,
    private val isTransparent: Boolean,
    private val minTouchTarget: Size,
    private val merges: Boolean,
    private val clears: Boolean,
    private val semantics: SemanticsCodec.Copied
) : UiNode {
    internal var kids: List<RemoteNode> = emptyList()

    internal fun check() = source.check(this, readAt)

    private fun <T> read(value: T): T {
        check()
        return value
    }

    override val parent: UiNode? get() = read(parentNode)
    override val children: List<UiNode> get() = read(kids)

    override fun <T> get(key: SemanticsPropertyKey<T>): T? = read(semantics).get(key)

    override fun has(key: SemanticsPropertyKey<*>): Boolean = read(semantics).has(key)

    override val entries: List<Pair<String, String>> get() = read(semantics).entries
    override val sizePx: IntSize get() = read(size)
    override val positionOnScreen: Offset get() = read(onScreen)
    override val positionInWindow: Offset get() = read(inWindow)
    override val positionInRoot: Offset get() = read(inRoot)
    override val boundsInWindow: Rect get() = read(bounds)
    override val touchBoundsInRoot: Rect get() = read(touchBounds)
    override val placed: Boolean get() = read(isPlaced)
    override val transparent: Boolean get() = read(isTransparent)
    override val minTouchTargetPt: Size get() = read(minTouchTarget)
    override val mergesDescendants: Boolean get() = read(merges)
    override val clearsSemantics: Boolean get() = read(clears)

    override fun toString(): String = "RemoteNode(window $window, id $semanticsId)"
}
