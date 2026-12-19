package sunshine.harness.ui

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import java.time.Instant
import java.time.LocalDate
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt
import sunshine.app.testhook.SunshineSemantics
import sunshine.app.testhook.TestIds
import sunshine.harness.geo.Mercator
import sunshine.harness.geo.Position
import sunshine.harness.run.PointSpec
import sunshine.harness.run.ScenarioRun
import sunshine.harness.run.StepFailed
import sunshine.harness.run.Target
import sunshine.harness.run.WallTime
import sunshine.harness.side.TouchEvent
import sunshine.harness.side.TouchStep

/**
 * The gestures on the map and the time tape (steps 62 to 72 and 74 to 78, STEPS.md 6.7 and 6.8):
 * drags, flings, pinches, taps, double taps, two-finger rotations and tilts and a finger held
 * down, injected as touches into the root of the topmost window (UiSource.touch, one list a
 * stroke), at screen positions computed here, never through an element's own actions (design D6.2): a
 * gesture at a point acts there, whatever element lies under it (STEPS.md 3.5).
 *
 * **Timing.** Every event is injected on its own, at the current instant of T, the UI toolkit's
 * clock (Compose's main clock, design D5.3), and the events of a gesture are one frame of T
 * (16 ms) apart: T alone moves between them, as a finger moves in real time (STEPS.md 5.1); S
 * does not. So the toolkit measures what the step's row states (a fling's speed at the release, a
 * double tap's gap), a step of `S` column `0` takes no S (steps 70, 71, 76), and a σ step ends
 * with S exactly 1 s later (5.3): the settle second that follows the gesture moves S and T in
 * lockstep (D5.3), and the app's own timers on S (the rest of VIEW-8, the window of a double
 * tap) run there. A pan of several drags (step 64) has no rest of the camera between its drags.
 *
 * **Shapes**, each documented beside its member: a drag moves its finger at most [STEP_PT] a
 * frame and rests for [REST_MS] before the finger is lifted, every frame a move without change,
 * so that every velocity tracker reads 0 at the release (no fling); a drag shorter than
 * [MIN_STROKE_PT] goes beyond its end and back, so that it leaves any touch slop and is no tap;
 * a fling moves at 1.25 times the row's lowest speed for [FLING_MOVES] frames and is lifted with
 * its last move; a tap holds the finger [TAP_MS]; a double tap's second finger comes
 * [DOUBLE_TAP_GAP_MS] after the first is lifted, at the same point.
 *
 * **Positions** (STEPS.md 3.5) come from the semantics tree and the harness's own Mercator
 * (`geo/Mercator.kt`), never from the app's calculations: the crosshair is the centre of `#map`
 * (VIEW-7: the centre of the whole map view), the camera is read from `AppGraph`
 * ([camera]), the time tape from its readable states and boxes ([tape]).
 */
class Gestures(private val run: ScenarioRun) {
    /** The fingers that are down, by pointer id, at their positions on the screen in px. */
    private val fingers = LinkedHashMap<Int, Offset>()

    /** The window that the fingers touch: the topmost when the first finger came down. */
    private var window = 0

    /** The events of the stroke being built, sent at once at the end of each gesture ([send], S2-D5). */
    private val pending = ArrayList<TouchStep>()

    /** True while a finger is held down (steps 70 and 76, until step 72). */
    val holding: Boolean get() = fingers.isNotEmpty()

    /** px per pt. */
    private val d: Float get() = run.device.screen.density

    // --- Gestures -----------------------------------------------------------------------------

    /**
     * One drag from [fromPx] to [toPx] on the screen, taking [durationMs] of T for the motion (at
     * least one move), then the rest before the release: without a fling.
     */
    fun drag(fromPx: Offset, toPx: Offset, durationMs: Long) {
        requireOnScreen(listOf(fromPx, toPx))
        begin()
        down(listOf(fromPx))
        val moves = max(1, ceil(durationMs.toDouble() / FRAME_MS).toInt())
        glide(listOf(toPx), moves)
        rest()
        lift()
    }

