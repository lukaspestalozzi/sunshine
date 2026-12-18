package sunshine.harness.stub

import android.content.Context
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.PointerEvent
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.PointerId
import androidx.compose.ui.input.pointer.changedToDownIgnoreConsumed
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.util.VelocityTracker
import androidx.compose.ui.input.pointer.util.addPointerInputChange
import androidx.compose.ui.layout.boundsInRoot
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import java.math.BigDecimal
import java.math.RoundingMode
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.hypot
import kotlin.math.roundToLong
import sunshine.app.AppGraph
import sunshine.app.SunshineApplication
import sunshine.app.state.CameraState
import sunshine.app.testhook.TapeStep
import sunshine.app.testhook.TestIds
import sunshine.app.testhook.needleTime
import sunshine.app.testhook.tapeSteps
import sunshine.core.Camera
import sunshine.core.LatLon
import sunshine.harness.geo.Mercator
import sunshine.harness.geo.Position
import sunshine.harness.run.JsonObject

/**
 * The self-test's stand-in for the map and the time tape (package 09, design D6.2): a stage
 * with `"gestures": {}` shows this screen in place of the stub's column. `#map` fills the window
 * with `#crosshair` at its centre; `#time-tape` lies across the window's width near its bottom,
 * with `#time-tape-needle` at its centre and `#time-tape-strip` laid out at the whole selected
 * day's width, [PT_PER_MIN] pt a minute, moved under the needle and clipped by the tape (the form
 * that the gesture steps read, `ui/Gestures.kt`).
 *
 * It records every touch that reaches its root and shows what arrived, for each gesture from its
 * first finger down to its last finger up, in `#sunshine-headline` (entries joined by ` | `):
 *
 * - `after <n> ms`, the time of T since the gesture before ended (none for the first);
 * - `map` or `tape`: where the first finger came down;
 * - one finger: `1 finger` and its path, the corners where it turned, each `(x,y)` in pt from the
 *   crosshair (map) or from the needle at the strip's middle (tape), points where it rested or
 *   moved straight on left out;
 * - two fingers: `2 fingers`, `centre` and the corners of the fingers' centroid, `span <a> to <b>`
 *   (their distance in pt when both were first and last down), `turn <deg>°` (the line between
 *   them, clockwise);
 * - `<n> ms`: from the first finger down to the last finger up, on T;
 * - `<v> pt/s`: the first finger's speed at its release as Compose's own velocity tracker
 *   measures it, rounded to a whole pt/s.
 *
 * `#details-altitude` shows a gesture in progress (`held <where> <n> finger(s) at (x,y)`, else
 * `no finger`), `#sunshine-headline` `no gesture` before the first,
 * `#coordinates-text` the camera read from `AppGraph` (`<lat>, <lon> z<zoom>`), `#selected-time`
 * the needle's time (`HH:mm:ss`). As a model, and only as far as the steps' self-tests need it,
 * the stand-in follows one finger: on the map the camera follows the finger (the content moves
 * with it); on the tape the needle's time follows the finger and snaps to the nearest step
 * (CLOCK-4) at the release, a tap selects the step nearest the tapped time, and the needle stops
 * at the day's first and last step (INFO-5). Two fingers, taps and flings on the map change
 * nothing; with `"gestures": {"follow": false}` nothing follows at all. The day's steps are 5 min,
 * from the day of S at the first frame in the app's zone; the needle starts at S truncated to the
 * minute.
 */
class StubGestures(private val context: Context, config: JsonObject) {
    private val app: SunshineApplication get() = context.applicationContext as SunshineApplication

    /** False with `"follow": false`: neither the camera nor the needle follows a finger (for the steps' failures). */
    private val follows: Boolean = !config.has("follow") || config.boolean("follow")

    /** What arrived, gesture by gesture. */
    val log = mutableStateOf("")

    /** The gesture in progress, or empty. */
    val held = mutableStateOf("")

    /** The time under the needle, an instant in ms; null until the first frame. */
    val needle = mutableStateOf<Long?>(null)

