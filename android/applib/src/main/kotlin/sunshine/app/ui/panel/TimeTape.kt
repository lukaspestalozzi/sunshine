package sunshine.app.ui.panel

import androidx.compose.animation.core.Easing
import androidx.compose.animation.core.animate
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.pointer.PointerInputChange
import androidx.compose.ui.input.pointer.PointerInputScope
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.util.VelocityTracker
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.hideFromAccessibility
import androidx.compose.ui.semantics.progressBarRangeInfo
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.setProgress
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.dp
import java.time.Instant
import kotlin.math.abs
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.roundToLong
import kotlin.math.sign
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import sunshine.app.AppGraph
import sunshine.app.platform.Cancellable
import sunshine.app.state.Selection
import sunshine.app.testhook.TestIds
import sunshine.app.testhook.hourLabels
import sunshine.app.testhook.needleTime
import sunshine.app.ui.look.LocalReducedMotion
import sunshine.app.ui.look.Motion
import sunshine.app.ui.look.Palette
import sunshine.app.ui.look.TypeScale
import sunshine.core.Day
import sunshine.core.MINUTE_MS
import sunshine.core.formatClock
import sunshine.core.nearestStep

/**
 * The time tape (INFO-5): the selected day's strip, laid out at the whole day's width, moving
 * under a needle fixed in the middle, with a tick every 60 real minutes from the day's start that
 * carries the wall-clock hour.
 *
 * - **The scale** is [TAPE_DP_PER_MINUTE] dp a minute of real time: the strip's box is the day's
 *   length at that scale, and a time t is drawn at the needle's x plus (t − the time under the
 *   needle) at that scale (the harness's reading, package 09).
 * - **The needle** shows the selected time at its exact position, a time after the last step at
 *   the last step; during a gesture or a fling it shows where the tape is.
 * - **Dragging** moves the strip with the finger, by the whole way from the finger's first touch
 *   once it has gone beyond the touch slop; the selected time is then the step nearest the needle,
 *   at every move (INFO-11). The needle stops at the day's first and last step. A release that
 *   still moves flings the tape: it glides on at the release's speed and slows down evenly, within
 *   [Motion.FLING_MAX_MS] (the website's decision 6, as the map's fling), and stops on the step
 *   nearest to where it would have stopped; a release at rest stops on the nearest step at once.
 *   A tap selects the step nearest the tapped point, at once; a tap during a fling stops it on
 *   the nearest step. With reduced motion a fling ends at once (LOOK-4). A move that goes up or
 *   down first is left to the panel, which scrolls.
 * - **For assistive technology** (the website's decision 10) the tape is one adjustable control,
 *   `Timeline`, whose value is the selected time `HH:mm`, with the actions `Earlier` and `Later`,
 *   one step each; its range is the day's steps. The strip, the ticks and the needle are not read
 *   on their own.
 * - **The hour labels** that the tape's edge would cut are not drawn; their ticks are (the
 *   website's decision 19).
 */