    /**
     * One drag along [corners] (the first is where the finger comes down), at most [STEP_PT] a
     * frame, then the rest before the release: without a fling. When the whole path is shorter
     * than [MIN_STROKE_PT], it first goes on beyond its end by that length and comes back.
     */
    fun drag(corners: List<Offset>) {
        require(corners.size >= 2) { "a drag needs a start and an end" }
        val path = stroke(corners, MIN_STROKE_PT * d)
        requireOnScreen(path)
        begin()
        down(listOf(path.first()))
        for (corner in path.drop(1)) glide(listOf(corner))
        rest()
        lift()
    }

    /**
     * A fast swipe from [fromPx] in the direction [unit] (a unit vector on the screen), at
     * [speedPtPerS] for [FLING_MOVES] frames, lifted with its last move: the speed at the release
     * is [speedPtPerS].
     */
    fun fling(fromPx: Offset, unit: Offset, speedPtPerS: Double) {
        val perFramePx = (speedPtPerS * d * FRAME_MS / 1000.0).toFloat()
        requireOnScreen(listOf(fromPx, fromPx + unit * (perFramePx * FLING_MOVES)))
        begin()
        down(listOf(fromPx))
        for (k in 1 until FLING_MOVES) moveTo(listOf(fromPx + unit * (perFramePx * k)))
        // The last move and the release at one instant: nothing slows the finger down before it leaves.
        val last = fromPx + unit * (perFramePx * FLING_MOVES)
        pending += TouchStep(FRAME_MS, TouchEvent.Move(mapOf(0 to last)))
        pending += TouchStep(0, TouchEvent.Up(0))
        fingers.clear()
        send()
    }

    /** The length of a fling's swipe in pt at [speedPtPerS]. */
    fun flingLengthPt(speedPtPerS: Double): Double = speedPtPerS * FRAME_MS * FLING_MOVES / 1000.0

    /** A tap at [p]: the finger down for [TAP_MS] of T, without moving. */
    fun tap(p: Offset) {
        requireOnScreen(listOf(p))
        begin()
        down(listOf(p))
        pending += TouchStep(TAP_MS, TouchEvent.Up(0))
        fingers.clear()
        send()
    }

    /** A double tap at [p]: two taps, the second [DOUBLE_TAP_GAP_MS] after the first is lifted. */
    fun doubleTap(p: Offset) {
        tap(p)
        run.passT(DOUBLE_TAP_GAP_MS)
        tap(p)
    }

    /**
     * A pinch of scale 2^[levels] about [centre] (step 66): two fingers on a line through the
     * centre, symmetric about it, whose distance changes by that factor over [PINCH_MOVES] frames,
     * at a steady rate of scale; they rest, then both are lifted at once. The line is horizontal
     * where the larger distance ([PINCH_SPAN_PT] at most) fits inside [boxPx], else the line
     * (vertical or diagonal) on which it fits best.
     */
    fun pinch(centre: Offset, levels: Double, boxPx: Rect) {
        val factor = 2.0.pow(levels)
        val (axis, room) = axisFor(centre, boxPx, PINCH_SPAN_PT * d)
        val large = min(PINCH_SPAN_PT * d, 2 * room)
        val start = if (factor >= 1) large / factor.toFloat() else large
        if (min(start, start * factor.toFloat()) < MIN_PINCH_SPAN_PT * d) {
            val least = fmt(MIN_PINCH_SPAN_PT)
            val most = fmt(MIN_PINCH_SPAN_PT * 2.0.pow(abs(levels)))
            val way = if (levels < 0) "out" else "in"
            throw StepFailed(
                "a pinch to zoom $way by ${fmt(abs(levels))} levels about ${pt(centre)} needs its fingers $least pt apart at the least " +
                    "and $most pt at the most, and the map has room for ${fmt(2.0 * room / d)} pt"
            )
        }
        requireOnScreen(pair(centre, axis, start) + pair(centre, axis, start * factor.toFloat()))
        begin()
        down(pair(centre, axis, start))
        for (k in 1..PINCH_MOVES) {
            val span = if (k == PINCH_MOVES) start * factor.toFloat() else start * factor.pow(k.toDouble() / PINCH_MOVES).toFloat()
            moveTo(pair(centre, axis, span))
        }
        rest()
        lift()
    }

