package sunshine.app.ui.map

import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.pointer.AwaitPointerEventScope
import androidx.compose.ui.input.pointer.PointerId
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChanged
import androidx.compose.ui.input.pointer.util.VelocityTracker
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.semantics
import kotlin.math.max
import sunshine.app.AppGraph
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Clock
import sunshine.app.state.CameraState

/**
 * The map's gestures (VIEW-6, VIEW-8, design D8 10), from the touches that reach `#map`:
 *
 * - **One finger** pans: the map follows the finger exactly, also over the touch slop that tells
 *   a drag from a tap; a release that still moves flings it ([CameraState.fling], on the UI
 *   toolkit's clock).
 * - **Two fingers** zoom about the point between them by the change of their distance (a pinch),
 *   within map zoom 5 to 17, and do nothing else: turning them or moving them together neither
 *   rotates, tilts nor pans the map (VIEW-6; the checkers' reading: a two-finger vertical drag
 *   must not pan). A finger that stays when the other is lifted pans on.
 * - **A single tap** centres the map on the tapped point without changing the zoom, once the
 *   window of a double tap has passed (the website's decision 7).
 * - **A double tap**, the app's own (D8 10: a second tap within 250 ms and 24 pt of the first, the
 *   window on the app's clock), zooms in by one level about the tapped point.
 * - **A two-finger tap** zooms out by one level about the point between the fingers.
 *
 * A tap is a press that moves no more than the touch slop and is lifted within the long-press
 * time; every finger that comes down stops the camera's motion where it is.
 */
fun Modifier.mapGestures(graph: AppGraph): Modifier = pointerInput(graph) {
    val camera = graph.camera
    val taps = Taps(graph.platform.clock, camera)
    try {
        awaitEachGesture { gesture(camera, taps) }
    } finally {
        taps.forget()
    }
}

/**
 * The map's name and its accessibility actions (LOOK-5; the website's decision 10): `Map`, with
 * `Zoom in` and `Zoom out` (a zoom step about the crosshair) and `Pan north`, `Pan south`,
 * `Pan west` and `Pan east` (a quarter of the view, as the website's arrow keys).
 */
fun Modifier.mapActions(camera: CameraState): Modifier = semantics {
    contentDescription = MAP_NAME
    customActions =
        listOf(
            CustomAccessibilityAction(ZOOM_IN) { act(camera) { zoomBy(1.0) } },
            CustomAccessibilityAction(ZOOM_OUT) { act(camera) { zoomBy(-1.0) } },
            CustomAccessibilityAction(PAN_NORTH) { act(camera) { centreOn(0.0, -viewHeightPt / PAN_SHARE) } },
            CustomAccessibilityAction(PAN_SOUTH) { act(camera) { centreOn(0.0, viewHeightPt / PAN_SHARE) } },
            CustomAccessibilityAction(PAN_WEST) { act(camera) { centreOn(-viewWidthPt / PAN_SHARE, 0.0) } },
            CustomAccessibilityAction(PAN_EAST) { act(camera) { centreOn(viewWidthPt / PAN_SHARE, 0.0) } }
        )
}

/** The map's accessible name (LOOK-5). */
const val MAP_NAME = "Map"

/** The map's accessibility actions (LOOK-5, the website's decision 10). */
const val ZOOM_IN = "Zoom in"
const val ZOOM_OUT = "Zoom out"
const val PAN_NORTH = "Pan north"
const val PAN_SOUTH = "Pan south"
const val PAN_WEST = "Pan west"
const val PAN_EAST = "Pan east"

/** A second tap within this time after the first is lifted makes a double tap (D8 10, the website's decision 7). */
const val DOUBLE_TAP_MS = 250L

/** A second tap within this distance of the first makes a double tap, in pt (D8 10). */
const val DOUBLE_TAP_SLOP_PT = 24f

/** The accessibility pans move the map by this share of the view: a quarter. */
private const val PAN_SHARE = 4.0

private inline fun act(camera: CameraState, block: CameraState.() -> Unit): Boolean {
    camera.gestureStarted()
    camera.block()
    return true
}