    /** The starts of the selected day's steps and the day's end. */
    var steps: List<Long> = emptyList()
        private set
    var dayEndMs: Long = 0
        private set
    var zone: ZoneId = ZoneId.of("UTC")
        private set

    /** Where the tape lies in the root, in px; set by its layout. */
    var tapeBox: Rect = Rect.Zero

    private var current: Gesture? = null
    private var lastEndMs: Long? = null

    /** The camera as `AppGraph` holds it. */
    val graph: AppGraph get() = app.graph

    /** The day and the needle, at the first frame (the platform exists once the app was launched). */
    fun prepare() {
        if (needle.value != null) return
        val clock = app.platform.clock
        zone = clock.zone()
        val now = clock.nowMs()
        val date = Instant.ofEpochMilli(now).atZone(zone).toLocalDate()
        val start = date.atStartOfDay(zone).toInstant().toEpochMilli()
        dayEndMs = date.plusDays(1).atStartOfDay(zone).toInstant().toEpochMilli()
        steps = generateSequence(start) { it + STEP_MS }.takeWhile { it < dayEndMs }.toList()
        needle.value = now - Math.floorMod(now, 60_000L)
    }

    /** The needle's time as `#selected-time` shows it. */
    fun needleText(): String = needle.value?.let { TIME.format(Instant.ofEpochMilli(it).atZone(zone)) } ?: ""

    /** The camera as `#coordinates-text` shows it. */
    fun cameraText(camera: Camera): String =
        String.format(Locale.ROOT, "%.6f, %.6f z%s", camera.center.lat, camera.center.lon, num(camera.zoom))

    // --- Recording --------------------------------------------------------------------------

    private class Gesture(val target: String, val startMs: Long, val origin: Offset, val needleAtStart: Long?) {
        val paths = LinkedHashMap<PointerId, MutableList<Offset>>()
        val centroids = ArrayList<Offset>()
        val pairs = ArrayList<Pair<Offset, Offset>>()
        var fingers = 0
        var endMs = startMs
        val tracker = VelocityTracker()
        val first: PointerId get() = paths.keys.first()
    }

    /** One pointer event at the root, in px of the root of [rootWidth] × [rootHeight]. */
    fun on(e: PointerEvent, rootWidth: Int, rootHeight: Int, density: Float) {
        val starting = e.changes.firstOrNull { it.changedToDownIgnoreConsumed() }
        if (current == null && starting != null) {
            val onTape = tapeBox.contains(starting.position)
            val origin = if (onTape) tapeBox.center else Offset(rootWidth / 2f, rootHeight / 2f)
            current = Gesture(if (onTape) "tape" else "map", starting.uptimeMillis, origin, needle.value)
        }
        val g = current ?: return
        for (c in e.changes) {
            g.paths.getOrPut(c.id) { ArrayList() }.add(c.position)
            if (c.id == g.first) g.tracker.addPointerInputChange(c)
            g.endMs = maxOf(g.endMs, c.uptimeMillis)
        }
        val pressed = e.changes.filter { it.pressed }
        g.fingers = maxOf(g.fingers, pressed.size)
        if (pressed.size >= 2) {
            val (a, b) = pressed[0].position to pressed[1].position
            g.pairs.add(a to b)
            g.centroids.add((a + b) / 2f)
        }
        val one = pressed.singleOrNull()
        if (follows && g.fingers == 1 && one != null) follow(g, one.position, one.position - one.previousPosition, density)
        held.value =
            if (pressed.isEmpty()) {
                ""
            } else {
                val at = point(pressed[0].position - g.origin, density)
                "held ${g.target} ${pressed.size} finger${if (pressed.size == 1) "" else "s"} at $at"
            }
        if (pressed.isEmpty()) finish(g, density)
    }