    /** A two-finger rotation by [ROTATE_DEG] clockwise about [centre] (step 69), the fingers [ROTATE_SPAN_PT] apart. */
    fun rotate(centre: Offset) {
        val r = ROTATE_SPAN_PT * d / 2
        val turns = (0..ROTATE_MOVES).map { k ->
            val a = ROTATE_DEG * k / ROTATE_MOVES * PI / 180
            val v = Offset((r * cos(a)).toFloat(), (r * sin(a)).toFloat())
            listOf(centre - v, centre + v)
        }
        requireOnScreen(turns.flatten())
        begin()
        down(turns.first())
        for (k in 1..ROTATE_MOVES) moveTo(turns[k])
        rest()
        lift()
    }

    /** A two-finger vertical drag by [TILT_PT] upwards about [centre] (step 69), the fingers [TILT_SPAN_PT] apart side by side. */
    fun tilt(centre: Offset) {
        val half = Offset(TILT_SPAN_PT * d / 2, 0f)
        val start = listOf(centre - half, centre + half)
        val end = start.map { it + Offset(0f, -TILT_PT * d) }
        requireOnScreen(start + end)
        begin()
        down(start)
        glide(end)
        rest()
        lift()
    }

    /** A finger comes down at [p] and makes a first move by [firstMovePx]; it stays down (steps 70 and 76). */
    fun press(p: Offset, firstMovePx: Offset) {
        requireOnScreen(listOf(p, p + firstMovePx))
        begin()
        down(listOf(p))
        moveTo(listOf(p + firstMovePx))
        send()
    }

    /** The held finger moves by [byPx], at most [STEP_PT] a frame (step 71). */
    fun moveHeld(byPx: Offset) {
        if (!holding) throw StepFailed("no finger is down: a finger moves only while a drag of step 70 or 76 is held")
        val targets = fingers.values.map { it + byPx }
        requireOnScreen(targets)
        glide(targets)
        send()
    }

    /** The held finger rests and is lifted, without a fling (step 72). */
    fun liftHeld() {
        if (!holding) throw StepFailed("no finger is down: step 72 lifts the finger of a drag that step 70 or 76 started")
        rest()
        lift()
    }

    // --- The map -------------------------------------------------------------------------------

    /** `#map`, which every gesture on the map needs. */
    fun mapNode(): Node = run.find.oneOrNull(Target.Id(TestIds.MAP))
        ?: throw StepFailed("no `#map` on the screen, and the map's gestures act on the map")

    /** The crosshair (STEPS.md 3.5): the centre of the whole map view, `#map`'s box (VIEW-7), on the screen in px. */
    fun crosshair(): Offset = mapNode().boundsPx.center

    /** The part of the map that the screen shows, in px, less [EDGE_PT] on each side: where fingers may go. */
    fun mapArea(): Rect = inset(onScreen(mapNode().visiblePx), EDGE_PT * d)

    /** The camera's centre and map zoom, read from the app's `AppGraph` (STEPS.md 4.6 item 3). */
    fun camera(): Pair<Position, Double> {
        val process = run.device.process
        if (!process.running) throw StepFailed("the app is not running, so the map has no camera")
        val camera = run.appCode { process.app.graph.camera.camera.value }
        return Position(camera.center.lat, camera.center.lon) to camera.zoom
    }

    /**
     * Drags the map until its centre is [target] within ±[PAN_TOLERANCE_DEG] in latitude and
     * longitude (step 64), the zoom unchanged: each drag starts at the crosshair and moves the
     * finger by the target's offset from the centre (the map follows the finger), cut to what fits
     * inside [mapArea]; a remainder of a fraction of a pt is dragged too. Fails when a drag brings
     * the centre no nearer, or after [MAX_DRAGS] drags.
     */
    fun panTo(target: Position) {
        var before: Double? = null
        repeat(MAX_DRAGS) {
            val (centre, zoom) = camera()
            if (abs(centre.lat - target.lat) <= PAN_TOLERANCE_DEG && abs(lonDiff(centre.lon, target.lon)) <= PAN_TOLERANCE_DEG) return
            val (dx, dy) = Mercator.offsetPt(centre, target, zoom)
            val remaining = sqrt(dx * dx + dy * dy)
            if (before != null && remaining > before!! - NO_PROGRESS_PT) {
                throw StepFailed(
                    "the map does not follow the drags towards ${deg(target)}: after $it drag${if (it == 1) "" else "s"} its centre is " +
                        "${deg(centre)} at map zoom ${fmt(zoom)}, ${fmt(remaining)} pt from the target, and the drag before left it " +
                        "${fmt(before!!)} pt away"
                )
            }
            before = remaining
            val from = crosshair()
            val want = Offset((-dx * d).toFloat(), (-dy * d).toFloat())
            val area = mapArea()
            val k = reach(from, want, area)
            if (k <=
                0f
            ) {
                throw StepFailed(
                    "the crosshair at ${pt(from)} lies outside the part of the map where a drag can go (${describe(area)})"
                )
            }
            drag(listOf(from, from + want * k))
            run.waitIdle()
        }
        val (centre, zoom) = camera()
        val at = deg(centre)
        val expected = deg(target)
        throw StepFailed("after $MAX_DRAGS drags the map centre is $at at map zoom ${fmt(zoom)}, expected $expected (±$PAN_TOLERANCE_DEG°)")
    }