@Composable
fun TimeTape(graph: AppGraph, modifier: Modifier = Modifier) {
    val selection = graph.selection
    val day = selection.day.value
    val steps = selection.steps.value
    val stepMinutes = selection.stepMinutes.value
    val instant = selection.instant.value
    val density = LocalDensity.current.density
    val reduced = LocalReducedMotion.current
    val scope = rememberCoroutineScope()
    val tape = remember(selection) { TapeMotion(selection) }
    val stripWidthPx = stripWidthPx(day, density)
    tape.update(day, steps, stepMinutes, stripWidthPx.toDouble() / (day.endMs - day.startMs), density, ToolkitTapeMotions(scope, reduced))
    SideEffect { tape.selected(instant) }

    val needleMs = tape.shownMs(instant)
    val labels = remember(day) { hourLabels(day) }
    val measurer = rememberTextMeasurer()
    val labelStyle = TypeScale.labelSmall.copy(color = Palette.Slate)
    val labelLayouts = remember(labels, measurer, labelStyle, density) { labels.map { measurer.measure(it, labelStyle) } }
    val labelHeightPx = labelLayouts.maxOfOrNull { it.size.height } ?: 0
    val gapPx = (GAP_DP * density).roundToInt()
    val tickPx = TICK_DP * density
    val stripTopPx = labelHeightPx + gapPx + tickPx.roundToInt()
    val stripHeightPx = (STRIP_DP * density).roundToInt()
    val reachPx = (NEEDLE_REACH_DP * density).roundToInt()

    Layout(
        content = {
            Strip(graph, Modifier)
            TapeNeedle(graph)
        },
        modifier = modifier
            .testTag(TestIds.TIME_TAPE)
            .semantics {
                contentDescription = "Timeline"
                stateDescription = formatClock(instant, day.zone, null)
                needleTime = needleMs.roundToLong()
                hourLabels = labels
                if (steps.isNotEmpty()) {
                    val last = (steps.last() - steps.first()).toFloat() / MINUTE_MS
                    val current = ((needleMs - steps.first()) / MINUTE_MS).toFloat().coerceIn(0f, last)
                    progressBarRangeInfo = ProgressBarRangeInfo(current, 0f..last, (steps.size - 2).coerceAtLeast(0))
                    setProgress { minutes -> tape.selectNear(steps.first() + minutes.toDouble() * MINUTE_MS) }
                    customActions = listOf(
                        CustomAccessibilityAction("Earlier") { tape.earlier() },
                        CustomAccessibilityAction("Later") { tape.later() }
                    )
                }
            }
            .clipToBounds()
            .drawBehind {
                // The hour ticks and their labels (INFO-5), at the strip's scale around the needle.
                val centre = needleCentrePx(size.width.roundToInt(), (NEEDLE_DP * density).roundToInt())
                val tickTop = stripTopPx - tickPx
                for ((k, text) in labelLayouts.withIndex()) {
                    val x = (centre + (day.startMs + k * HOUR_MS - needleMs) * tape.pxPerMs).toFloat()
                    if (x < -text.size.width || x > size.width + text.size.width) continue
                    drawLine(Palette.Slate, Offset(x, tickTop), Offset(x, stripTopPx.toFloat()), strokeWidth = density)
                    val left = x - text.size.width / 2f
                    if (left >= 0f && left + text.size.width <= size.width) drawText(text, topLeft = Offset(left, 0f))
                }
            }
            .pointerInput(tape) { tapeGestures(tape) }
    ) { measurables, constraints ->
        val width = constraints.maxWidth
        val needleWidthPx = (NEEDLE_DP * density).roundToInt()
        val height = (stripTopPx + stripHeightPx + reachPx).coerceAtLeast((MIN_HEIGHT_DP * density).roundToInt())
        val strip = measurables[0].measure(Constraints.fixed(stripWidthPx, stripHeightPx))
        val needle = measurables[1].measure(Constraints.fixed(needleWidthPx, stripHeightPx + 2 * reachPx))
        layout(width, height) {
            val centre = needleCentrePx(width, needleWidthPx)
            val left = centre - (needleMs - day.startMs) * tape.pxPerMs
            strip.place(left.roundToInt(), stripTopPx)
            needle.place((width - needleWidthPx) / 2, stripTopPx - reachPx)
        }
    }
}

/** The tape's needle, fixed in its middle (INFO-5); the tape speaks for it. */
@Composable
fun TapeNeedle(graph: AppGraph, modifier: Modifier = Modifier) {
    Box(
        modifier
            .background(Palette.Ink)
            .testTag(TestIds.TIME_TAPE_NEEDLE)
            .semantics { hideFromAccessibility() }
    )
}

// --- The geometry --------------------------------------------------------------------------------

/** The tape's scale: dp a minute of real time; an hour is 120 dp, a step of 5 min 10 dp (INFO-5). */
const val TAPE_DP_PER_MINUTE = 2.0

private const val HOUR_MS = 60 * MINUTE_MS
private const val STRIP_DP = 28f
private const val NEEDLE_DP = 2f
private const val NEEDLE_REACH_DP = 6f
private const val TICK_DP = 4f
private const val GAP_DP = 2f
private const val MIN_HEIGHT_DP = 48f

/** The width in px of the strip's box: the whole selected day at the tape's scale. */
fun stripWidthPx(day: Day, density: Float): Int =
    ((day.endMs - day.startMs).toDouble() / MINUTE_MS * TAPE_DP_PER_MINUTE * density).roundToInt()

/** The x in px of the needle's centre in a tape [width] px wide: the middle of the needle's box. */
fun needleCentrePx(width: Int, needleWidthPx: Int): Double = (width - needleWidthPx) / 2 + needleWidthPx / 2.0

/**
 * The hour labels of a day (INFO-5): one every 60 real minutes from the day's start, for every
 * k · 60 min shorter than the day, carrying the wall-clock hour then, `0` to `23`; a day with a
 * clock change lacks or repeats a label.
 */
fun hourLabels(day: Day): List<String> {
    val labels = ArrayList<String>()
    var t = day.startMs
    while (t < day.endMs) {
        labels += Instant.ofEpochMilli(t).atZone(day.zone).hour.toString()
        t += HOUR_MS
    }
    return labels
}

// --- The motion -----------------------------------------------------------------------------------

