package sunshine.harness.side.local

import android.os.Bundle
import android.os.Parcel
import sunshine.harness.remote.Rpc
import sunshine.harness.remote.UiMethods
import sunshine.harness.remote.Wire
import sunshine.harness.run.StepFailed
import sunshine.harness.side.FontRef
import sunshine.harness.side.TextInput
import sunshine.harness.side.UiNode
import sunshine.harness.side.UiSource
import sunshine.harness.side.codec.SemanticsCodec

/**
 * The agent's core (change emulator-driver, design-stages-2-3.md R1, R6, R7): it answers the
 * driver's calls on the app's user interface from the [UiSource] that it is given, in the app's
 * process. A node crosses as its window and id; the core finds the live node again for every call
 * that names one.
 */
class AgentCore(private val ui: UiSource) : Rpc.Handler {
    private val inputs = HashMap<Int, TextInput>()
    private var nextInput = 0

    override fun handle(method: String, args: Bundle): Bundle {
        val out = Bundle()
        when (method) {
            UiMethods.WINDOWS -> Rpc.putBytes(out, UiMethods.BYTES, snapshot())

            UiMethods.GENERATION -> out.putLong(UiMethods.VALUE, ui.generation())

            UiMethods.BEHIND_PLATFORM -> out.putBoolean(UiMethods.VALUE, ui.behindPlatform())

            UiMethods.ACTIVITY_FRAME -> ui.activityFrame()?.let { (window, insets) ->
                out.putFloatArray(
                    UiMethods.VALUE,
                    floatArrayOf(window.left, window.top, window.right, window.bottom, insets.left, insets.top, insets.right, insets.bottom)
                )
            }

            UiMethods.INNER_OFFSET -> ui.innerOffset(node(args)).let { out.putFloatArray(UiMethods.VALUE, floatArrayOf(it.x, it.y)) }

            UiMethods.VERTICAL_SCROLL -> out.putFloat(UiMethods.VALUE, ui.verticalScroll(node(args)))

            UiMethods.TEXT_LAYOUT -> ui.textLayout(node(args))?.let { layout ->
                Rpc.putBytes(out, UiMethods.BYTES, Wire.bytes { Wire.writeTextLayout(it, layout) })
            }

            UiMethods.RENDER_TEXT -> {
                val fonts = args.getStringArrayList(UiMethods.FONTS)!!.map { FontRef(it) }
                val coverage = ui.renderText(node(args), fonts)
                Rpc.putBytes(out, UiMethods.BYTES, Wire.bytes { Wire.writeCoverage(it, coverage) })
            }

            UiMethods.PERFORM -> {
                val action = Wire.read(Rpc.getBytes(args, UiMethods.BYTES)!!) { Wire.readAction(it) }
                ui.perform(node(args), action)?.let { out.putBoolean(UiMethods.VALUE, it) }
            }

            UiMethods.A11Y -> {
                val wanted = Wire.read(Rpc.getBytes(args, UiMethods.BYTES)!!) { Wire.readA11yAction(it) }
                val result = ui.accessibilityAction(node(args), wanted)
                Rpc.putBytes(out, UiMethods.BYTES, Wire.bytes { Wire.writeA11yResult(it, result) })
            }

            UiMethods.TOUCH -> ui.touch(
                args.getInt(UiMethods.WINDOW),
                Wire.read(Rpc.getBytes(args, UiMethods.BYTES)!!) {
                    Wire.readTouch(it)
                }
            )

            UiMethods.TAP_WINDOW -> {
                val at = args.getFloatArray(UiMethods.VALUE)!!
                ui.tapWindow(args.getInt(UiMethods.WINDOW), androidx.compose.ui.geometry.Offset(at[0], at[1]), args.getLong(UiMethods.MS))
            }

            UiMethods.TEXT_INPUT -> ui.textInput(args.getInt(UiMethods.WINDOW))?.let { input ->
                val id = nextInput++
                inputs[id] = input
                out.putInt(UiMethods.INPUT, id)
                out.putInt(UiMethods.VALUE, input.imeAction)
            }

            UiMethods.INPUT_COMMIT -> out.putBoolean(UiMethods.VALUE, input(args).commit(args.getString(UiMethods.TEXT)!!))

            UiMethods.INPUT_REPLACE ->
                out.putBoolean(UiMethods.VALUE, input(args).replaceAll(args.getString(UiMethods.TEXT)!!, args.getInt(UiMethods.LENGTH)))

            UiMethods.INPUT_EDITOR_ACTION -> input(args).editorAction()

            UiMethods.SYNC_WINDOW_FOCUS -> out.putBoolean(UiMethods.VALUE, ui.syncWindowFocus())

            UiMethods.KEYBOARD_SHOWN -> out.putBoolean(UiMethods.VALUE, ui.keyboardShown())

            UiMethods.KEY -> ui.key(args.getInt(UiMethods.CODE), args.getInt(UiMethods.META))

            UiMethods.BACK -> ui.back()

            UiMethods.CLEAR_VIEW_FOCUS -> out.putBoolean(UiMethods.VALUE, ui.clearViewFocus())

            UiMethods.LOCALE -> out.putString(UiMethods.VALUE, ui.locale(args.getInt(UiMethods.WINDOW)).toLanguageTag())

            else -> throw IllegalArgumentException("the agent has no method $method")
        }
        return out
    }

    private fun input(args: Bundle): TextInput =
        inputs[args.getInt(UiMethods.INPUT)] ?: throw IllegalStateException("no text input ${args.getInt(UiMethods.INPUT)}")

    /** The live node that the call names by its window and id (R7); a node that is gone fails the step. */
    private fun node(args: Bundle): UiNode {
        val window = args.getInt(UiMethods.WINDOW)
        val id = args.getInt(UiMethods.NODE)
        val root = ui.windows().getOrNull(window)?.root ?: throw StepFailed("the window $window is gone")
        return find(root, id) ?: throw StepFailed("the element $id of the window $window is gone")
    }

    private fun find(node: UiNode, id: Int): UiNode? {
        if (node.semanticsId == id) return node
        for (child in node.children) find(child, id)?.let { return it }
        return null
    }

    /** The windows and their nodes at this idle point, with the generation in which they were read (R6). */
    private fun snapshot(): ByteArray = Wire.bytes { p ->
        val generation = ui.generation()
        val windows = ui.windows()
        p.writeLong(generation)
        p.writeInt(windows.size)
        for (window in windows) {
            p.writeInt(window.index)
            p.writeInt(if (window.isActivity) 1 else 0)
            writeNode(p, window.root as LocalNode)
        }
    }

    private fun writeNode(p: Parcel, node: LocalNode) {
        with(Wire) {
            p.writeInt(node.semanticsId)
            p.writeIntSize(node.sizePx)
            p.writeOffset(node.positionOnScreen)
            p.writeOffset(node.positionInWindow)
            p.writeOffset(node.positionInRoot)
            p.writeRect(node.boundsInWindow)
            p.writeRect(node.touchBoundsInRoot)
            p.writeBool(node.placed)
            p.writeBool(node.transparent)
            p.writeSizePt(node.minTouchTargetPt)
            p.writeBool(node.mergesDescendants)
            p.writeBool(node.clearsSemantics)
        }
        SemanticsCodec.write(p, node.sn.config)
        val children = node.children
        p.writeInt(children.size)
        children.forEach { writeNode(p, it as LocalNode) }
    }
}