    // --- The time tape -------------------------------------------------------------------------

    /**
     * The time tape as the harness reads it (INFO-5, STEPS.md 10.3), all on the screen in px:
     * the needle's centre, the strip's middle height, the time under the needle (`needle-time`),
     * the selected day's steps (`steps`) and its window (CLOCK-3, computed here in the app's
     * zone), the strip's scale and its part that the screen shows.
     *
     * The scale is the width of `#time-tape-strip`'s box over the selected day's length: the
     * definitions read the strip's node as the whole day's strip, laid out at the day's width
     * and moved under the needle, of which the tape shows a part (the app's tape keeps this form,
     * package 23). A time t is then at the needle's x plus (t − needle-time) · scale.
     */
    class TapeView(
        val needlePx: Float,
        val middlePx: Float,
        val needleMs: Long,
        val stepsMs: List<Long>,
        val dayEndMs: Long,
        val pxPerMs: Double,
        val visiblePx: Rect,
        val date: LocalDate,
        /** The part of `#time-tape` that the screen shows: where a drag or a fling on the tape may run (steps 74, 77). */
        val tapePx: Rect = visiblePx
    ) {
        /** The x on the screen at which the instant [ms] is drawn. */
        fun x(ms: Long): Float = (needlePx + (ms - needleMs) * pxPerMs).toFloat()

        /** The length of one step in ms (CLOCK-4). */
        val stepMs: Long get() = if (stepsMs.size >= 2) stepsMs[1] - stepsMs[0] else dayEndMs - stepsMs[0]

        /** The index of the step that holds [ms], or null outside the day. */
        fun stepHolding(ms: Long): Int? {
            if (ms < stepsMs.first() || ms >= dayEndMs) return null
            return stepsMs.indexOfLast { it <= ms }
        }

        /** The middle of step [i]. */
        fun middleOf(i: Int): Long = (stepsMs[i] + (stepsMs.getOrNull(i + 1) ?: dayEndMs)) / 2

        /** True when the needle is at the day's first or last step (INFO-5: it stops there). */
        val atAnEnd: Boolean get() = needleMs <= stepsMs.first() || needleMs >= stepsMs.last()
    }

    /** Reads the time tape (see [TapeView]). */
    fun tape(): TapeView {
        val tapeNode = run.find.one(Target.Id(TestIds.TIME_TAPE))
        val needleMs = tapeNode.state(SunshineSemantics.NeedleTime)
            ?: throw StepFailed("`#time-tape` has no readable state `needle-time` (STEPS.md 10.3)")
        val strip = run.find.one(Target.Id(TestIds.TIME_TAPE_STRIP))
        val steps = strip.state(SunshineSemantics.Steps)?.map { it.startMs }
            ?: throw StepFailed("`#time-tape-strip` has no readable state `steps` (STEPS.md 10.3)")
        if (steps.isEmpty()) throw StepFailed("`#time-tape-strip` has no steps: the selected day has none")
        val needle = run.find.one(Target.Id(TestIds.TIME_TAPE_NEEDLE))
        val zone = run.world.clock.appZone()
        val date = Instant.ofEpochMilli(steps.first()).atZone(zone).toLocalDate()
        val dayEnd = date.plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli()
        val box = strip.boundsPx
        if (box.width <= 0f || dayEnd <= steps.first()) throw StepFailed("`#time-tape-strip` has no width (${strip.describeBounds()})")
        val visible = onScreen(strip.visiblePx)
        if (visible.width <= 0f) throw StepFailed("no part of `#time-tape-strip` is on the screen (${strip.describeBounds()})")
        val tapeBox = onScreen(tapeNode.visiblePx)
        return TapeView(
            needlePx = needle.boundsPx.center.x,
            middlePx = box.center.y,
            needleMs = needleMs,
            stepsMs = steps,
            dayEndMs = dayEnd,
            pxPerMs = box.width.toDouble() / (dayEnd - steps.first()),
            visiblePx = visible,
            date = date,
            tapePx = tapeBox
        )
    }