    /** The model: the camera or the needle follows one finger. */
    private fun follow(g: Gesture, at: Offset, delta: Offset, density: Float) {
        if (g.target == "map") {
            if (delta == Offset.Zero) return
            val camera = graph.camera.camera.value
            val centre = Mercator.at(
                Position(camera.center.lat, camera.center.lon),
                -delta.x / density.toDouble(),
                -delta.y / density.toDouble(),
                camera.zoom
            )
            moveCamera(Camera(LatLon(centre.lat, centre.lon), camera.zoom))
        } else {
            val start = g.needleAtStart ?: return
            val x0 = g.paths[g.first]!!.first().x
            needle.value = clamp(start - ((at.x - x0) / density / PT_PER_MIN * 60_000.0).roundToLong())
        }
    }

    private fun finish(g: Gesture, density: Float) {
        current = null
        if (follows && g.target == "tape" && g.fingers == 1 && g.needleAtStart != null) {
            val path = g.paths[g.first]!!
            val moved = path.maxOf { (it - path.first()).getDistance() } / density
            needle.value =
                if (moved < 1f) {
                    nearestStep(g.needleAtStart + ((path.first().x - g.origin.x) / density / PT_PER_MIN * 60_000.0).roundToLong())
                } else {
                    nearestStep(needle.value ?: g.needleAtStart)
                }
        }
        val entry = buildList {
            lastEndMs?.let { add("after ${g.startMs - it} ms") }
            add(g.target)
            if (g.fingers <= 1) {
                add("1 finger")
                add(corners(g.paths[g.first]!!.map { (it - g.origin) / density }).joinToString(" ") { point(it) })
            } else {
                add("${g.fingers} fingers")
                add("centre " + corners(g.centroids.map { (it - g.origin) / density }).joinToString(" ") { point(it) })
                add("span ${num(span(g.pairs.first()) / density)} to ${num(span(g.pairs.last()) / density)}")
                add("turn ${num(turn(g.pairs.first(), g.pairs.last()))}°")
            }
            add("${g.endMs - g.startMs} ms")
            val v = g.tracker.calculateVelocity()
            add("${(hypot(v.x.toDouble(), v.y.toDouble()) / density).roundToLong()} pt/s")
        }.joinToString(" ")
        lastEndMs = g.endMs
        log.value = if (log.value.isEmpty()) entry else "${log.value} | $entry"
    }

    /** The step nearest [ms] (CLOCK-4: an exact half goes to the later step; after the last step, the last). */
    fun nearestStep(ms: Long): Long {
        val c = clamp(ms)
        val i = steps.indexOfLast { it <= c }
        val next = steps.getOrNull(i + 1) ?: return steps[i]
        return if (c - steps[i] < next - c) steps[i] else next
    }

    private fun clamp(ms: Long): Long = ms.coerceIn(steps.first(), steps.last())

    /** Moves the app's camera through `CameraState.moveTo`; until that has a body (package 21), through the state behind it. */
    private fun moveCamera(to: Camera) {
        val state = graph.camera
        val before = state.camera.value
        state.moveTo(to)
        if (state.camera.value != before || to == before) return
        val field = CameraState::class.java.getDeclaredField("currentCamera").apply { isAccessible = true }
        @Suppress("UNCHECKED_CAST")
        (field.get(state) as MutableState<Camera>).value = to
    }

    companion object {
        /** The stand-in tape's scale: pt a minute. */
        const val PT_PER_MIN = 1f

        /** The stand-in day's step. */
        const val STEP_MS = 5 * 60_000L

        private val TIME = DateTimeFormatter.ofPattern("HH:mm:ss", Locale.ROOT)

        /** The corners of a path in pt: equal points and points on the straight line between their neighbours left out. */
        fun corners(path: List<Offset>): List<Offset> {
            val out = ArrayList<Offset>()
            for (q in path) {
                if (out.isNotEmpty() && (q - out.last()).getDistance() < EPS) continue
                while (out.size >= 2 && between(out[out.size - 2], out.last(), q)) out.removeAt(out.size - 1)
                out.add(q)
            }
            return out
        }

        /** True when [b] lies on the straight segment from [a] to [c]. */
        private fun between(a: Offset, b: Offset, c: Offset): Boolean {
            val ac = c - a
            val len = ac.getDistance()
            if (len < EPS) return false
            val ab = b - a
            val off = abs(ab.x * ac.y - ab.y * ac.x) / len
            return off < EPS && (ab.x * (c - b).x + ab.y * (c - b).y) >= 0f
        }

        private fun span(p: Pair<Offset, Offset>): Float = (p.second - p.first).getDistance()

        private fun turn(a: Pair<Offset, Offset>, b: Pair<Offset, Offset>): Double {
            fun angle(p: Pair<Offset, Offset>) =
                Math.toDegrees(atan2((p.second.y - p.first.y).toDouble(), (p.second.x - p.first.x).toDouble()))
            val d = ((angle(b) - angle(a)) % 360.0 + 540.0) % 360.0 - 180.0
            return d
        }

        private fun point(p: Offset): String = "(${num(p.x)},${num(p.y)})"

        private fun point(p: Offset, density: Float): String = point(p / density)

        /** A number rounded to 0.1, without a trailing `.0`. */
        fun num(v: Number): String = BigDecimal(v.toDouble()).setScale(1, RoundingMode.HALF_UP).stripTrailingZeros().toPlainString()
            .let { if (it == "-0") "0" else it }

        private const val EPS = 0.01f
    }
}