/** Runs the tape's fling on the UI toolkit's clock (design D4.11); the tests run it by hand. */
fun interface TapeMotions {
    /** Moves from 0 to 1 in [durationMs] with a decelerating curve, calling [frame] on each frame and [done] at the end. */
    fun run(durationMs: Int, frame: (Float) -> Unit, done: () -> Unit): Cancellable
}

/**
 * What the tape does with the selection: where the needle stands, the drag, the fling, the tap and
 * the accessibility actions (INFO-5). Everything happens on the main thread; times are in ms of the
 * app's clock, positions as Double so that a drag moves by fractions of a ms.
 */
class TapeMotion(private val selection: Selection) {
    private val heldMs: MutableState<Double?> = mutableStateOf(null)
    private var day: Day? = null
    private var steps: LongArray = LongArray(0)
    private var stepMinutes = 5
    private var motions: TapeMotions = TapeMotions { _, frame, done ->
        frame(1f)
        done()
        Cancellable {}
    }
    private var fling: Cancellable? = null
    private var flingToken: Any? = null
    private var lastSelected: Long? = null
    private var dragging = false

    /** px of the strip a ms of real time. */
    var pxPerMs: Double = 0.0
        private set

    /** px a dp. */
    var density: Float = 1f
        private set

    /** Whether a gesture or a fling holds the tape. */
    val held: Boolean get() = heldMs.value != null

    /** The selected day, its steps and the scale: a change of day or step lets go of the tape. */
    fun update(day: Day, steps: LongArray, stepMinutes: Int, pxPerMs: Double, density: Float, motions: TapeMotions) {
        val changed = this.day?.let { it.startMs != day.startMs || it.zone != day.zone } == true || this.stepMinutes != stepMinutes
        this.day = day
        this.steps = steps
        this.stepMinutes = stepMinutes
        this.pxPerMs = pxPerMs
        this.density = density
        this.motions = motions
        if (changed && held) drop()
    }

    /** The time under the needle: where the tape is held, else the selected time, a time after the last step at the last step. */
    fun shownMs(instant: Long): Double = heldMs.value ?: rest(instant).toDouble()

    /** The time under the needle now. */
    fun positionNow(): Double = shownMs(selection.instant.value)

    /** The selected time as the screen shows it: another selection than the tape's own (`Now`, a picker) stops a fling where it is. */
    fun selected(instant: Long) {
        if (held && !dragging && instant != lastSelected) drop()
    }

    /** A finger came down: a fling stops where it is; returns whether one was running. */
    fun press(): Boolean {
        val running = fling != null
        stopFling()
        return running
    }

    /** The drag moves the tape so that [ms] is under the needle, within the day's first and last step; the nearest step is selected. */
    fun dragTo(ms: Double) {
        if (steps.isEmpty()) return
        dragging = true
        val at = ms.coerceIn(steps.first().toDouble(), steps.last().toDouble())
        heldMs.value = at
        selectStep(at)
    }

    /** The finger left the tape after a drag at [velocityPtPerS] (positive: to the right): a fling, or a stop on the nearest step. */
    fun release(velocityPtPerS: Float) {
        dragging = false
        val from = heldMs.value ?: return
        val speed = abs(velocityPtPerS.toDouble())
        if (!(speed >= MIN_FLING_PT_PER_S) || steps.isEmpty()) {
            settleAt(from)
            return
        }
        val shown = min(speed, MAX_FLING_PT_PER_S)
        val seconds = min(Motion.FLING_MAX_MS / 1000.0, shown / FLING_DECELERATION)
        // The decelerating curve starts at the release's speed: its distance is half the speed's over the time.
        val distancePx = shown * seconds / 2 * density
        // A finger that moves left takes the tape to later times.
        val wanted = from - sign(velocityPtPerS.toDouble()) * distancePx / pxPerMs
        val target = nearest(wanted).toDouble()
        if (target == from) {
            settleAt(from)
            return
        }
        val token = Any()
        flingToken = token
        fling = motions.run((seconds * 1000).roundToInt().coerceAtLeast(1), { p ->
            if (flingToken === token) {
                val at = from + (target - from) * p
                heldMs.value = at
                selectStep(at)
            }
        }) {
            if (flingToken === token) {
                fling = null
                flingToken = null
                settleAt(target)
            }
        }
    }

    /** A tap at [ms] of the strip: the nearest step is selected (INFO-5). */
    fun tap(ms: Double) {
        dragging = false
        selectNear(ms)
    }

    /** The finger left without a drag after stopping a fling, or went on up or down: the tape stops on the nearest step. */
    fun letGo() {
        dragging = false
        stopFling()
        heldMs.value?.let { settleAt(it) }
    }

    /** Selects the step nearest [ms] and lets go of the tape (a tap, the accessibility's progress). */
    fun selectNear(ms: Double): Boolean {
        stopFling()
        if (steps.isEmpty()) return false
        settleAt(nearest(ms).toDouble())
        return true
    }