    /** The instant of [time] on the selected day (STEPS.md 3.2: on the selected date, in the app's zone). */
    fun onSelectedDay(time: WallTime, tape: TapeView = tape()): Long = try {
        run.world.clock.resolve(tape.date, time)
    } catch (e: IllegalArgumentException) {
        throw StepFailed(e.message ?: e.toString())
    }

    /**
     * One drag on the tape by [byPt] (negative: to the left), centred on the needle at the strip's
     * middle (step 74). The drag lies on the tape, `#time-tape`, which the step names; it need not
     * lie on the drawn part of the strip, which ends at the needle when the needle is at the day's
     * first or last step (INFO-5: the needle stops there).
     */
    fun dragTape(byPt: Double) {
        val t = tape()
        val stroke = (byPt * d).toFloat()
        val room = tapeRoom(t, t.tapePx)
        if (abs(stroke) > room) {
            throw StepFailed(
                "a drag of ${fmt(abs(byPt))} pt does not fit on the time tape: ${fmt(room / d.toDouble())} pt fit " +
                    "(the tape shows ${describe(t.tapePx)})"
            )
        }
        val from = Offset(t.needlePx - stroke / 2, t.middlePx)
        drag(listOf(from, from + Offset(stroke, 0f)))
    }

    /**
     * Drags the tape until [time] of the selected day is exactly under the needle (step 75): as
     * many drags as needed, each centred on the needle within the visible strip and ending without
     * a fling; between drags the needle-time is read again (the app snaps to a step at a release),
     * and the last drag ends with the time under the needle. Fails when a drag moves the needle by
     * another time than the strip's scale gives (beyond a step and a tenth), or after [MAX_DRAGS] drags.
     */
    fun dragTapeTo(time: WallTime) {
        val first = tape()
        val target = onSelectedDay(time, first)
        repeat(MAX_DRAGS) {
            val t = tape()
            if (t.needleMs == target) return
            val want = ((target - t.needleMs) * t.pxPerMs).toFloat()
            val room = tapeRoom(t)
            val stroke = if (abs(want) <= room) want else room * Math.signum(want)
            val from = Offset(t.needlePx + stroke / 2, t.middlePx)
            drag(listOf(from, from - Offset(stroke, 0f)))
            if (stroke == want) return
            run.waitIdle()
            val after = tape()
            val expected = stroke / t.pxPerMs
            val moved = (after.needleMs - t.needleMs).toDouble()
            if (!after.atAnEnd && abs(moved - expected) > t.stepMs + 0.1 * abs(expected)) {
                val gives = fmt(expected / 60_000)
                val scale = fmt(t.pxPerMs * 60_000 / d)
                throw StepFailed(
                    "a drag of ${fmt(abs(stroke) / d.toDouble())} pt on the time tape moved the needle by ${fmt(moved / 60_000)} min, " +
                        "and the strip's box gives $gives min (`#time-tape-strip` is $scale pt a minute: " +
                        "its box must span the selected day)"
                )
            }
        }
        throw StepFailed("after $MAX_DRAGS drags the needle is at ${tape().needleMs} ms, expected ${first.date} ${show(time)}")
    }

    /** A finger down on the tape at the needle, at the strip's middle, and a first move of [START_PT] to the left (step 76). */
    fun pressTape() {
        val t = tape()
        press(Offset(t.needlePx, t.middlePx), Offset(-START_PT * d, 0f))
    }

    /** A fling on the tape, `#time-tape`, to the left or right (step 77), centred on the needle, at [TAPE_FLING_PT_PER_S]. */
    fun flingTape(left: Boolean) {
        val t = tape()
        val length = (flingLengthPt(TAPE_FLING_PT_PER_S) * d).toFloat()
        if (length > tapeRoom(t, t.tapePx)) {
            throw StepFailed(
                "a fling of ${fmt(length / d.toDouble())} pt does not fit on the time tape (${describe(t.tapePx)})"
            )
        }
        val unit = Offset(if (left) -1f else 1f, 0f)
        fling(Offset(t.needlePx, t.middlePx) - unit * (length / 2), unit, TAPE_FLING_PT_PER_S)
    }