/** The stand-in's screen (see [StubGestures]). */
@Composable
fun StubGestureScreen(stub: StubGestures) {
    stub.prepare()
    val density = LocalDensity.current.density
    Box(
        Modifier
            .fillMaxSize()
            .background(Color.White)
            .pointerInput(stub) {
                awaitPointerEventScope {
                    while (true) {
                        val e = awaitPointerEvent(PointerEventPass.Initial)
                        stub.on(e, size.width, size.height, density)
                    }
                }
            }
    ) {
        Box(Modifier.fillMaxSize().testTag(TestIds.MAP))
        Box(Modifier.align(Alignment.Center).size(24.dp).testTag(TestIds.CROSSHAIR))
        Column(Modifier.align(Alignment.TopStart).padding(8.dp)) {
            Text(stub.log.value.ifEmpty { "no gesture" }, Modifier.testTag(TestIds.SUNSHINE_HEADLINE), color = Color.Black)
            Text(stub.cameraText(stub.graph.camera.camera.value), Modifier.testTag(TestIds.COORDINATES_TEXT), color = Color.Black)
            Text(stub.needleText(), Modifier.testTag(TestIds.SELECTED_TIME), color = Color.Black)
            Text(stub.held.value.ifEmpty { "no finger" }, Modifier.testTag(TestIds.DETAILS_ALTITUDE), color = Color.Black)
        }
        val needle = stub.needle.value ?: return@Box
        val steps = stub.steps
        val dayMinutes = (stub.dayEndMs - steps.first()) / 60_000f
        BoxWithConstraints(
            Modifier
                .align(Alignment.BottomCenter)
                .padding(bottom = 94.dp)
                .fillMaxWidth()
                .height(56.dp)
                .clipToBounds()
                .onGloballyPositioned { stub.tapeBox = it.boundsInRoot() }
                .testTag(TestIds.TIME_TAPE)
                .semantics { needleTime = needle }
        ) {
            val tapeWidthPx = constraints.maxWidth.toFloat()
            val left = tapeWidthPx / 2 - (needle - steps.first()) / 60_000f * StubGestures.PT_PER_MIN * density
            Box(
                Modifier
                    .align(Alignment.CenterStart)
                    .fillMaxWidth()
                    .height(24.dp)
                    .wrapContentWidth(Alignment.Start, unbounded = true)
                    .offset { IntOffset(Math.round(left), 0) }
                    .width((dayMinutes * StubGestures.PT_PER_MIN).dp)
                    .fillMaxHeight()
                    .testTag(TestIds.TIME_TAPE_STRIP)
                    .semantics { tapeSteps = steps.map { TapeStep(it, "not computed") } }
                    .background(Color(0xFFE1E6EB))
            )
            Box(
                Modifier
                    .align(Alignment.Center)
                    .width(2.dp)
                    .height(40.dp)
                    .background(Color(0xFF14202B))
                    .testTag(TestIds.TIME_TAPE_NEEDLE)
            )
        }
    }
}