/** One gesture, from the first finger down to the last one up. */
private suspend fun AwaitPointerEventScope.gesture(camera: CameraState, taps: Taps) {
    val first = awaitFirstDown(requireUnconsumed = false)
    val d = density
    val slop = viewConfiguration.touchSlop
    val centre = Offset(size.width / 2f, size.height / 2f)
    val firstTap = taps.secondTap(first.position, d)
    camera.gestureStarted()
    first.consume()

    val downs = HashMap<PointerId, Offset>()
    downs[first.id] = first.position
    var most = 1
    var travel = 0f
    var panning = false
    var pending = Offset.Zero
    var tracked: PointerId? = first.id
    val velocity = VelocityTracker()
    velocity.addPosition(first.uptimeMillis, first.position)
    var endedAt = first.uptimeMillis
    var lastTwo: Pair<Offset, Offset>? = null

    while (true) {
        val event = awaitPointerEvent()
        for (c in event.changes) if (c.pressed && !c.previousPressed) downs[c.id] = c.position
        val pressed = event.changes.filter { it.pressed }
        if (pressed.isEmpty()) {
            endedAt = event.changes.maxOf { it.uptimeMillis }
            break
        }
        most = max(most, pressed.size)
        for (c in pressed) downs[c.id]?.let { travel = max(travel, (c.position - it).getDistance()) }
        if (pressed.size >= 2) {
            // A pinch: the zoom follows the fingers' distance, about the point between them; nothing pans.
            panning = false
            pending = Offset.Zero
            tracked = null
            val a = pressed[0]
            val b = pressed[1]
            lastTwo = (downs[a.id] ?: a.position) to (downs[b.id] ?: b.position)
            if (a.previousPressed && b.previousPressed) {
                val before = (a.previousPosition - b.previousPosition).getDistance()
                val now = (a.position - b.position).getDistance()
                if (before > 0f && now > 0f && now != before) {
                    val focus = (a.position + b.position) / 2f - centre
                    camera.zoomAbout(now.toDouble() / before, focus.x / d.toDouble(), focus.y / d.toDouble())
                }
            }
        } else {
            val c = pressed[0]
            if (tracked != c.id) {
                // The finger that stays after a pinch pans on from where it is.
                tracked = c.id
                velocity.resetTracking()
                if (most >= 2) panning = true
            }
            velocity.addPosition(c.uptimeMillis, c.position)
            val delta = if (c.previousPressed) c.position - c.previousPosition else Offset.Zero
            if (panning) {
                camera.panBy(delta.x / d.toDouble(), delta.y / d.toDouble())
            } else {
                pending += delta
                if (travel > slop) {
                    // Past the slop the map catches up with the finger: it moves by the whole way from the down.
                    panning = true
                    camera.panBy(pending.x / d.toDouble(), pending.y / d.toDouble())
                    pending = Offset.Zero
                }
            }
        }
        for (c in event.changes) if (c.positionChanged()) c.consume()
    }

    val tap = travel <= slop && endedAt - first.uptimeMillis <= viewConfiguration.longPressTimeoutMillis
    when {
        most == 1 && tap -> {
            val at = first.position - centre
            if (firstTap != null) {
                camera.zoomBy(1.0, firstTap.x.toDouble(), firstTap.y.toDouble())
            } else {
                taps.tapped(first.position, at.x / d.toDouble(), at.y / d.toDouble())
            }
        }

        most == 2 && tap -> {
            val (a, b) = lastTwo ?: return
            val focus = (a + b) / 2f - centre
            camera.zoomBy(-1.0, focus.x / d.toDouble(), focus.y / d.toDouble())
        }

        most == 1 && panning -> {
            val v = velocity.calculateVelocity()
            camera.fling(v.x / d.toDouble(), v.y / d.toDouble())
        }
    }
}

/**
 * The window of a double tap (D8 10): a single tap waits [DOUBLE_TAP_MS] on the app's clock
 * before it centres the map; a finger that comes down within [DOUBLE_TAP_SLOP_PT] of it before then
 * starts a double tap, and one that comes down elsewhere drops it.
 */
private class Taps(private val clock: Clock, private val camera: CameraState) {
    private var pendingAt: Offset? = null
    private var pendingPt: Offset = Offset.Zero
    private var timer: Cancellable? = null

    /**
     * A finger came down at [p] (px): when this is the second tap of a double tap, the first tap's
     * offset from the view's centre in pt; else null. A waiting single tap is dropped either way.
     */
    fun secondTap(p: Offset, density: Float): Offset? {
        val at = pendingAt ?: return null
        val offset = pendingPt
        forget()
        return if ((p - at).getDistance() <= DOUBLE_TAP_SLOP_PT * density) offset else null
    }

    /** A single tap at [p] (px), [dxPt], [dyPt] from the view's centre: it centres the map there once the window has passed. */
    fun tapped(p: Offset, dxPt: Double, dyPt: Double) {
        forget()
        pendingAt = p
        pendingPt = Offset(dxPt.toFloat(), dyPt.toFloat())
        timer = clock.schedule(DOUBLE_TAP_MS, "a single tap on the map (D8 10)") {
            timer = null
            pendingAt = null
            camera.centreOn(dxPt, dyPt)
        }
    }

    fun forget() {
        timer?.cancel()
        timer = null
        pendingAt = null
    }
}