    /** A tap on the strip where [time] of the selected day is drawn, within the visible span (step 78). */
    fun tapTape(time: WallTime) {
        val t = tape()
        val ms = onSelectedDay(time, t)
        val x = t.x(ms)
        if (x < t.visiblePx.left || x > t.visiblePx.right) {
            throw StepFailed(
                "${show(time)} is drawn at ${fmt(x / d.toDouble())} pt, outside the time tape's visible span (${describe(t.visiblePx)})"
            )
        }
        tap(Offset(x, t.middlePx))
    }

    // --- Points (STEPS.md 3.5) ----------------------------------------------------------------

    /** The point on the screen, in px, that [spec] names. */
    fun point(spec: PointSpec): Offset = when (spec) {
        is PointSpec.FromCrosshair -> crosshair() + Offset((spec.dxPt * d).toFloat(), (spec.dyPt * d).toFloat())

        is PointSpec.MapPosition -> {
            val (centre, zoom) = camera()
            val (dx, dy) = Mercator.offsetPt(centre, spec.position, zoom)
            crosshair() + Offset((dx * d).toFloat(), (dy * d).toFloat())
        }

        is PointSpec.TapeAt -> {
            val t = tape()
            val ms = onSelectedDay(spec.time, t)
            val i = t.stepHolding(ms) ?: throw StepFailed("${show(spec.time)} is not within the selected day ${t.date}")
            Offset(t.x(t.middleOf(i)), t.middlePx)
        }

        is PointSpec.FromNeedle -> tape().let { Offset(it.needlePx + (spec.dxPt * d).toFloat(), it.middlePx) }

        is PointSpec.CentreOf -> run.find.one(spec.target).boundsPx.center
    }

    // --- Fingers -------------------------------------------------------------------------------

    /** A new gesture starts: no finger may be held from an earlier step. */
    private fun begin() {
        if (holding) {
            throw StepFailed("a finger is still down from step 70 or 76, and a new gesture needs it lifted first (step 72)")
        }
    }

    /** Fingers 0, 1, … come down at [points], at one instant of T, in the topmost window. */
    private fun down(points: List<Offset>) {
        check(pending.isEmpty()) { "a stroke was not sent" }
        window = run.tree.windows().lastIndex
        if (window < 0) throw StepFailed("the app shows no window to touch")
        run.appCode { run.device.fingerDown() }
        points.forEachIndexed { i, p -> pending += TouchStep(0, TouchEvent.Down(i, p)) }
        points.forEachIndexed { i, p -> fingers[i] = p }
    }

    /** One frame of T later, the fingers are at [points] (one move event). */
    private fun moveTo(points: List<Offset>) {
        pending += TouchStep(FRAME_MS, TouchEvent.Move(points.withIndex().associate { (i, p) -> i to p }))
        points.forEachIndexed { i, p -> fingers[i] = p }
    }

    /** The fingers move in straight lines to [targets], at most [STEP_PT] a frame, or in exactly [moves] moves. */
    private fun glide(targets: List<Offset>, moves: Int? = null) {
        val starts = fingers.values.toList()
        val longest = starts.zip(targets).maxOf { (s, t) -> (t - s).getDistance() }
        val n = moves ?: max(1, ceil(longest / (STEP_PT * d)).toInt())
        for (k in 1..n) {
            if (k == n) {
                moveTo(targets)
            } else {
                val f = k.toFloat() / n
                moveTo(starts.zip(targets).map { (s, t) -> s + (t - s) * f })
            }
        }
    }

    /** The fingers rest where they are for [REST_MS]: a move without change every frame. */
    private fun rest() {
        val still = fingers.values.toList()
        repeat((REST_MS / FRAME_MS).toInt()) { moveTo(still) }
    }

    /** One frame of T later, every finger is lifted at once; the stroke is sent. */
    private fun lift() {
        val ids = fingers.keys.toList()
        ids.reversed().forEachIndexed { k, id -> pending += TouchStep(if (k == 0) FRAME_MS else 0, TouchEvent.Up(id)) }
        fingers.clear()
        send()
    }

