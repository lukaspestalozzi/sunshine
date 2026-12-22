package sunshine.harness.side.local

import android.os.Bundle
import android.os.Parcel
import java.util.concurrent.ConcurrentHashMap
import sunshine.app.platform.Cancellable
import sunshine.harness.remote.AgentSeam
import sunshine.harness.remote.HorizonsWire
import sunshine.harness.remote.Rpc
import sunshine.harness.remote.SeamMethods
import sunshine.harness.remote.SideMethods
import sunshine.harness.remote.StoreWire
import sunshine.harness.remote.UiMethods
import sunshine.harness.remote.Wire
import sunshine.harness.remote.WorkWire
import sunshine.harness.run.StepFailed
import sunshine.harness.side.AppSide
import sunshine.harness.side.FontRef
import sunshine.harness.side.TextInput
import sunshine.harness.side.UiNode
import sunshine.harness.side.UiSource
import sunshine.harness.side.codec.SemanticsCodec

/**
 * The agent's core (change emulator-driver, design-stages-2-3.md R1, R5 to R9): it answers the
 * driver's calls on the app's user interface, time, graph and files from the [AppSide] that it is
 * given, in the app's process. A node crosses as its window and id; the core finds the live node
 * again for every call that names one.
 */
class AgentCore(
    private val side: AppSide,
    /** The scheduler of the app's work, which the agent drives (`SideMethods.JOBS_CONSTRAINTS` and on). */
    private val jobs: Rpc.Handler? = null,
    private val seam: () -> AgentSeam? = { null }
) : Rpc.Handler {
    private val ui: UiSource = side.ui
    private val inputs = HashMap<Int, TextInput>()
    private var nextInput = 0

    /** The timing steps' works in progress, by the driver's number. */
    private val works = ConcurrentHashMap<Long, Cancellable>()

    override fun handle(method: String, args: Bundle): Bundle {
        // S travels with every call of the driver; the app's copy is set before anything runs (O3, R3.1).
        val seam = seam()
        if (seam != null && args.containsKey(SeamMethods.S)) seam.s = args.getLong(SeamMethods.S)
        val out = when {
            method.startsWith("ui.") -> handleUi(method, args)
            method.startsWith("seam.") -> checkNotNull(seam) { "the agent has no seam for $method" }.handle(method, args)
            method.startsWith("jobs.") -> checkNotNull(jobs) { "the agent has no scheduler for $method" }.handle(method, args)
            else -> handleSide(method, args)
        }
        // The generation after the call comes with every answer, so the driver knows it without a call (R6).
        out.putLong(SideMethods.GENERATION, ui.generation())
        return out
    }

    /** Time (R5), the graph (R9) and the files (R9). A member whose caller runs it as the app's code runs in [Rpc.appCode]. */
    private fun handleSide(method: String, args: Bundle): Bundle {
        val out = Bundle()
        val time = side.time
        val probe = side.probe
        when (method) {
            SideMethods.PASS_T -> time.passT(args.getLong(SideMethods.MS))

            SideMethods.FRAME -> time.frame()

            SideMethods.SETTLE -> out.putBoolean(SideMethods.VALUE, time.settle())

            SideMethods.COMPOSE_BUSY -> out.putBoolean(SideMethods.VALUE, time.composeBusy())

            SideMethods.READ -> time.read().let { r ->
                out.putInt(SideMethods.BUSY, r.busy)
                out.putStringArrayList(SideMethods.LABELS, ArrayList(r.labels))
                out.putStringArrayList(SideMethods.WAITING, ArrayList(r.waiting))
                out.putLong(SideMethods.CHANGES, r.changes)
                out.putBoolean(SideMethods.COMPOSE, r.compose)
                out.putBoolean(SideMethods.LOOPER_IDLE, r.looperIdle)
                out.putString(SideMethods.PLATFORM, r.platform)
                // After the reading: what the app reported until now must reach the world before it is idle (R3.4).
                out.putLong(SideMethods.REPORTS, seam()?.reportsSent?.get() ?: 0L)
            }

            SideMethods.AWAIT_CHANGE -> time.awaitChange(args.getLong(SideMethods.CHANGES), args.getLong(SideMethods.MS))

            SideMethods.CAMERA -> Rpc.appCode { probe.camera() }.let {
                out.putDoubleArray(SideMethods.VALUE, doubleArrayOf(it.center.lat, it.center.lon, it.zoom))
            }

            SideMethods.OVERLAY_OPACITY -> out.putInt(SideMethods.VALUE, Rpc.appCode { probe.overlayOpacityPercent() })

            SideMethods.PAGE -> out.putString(SideMethods.VALUE, probe.page()?.name)

            SideMethods.GRAPH_ID -> probe.graphId()?.let { out.putLong(SideMethods.VALUE, it) }

            SideMethods.REGION_STATUS_LINES -> Rpc.appCode { probe.regionStatusLines() }?.let {
                out.putStringArrayList(SideMethods.VALUE, ArrayList(it))
            }

            SideMethods.ACTIVITY -> probe.activity()?.let {
                out.putBooleanArray(SideMethods.VALUE, booleanArrayOf(it.finishing, it.isMain))
                out.putString(SideMethods.STATE, it.state)
            }

            SideMethods.KEEPS_SCREEN_ON -> out.putBoolean(SideMethods.VALUE, probe.keepsScreenOn())

            SideMethods.LOCALE -> out.putString(SideMethods.VALUE, probe.locale()?.toLanguageTag())

            SideMethods.LANDSCAPE -> out.putBoolean(SideMethods.VALUE, probe.landscape())

            SideMethods.TOUCH_EXPLORATION -> out.putBoolean(SideMethods.VALUE, probe.touchExploration())

            SideMethods.PACKAGE_NAME -> out.putString(SideMethods.VALUE, probe.packageName())

            SideMethods.PLACEHOLDERS -> probe.placeholders().let {
                out.putStringArrayList(SideMethods.LABELS, ArrayList(it.keys))
                out.putStringArrayList(SideMethods.VALUE, ArrayList(it.values))
            }

            SideMethods.REDUCED_MOTION -> out.putBoolean(SideMethods.VALUE, Rpc.appCode { probe.reducedMotion() })

            SideMethods.TOUCH_MODE -> probe.inTouchMode()?.let { out.putBoolean(SideMethods.VALUE, it) }

            SideMethods.WINDOW_INSETS -> probe.windowInsets().let {
                out.putIntArray(SideMethods.VALUE, intArrayOf(it.top, it.bottom, it.left, it.right))
            }

            SideMethods.WINDOW_STATE -> probe.windowState().let {
                out.putParcelable(SideMethods.VALUE, it.app)
                it.activity?.let { c -> out.putParcelable(SideMethods.ACTIVITY_CONFIGURATION, c) }
                out.putBoolean(SideMethods.VISIBLE, it.visible)
                it.taskId?.let { t -> out.putInt(SideMethods.TASK, t) }
                out.putBoolean(SideMethods.MULTI_WINDOW, it.multiWindow)
                it.bounds?.let { b -> out.putIntArray(SideMethods.BOUNDS, intArrayOf(b.left, b.top, b.right, b.bottom)) }
            }

            SideMethods.DRAIN_MAIN -> probe.drainMain()

            SideMethods.PROGRESS_NOTIFICATION -> probe.progressNotification()?.let { out.putParcelable(SideMethods.VALUE, it) }

            SideMethods.NOTIFICATION_CHANNEL ->
                probe.notificationChannel(args.getString(SideMethods.VALUE)!!)?.let { out.putParcelable(SideMethods.VALUE, it) }

            SideMethods.DECLARED_FOREGROUND_TYPES -> out.putString(SideMethods.VALUE, probe.declaredForegroundTypes())

            SideMethods.FONTS -> probe.fonts().let { files ->
                out.putStringArrayList(SideMethods.VALUE, ArrayList(files.map { it.name }))
                files.forEachIndexed { i, f -> Rpc.putBytes(out, SideMethods.FONT + i, f.bytes) }
            }

            SideMethods.LISTEN_ZONE -> probe.listenZone(args.getString(SideMethods.VALUE))

            SideMethods.ZONE_HEARD -> out.putBoolean(SideMethods.VALUE, probe.zoneHeard(args.getLong(SideMethods.MS)))

            SideMethods.APPLY_HORIZONS -> HorizonsWire.read(args).let { Rpc.appCode { probe.applyHorizons(it) } }

            SideMethods.REBUILD_GRAPH -> HorizonsWire.read(args).let { Rpc.appCode { probe.rebuildGraph(it) } }

            SideMethods.END_PROCESS -> probe.endProcess()

            // The timing steps' works (4.8): run and measured here, in the app's process; only the end crosses, as a report.
            SideMethods.WORK_START -> {
                val reply = checkNotNull(seam()) { "the agent has no seam for the timing steps' works" }
                val (id, work, view) = WorkWire.readStart(args)
                works[id] = Rpc.appCode {
                    probe.works().start(work, view) { result ->
                        works.remove(id)
                        reply.workDone(id, result)
                    }
                }
            }

            SideMethods.WORK_CANCEL -> works.remove(args.getLong(SideMethods.VALUE))?.cancel()

            SideMethods.CLOSE -> side.close()

            SideMethods.STORE -> {
                val op = StoreWire.getOp(args)
                val result = side.store.run(op)
                Rpc.putBytes(out, SideMethods.BYTES, Wire.bytes { StoreWire.writeResult(it, op, result) })
            }

            else -> throw IllegalArgumentException("the agent has no method $method")
        }
        return out
    }

    private fun handleUi(method: String, args: Bundle): Bundle {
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