    /** `Earlier` (INFO-5): the step before the needle; false at the first step. */
    fun earlier(): Boolean {
        val at = shownMs(selection.instant.value)
        val step = steps.lastOrNull { it < at } ?: return false
        stopFling()
        settleAt(step.toDouble())
        return true
    }

    /** `Later` (INFO-5): the step after the needle; false at the last step. */
    fun later(): Boolean {
        val at = shownMs(selection.instant.value)
        val step = steps.firstOrNull { it > at } ?: return false
        stopFling()
        settleAt(step.toDouble())
        return true
    }

    private fun rest(instant: Long): Long = if (steps.isEmpty()) instant else instant.coerceIn(steps.first(), steps.last())

    private fun nearest(ms: Double): Long {
        val d = day ?: return ms.roundToLong()
        return nearestStep(d, stepMinutes, ms.roundToLong())
    }

    private fun selectStep(at: Double) {
        val step = nearest(at)
        lastSelected = step
        selection.select(step)
    }

    private fun settleAt(at: Double) {
        selectStep(at)
        heldMs.value = null
    }

    /** Lets go of the tape without selecting: the selection changed under it. */
    private fun drop() {
        dragging = false
        stopFling()
        heldMs.value = null
    }

    private fun stopFling() {
        fling?.cancel()
        fling = null
        flingToken = null
    }

    private companion object {
        /** The slowest release that flings the tape, in pt/s (Android's least fling speed, 50 dp/s), as the map's. */
        const val MIN_FLING_PT_PER_S = 50.0

        /** The fastest fling, in pt/s (Android's greatest fling speed, 8000 dp/s), as the map's. */
        const val MAX_FLING_PT_PER_S = 8000.0

        /** How fast a fling slows down, in pt/s², until [Motion.FLING_MAX_MS] cuts it short, as the map's. */
        const val FLING_DECELERATION = 5000.0
    }
}

/** A fling's curve: the speed falls evenly from the release's to 0 (a quadratic ease-out), as the map's. */
private val Decelerate = Easing { u -> 1f - (1f - u) * (1f - u) }

/** The tape's motions on the UI toolkit's clock; at once with reduced motion (LOOK-4). */
private class ToolkitTapeMotions(private val scope: CoroutineScope, private val reduced: Boolean) : TapeMotions {
    override fun run(durationMs: Int, frame: (Float) -> Unit, done: () -> Unit): Cancellable {
        if (reduced || durationMs <= 0) {
            frame(1f)
            done()
            return Cancellable {}
        }
        val job = scope.launch {
            animate(0f, 1f, animationSpec = tween(durationMs, easing = Decelerate)) { value, _ -> frame(value) }
            done()
        }
        return Cancellable { job.cancel() }
    }
}

/** The tape's gestures (INFO-5): a horizontal drag and its fling, a tap, a stop; a move up or down is the panel's. */
private suspend fun PointerInputScope.tapeGestures(tape: TapeMotion) {
    val slop = viewConfiguration.touchSlop
    awaitEachGesture {
        val down = awaitFirstDown(requireUnconsumed = false)
        val stopped = tape.press()
        val startMs = tape.positionNow()
        val centre = needleCentrePx(size.width, (NEEDLE_DP * tape.density).roundToInt())
        val tracker = VelocityTracker()
        tracker.addPosition(down.uptimeMillis, down.position)
        var dragging = false
        var lifted: PointerInputChange? = null
        while (true) {
            val event = awaitPointerEvent()
            val change = event.changes.firstOrNull { it.id == down.id } ?: break
            // The lift counts too: a finger that rested before it has no speed left (no fling).
            tracker.addPosition(change.uptimeMillis, change.position)
            if (!change.pressed) {
                lifted = change
                break
            }
            val dx = change.position.x - down.position.x
            val dy = change.position.y - down.position.y
            if (!dragging) {
                if (abs(dx) > slop && abs(dx) >= abs(dy)) {
                    dragging = true
                } else if (abs(dy) > slop) {
                    tape.letGo()
                    return@awaitEachGesture
                }
            }
            if (dragging) {
                change.consume()
                // Past the slop the tape catches up with the finger: it moves by the whole way from the down.
                tape.dragTo(startMs - dx / tape.pxPerMs)
            }
        }
        val up = lifted
        when {
            dragging -> tape.release(tracker.calculateVelocity().x / tape.density)

            !stopped && up != null && up.uptimeMillis - down.uptimeMillis <= viewConfiguration.longPressTimeoutMillis -> {
                up.consume()
                tape.tap(startMs + (down.position.x - centre) / tape.pxPerMs)
            }

            else -> tape.letGo()
        }
    }
}