    /**
     * Sends the stroke built since the last one into the window the fingers touch: each event at
     * its instant of T, those at one instant together (UiSource.touch).
     */
    private fun send() {
        val steps = pending.toList()
        pending.clear()
        if (run.tree.windows().getOrNull(window) == null) throw StepFailed("the window that the finger touches is gone")
        run.appCode { run.ui.touch(window, steps) }
    }

    // --- Geometry ------------------------------------------------------------------------------

    /** The widest stroke on the tape centred on the needle that stays [EDGE_PT] inside [area] (default: the visible strip), in px. */
    private fun tapeRoom(t: TapeView, area: Rect = t.visiblePx): Float =
        2 * min(t.needlePx - (area.left + EDGE_PT * d), (area.right - EDGE_PT * d) - t.needlePx)

    /** Fails unless every point lies on the screen (its edges included): a finger cannot leave it. */
    private fun requireOnScreen(points: List<Offset>) {
        val w = run.device.screen.widthPx.toFloat()
        val h = run.device.screen.heightPx.toFloat()
        val outside = points.firstOrNull { it.x < 0f || it.y < 0f || it.x > w || it.y > h } ?: return
        throw StepFailed(
            "the finger would leave the screen at ${pt(outside)}: the screen is ${fmt(w / d.toDouble())} × ${fmt(h / d.toDouble())} pt"
        )
    }

    private fun onScreen(r: Rect): Rect =
        r.intersect(Rect(0f, 0f, run.device.screen.widthPx.toFloat(), run.device.screen.heightPx.toFloat()))

    private fun inset(r: Rect, by: Float): Rect = Rect(r.left + by, r.top + by, r.right - by, r.bottom - by)

    private fun pt(p: Offset): String = "(${fmt(p.x / d.toDouble())}, ${fmt(p.y / d.toDouble())}) pt"

    private fun describe(r: Rect): String =
        "[${fmt(r.left / d.toDouble())}, ${fmt(r.top / d.toDouble())}, ${fmt(r.right / d.toDouble())}, ${fmt(r.bottom / d.toDouble())} pt]"

    companion object {
        /** One frame of T, the time between two events of a gesture, in ms. */
        const val FRAME_MS = 16L

        /** The longest move of a drag in one frame, in pt. */
        const val STEP_PT = 20f

        /** How long a finger rests before it is lifted without a fling, in ms (beyond the 100 ms that velocity trackers look back). */
        const val REST_MS = 112L

        /** A drag shorter than this, in pt, goes beyond its end and back: longer than any touch slop. */
        const val MIN_STROKE_PT = 24f

        /** How long a tap holds the finger down, in ms. */
        const val TAP_MS = 48L

        /** The time between the first tap's release and the second tap of a double tap, in ms (within 250 ms, D8 10). */
        const val DOUBLE_TAP_GAP_MS = 64L

        /** The moves of a fling. */
        const val FLING_MOVES = 6

        /** The map's fling: 1.25 times step 65's 2000 pt/s. */
        const val MAP_FLING_PT_PER_S = 2500.0

        /** The tape's fling: 1.25 times step 77's 1500 pt/s. */
        const val TAPE_FLING_PT_PER_S = 1875.0

        /** The moves of a pinch. */
        const val PINCH_MOVES = 10

        /** The larger distance of a pinch's fingers, in pt, where it fits. */
        const val PINCH_SPAN_PT = 320f

        /** The least distance of a pinch's fingers, in pt. */
        const val MIN_PINCH_SPAN_PT = 16.0

        /** Step 69's rotation: 45° in [ROTATE_MOVES] moves, the fingers [ROTATE_SPAN_PT] apart. */
        const val ROTATE_DEG = 45.0
        const val ROTATE_MOVES = 9
        const val ROTATE_SPAN_PT = 160f

        /** Step 69's tilt: both fingers 100 pt up, [TILT_SPAN_PT] apart. */
        const val TILT_PT = 100f
        const val TILT_SPAN_PT = 120f

        /** The first move of steps 70 (to the right) and 76 (to the left), in pt. */
        const val START_PT = 10f

        /** How far fingers keep from the edges of the map's and the strip's visible parts, in pt. */
        const val EDGE_PT = 8f

        /** Step 64: the map centre is the position within this, in degrees of latitude and of longitude. */
        const val PAN_TOLERANCE_DEG = 0.0001

        /** A drag of step 64 must bring the centre at least this much nearer, in pt. */
        const val NO_PROGRESS_PT = 0.001

        /** The most drags of steps 64 and 75. */
        const val MAX_DRAGS = 40

        /**
         * The path of a drag through [corners], in px: one whose length is less than [minPx] goes
         * on beyond its end by [minPx], in the direction from its start to its end (to the right
         * when they are one point), and comes back to its end.
         */
        fun stroke(corners: List<Offset>, minPx: Float): List<Offset> {
            val length = corners.zipWithNext().sumOf { (a, b) -> (b - a).getDistance().toDouble() }
            if (length >= minPx) return corners
            val end = corners.last()
            val v = end - corners.first()
            val len = v.getDistance()
            val unit = if (len > 1e-3f) v / len else Offset(1f, 0f)
            return corners + listOf(end + unit * minPx, end)
        }

        /** The largest share k ≤ 1 of [v] with [from] + k·[v] inside [area] (0 or less when [from] lies outside it). */
        fun reach(from: Offset, v: Offset, area: Rect): Float {
            var k = 1f
            if (v.x > 0) k = min(k, (area.right - from.x) / v.x)
            if (v.x < 0) k = min(k, (area.left - from.x) / v.x)
            if (v.y > 0) k = min(k, (area.bottom - from.y) / v.y)
            if (v.y < 0) k = min(k, (area.top - from.y) / v.y)
            return k
        }

        /**
         * The line for a pinch about [centre] inside [box]: horizontal when a span of [spanPx]
         * fits on it, else the one of horizontal, vertical and the two diagonals with the most
         * room; and that room (half the widest span) in px.
         */
        fun axisFor(centre: Offset, box: Rect, spanPx: Float): Pair<Offset, Float> {
            val s = sqrt(0.5).toFloat()
            val rooms = listOf(Offset(1f, 0f), Offset(0f, 1f), Offset(s, s), Offset(s, -s)).map { a -> a to roomAlong(centre, a, box) }
            val horizontal = rooms.first()
            return if (horizontal.second * 2 >= spanPx) horizontal else rooms.maxBy { it.second }
        }

        /** How far from [c] both ways along the unit vector [a] the box [box] reaches, in px. */
        fun roomAlong(c: Offset, a: Offset, box: Rect): Float {
            var room = Float.MAX_VALUE
            if (a.x != 0f) room = min(room, min((box.right - c.x) / abs(a.x), (c.x - box.left) / abs(a.x)))
            if (a.y != 0f) room = min(room, min((box.bottom - c.y) / abs(a.y), (c.y - box.top) / abs(a.y)))
            return max(0f, room)
        }

        /** Two fingers on [axis] through [centre], [span] apart. */
        fun pair(centre: Offset, axis: Offset, span: Float): List<Offset> = listOf(centre - axis * (span / 2), centre + axis * (span / 2))

        /** The difference of two longitudes, in [−180, 180). */
        fun lonDiff(a: Double, b: Double): Double = ((a - b) % 360.0 + 540.0) % 360.0 - 180.0

        /** A position by its name, else as `46.6863° N, 7.8632° E`, to six decimals at most. */
        fun deg(p: Position): String {
            fun six(v: Double) =
                java.math.BigDecimal(abs(v)).setScale(6, java.math.RoundingMode.HALF_UP).stripTrailingZeros().toPlainString()
            return p.name ?: "${six(p.lat)}° ${if (p.lat < 0) "S" else "N"}, ${six(p.lon)}° ${if (p.lon < 0) "W" else "E"}"
        }

        /** A time as the step wrote it: `HH:mm`, with seconds and an offset where it has them. */
        fun show(t: WallTime): String = (
            if (t.withSeconds) {
                "%02d:%02d:%02d".format(java.util.Locale.ROOT, t.local.hour, t.local.minute, t.local.second)
            } else {
                "%02d:%02d".format(java.util.Locale.ROOT, t.local.hour, t.local.minute)
            }
            ) + (t.offset?.toString() ?: "")

        /** A number with at most two decimals, without trailing zeros. */
        fun fmt(v: Double): String =
            java.math.BigDecimal(v).setScale(2, java.math.RoundingMode.HALF_UP).stripTrailingZeros().toPlainString()
                .let { if (it == "-0") "0" else it }
    }
}
