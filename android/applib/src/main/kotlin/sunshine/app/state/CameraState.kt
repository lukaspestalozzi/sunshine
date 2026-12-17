package sunshine.app.state

import androidx.compose.runtime.State
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import kotlin.math.ln
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sqrt
import sunshine.app.data.AppService
import sunshine.app.data.Settings
import sunshine.app.data.SettingsFormat
import sunshine.app.data.StartAt
import sunshine.app.engine.CameraInput
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Platform
import sunshine.app.platform.Position
import sunshine.core.Camera
import sunshine.core.LatLon
import sunshine.core.MIN_MAP_ZOOM
import sunshine.core.TILE_SIZE_PT
import sunshine.core.ViewArea
import sunshine.core.clampLatitude
import sunshine.core.clampZoom
import sunshine.core.fromWorld
import sunshine.core.normalizeLongitude
import sunshine.core.toWorld

/**
 * The map's camera (VIEW-6 to VIEW-9, EARTH-2, EARTH-4, design D4.8): a centre and a map zoom,
 * always north-up and flat (the type has no bearing or tilt), the zoom within 5 to 17, fractions
 * kept, the centre's latitude within the map's limit and its longitude within −180° to 180°.
 *
 * - **Moves.** [moveTo] puts the camera somewhere at once (a return, a search result): nothing
 *   moves it then, so it is at rest at once. Every other move is motion: the gestures of the map
 *   ([gestureStarted], [panBy], [zoomAbout], [fling], [centreOn]) and the motions of [animateTo]
 *   (a place, 300 ms) and [zoomBy] (a zoom step, 200 ms), with the durations of the website's
 *   decision 6. Motions run on the UI toolkit's clock through the [Motions] that the map view
 *   attaches while it is shown (design D4.11); without one, or with reduced motion there, a
 *   motion ends at once (LOOK-4).
 * - **At rest** (VIEW-8) 200 ms after the last move ([REST_MS], the website's decision 6), by a
 *   timer on the app's clock: also while a finger stays down without moving.
 * - **The last view** (VIEW-9) is stored with the settings each time the camera comes to rest,
 *   when the app goes to the background and when the map leaves the screen for a page
 *   ([leftMap]): so it is stored by the time the app is in the background or a page is open.
 * - **The start view** (VIEW-5, VIEW-9): [launch], at each launch, puts the camera at the `Start
 *   at` view; with `My location` the camera then moves once, keeping its zoom, to the first fresh
 *   position after the launch ([positionChanged]), unless the user has moved the map before. A
 *   return after the platform ended the app (VIEW-4) restores the camera through [moveTo] and is
 *   no launch: [launch] is not called then, and nothing moves to a position.
 *
 * Every member is called on the main thread; the listeners of [listen] are called there, at once,
 * after each change.
 */
class CameraState(private val platform: Platform, private val settings: Settings, private val location: LocationState) :
    CameraInput,
    AppService {
    private val currentCamera = mutableStateOf(startCamera(settings.values.value, storedLastView()))
    private val currentRest = mutableStateOf(true)
    private val currentArea = mutableStateOf(ViewArea(currentCamera.value.center, currentCamera.value.zoom, 0.0, 0.0))
    private val gestureCount = mutableIntStateOf(0)

    override val camera: State<Camera> = currentCamera
    override val atRest: State<Boolean> = currentRest
    override val area: State<ViewArea> = currentArea

    /**
     * Counts each gesture and tap on the map that has begun since the app started (a finger came
     * down on it), and each of its accessibility actions: the attribution card collapses at the
     * first after a launch (VIEW-13).
     */
    val gestures: State<Int> = gestureCount

    private val listeners = ArrayList<() -> Unit>()
    private var restTimer: Cancellable? = null
    private var widthPt = 0.0
    private var heightPt = 0.0
    private var motions: Motions? = null
    private var motion: Cancellable? = null
    private var motionToken: Any? = null
    private var closed = false

    /** `My location` waits for the first fresh position after the launch (VIEW-9). */
    private var awaitingPosition = false

    /** The position that the app held at the launch: it is from before the launch, and moves nothing. */
    private var positionAtLaunch: Position? = null

    /** The size of the map view in pt now. */
    val viewWidthPt: Double get() = widthPt
    val viewHeightPt: Double get() = heightPt

    override fun listen(listener: () -> Unit): Cancellable {
        listeners += listener
        return Cancellable { listeners -= listener }
    }

    // --- Moves of the app ---------------------------------------------------------------------

    /** Puts the camera there at once (a return, a chosen search result); the camera is then at rest. */
    fun moveTo(camera: Camera) {
        if (closed) return
        userMoved()
        stopMotion()
        set(camera, moving = false)
    }

    /** Moves the camera there with the motion of a place (LOOK-4: 300 ms; at once with reduced motion). */
    fun animateTo(camera: Camera) {
        if (closed) return
        userMoved()
        placeMotion(camera)
    }

    /**
     * Zooms by [levels] (a double tap: 1, LOOK-5's `Zoom out`: −1) about the point [focusDxPt],
     * [focusDyPt] from the view's centre, keeping that point where it is (VIEW-6), with the motion
     * of a zoom step (200 ms); within the zoom's limits (EARTH-4), so that at map zoom 17 a zoom in
     * changes nothing.
     */
    fun zoomBy(levels: Double, focusDxPt: Double = 0.0, focusDyPt: Double = 0.0) {
        if (closed) return
        userMoved()
        val from = currentCamera.value
        val to = clampZoom(from.zoom + levels)
        if (to == from.zoom) return
        startMotion(ZOOM_STEP_MS, Curve.STANDARD) { p -> zoomedAbout(from, from.zoom + (to - from.zoom) * p, focusDxPt, focusDyPt) }
    }

    /** The map view's size in pt, from its layout. */
    fun setViewSize(widthPt: Double, heightPt: Double) {
        if (closed || (widthPt == this.widthPt && heightPt == this.heightPt)) return
        this.widthPt = widthPt
        this.heightPt = heightPt
        updateArea()
        notifyListeners()
    }

    // --- Gestures (the map view's, `MapGestures`) -------------------------------------------------

    /** A finger came down on the map, or an accessibility action of the map was taken: a motion stops where it is. */
    fun gestureStarted() {
        if (closed) return
        gestureCount.intValue++
        userMoved()
        stopMotion()
    }

    /** The map's content moves by [dxPt], [dyPt] on the screen (it follows the finger): the centre moves the other way. */
    fun panBy(dxPt: Double, dyPt: Double) {
        if (closed || (dxPt == 0.0 && dyPt == 0.0)) return
        stopMotion()
        set(panned(currentCamera.value, dxPt, dyPt), moving = true)
    }

    /** A pinch: the map zooms by [factor] about the point [focusDxPt], [focusDyPt] from the view's centre, at once. */
    fun zoomAbout(factor: Double, focusDxPt: Double, focusDyPt: Double) {
        if (closed || !(factor > 0.0) || factor == 1.0) return
        stopMotion()
        val from = currentCamera.value
        set(zoomedAbout(from, from.zoom + ln(factor) / LN2, focusDxPt, focusDyPt), moving = true)
    }

    /**
     * A fling: the map's content goes on at [vxPtPerS], [vyPtPerS] and slows down to a stop, on the
     * UI toolkit's clock (design D4.11), within [FLING_MAX_MS] (the website's decision 6). A speed
     * below [MIN_FLING_PT_PER_S] is no fling.
     */
    fun fling(vxPtPerS: Double, vyPtPerS: Double) {
        if (closed) return
        val speed = sqrt(vxPtPerS * vxPtPerS + vyPtPerS * vyPtPerS)
        if (!(speed >= MIN_FLING_PT_PER_S)) return
        val shown = min(speed, MAX_FLING_PT_PER_S) / speed
        val vx = vxPtPerS * shown
        val vy = vyPtPerS * shown
        val seconds = min(FLING_MAX_MS / MS_PER_S, speed * shown / FLING_DECELERATION)
        // The decelerating curve starts at the release's speed: its distance is half the speed's over the time.
        val dx = vx * seconds / 2
        val dy = vy * seconds / 2
        val from = currentCamera.value
        startMotion((seconds * MS_PER_S).toInt().coerceAtLeast(1), Curve.DECELERATE) { p -> panned(from, dx * p, dy * p) }
    }

    /** A single tap at [dxPt], [dyPt] from the view's centre: the map centres there, its zoom kept (VIEW-6). */
    fun centreOn(dxPt: Double, dyPt: Double) {
        if (closed) return
        userMoved()
        val from = currentCamera.value
        placeMotion(panned(from, -dxPt, -dyPt))
    }

    // --- The start view and the last view ---------------------------------------------------------

    /**
     * A launch shows the map (VIEW-5): the camera is at the `Start at` view at once (VIEW-9), and
     * with `My location` waits for the first fresh position from now on. Called by the map view
     * at its first showing in an activity that the platform did not restore.
     */
    fun launch() {
        if (closed) return
        stopMotion()
        val values = settings.values.value
        set(startCamera(values, values.lastView ?: storedLastView()), moving = false)
        awaitingPosition = values.startAt == StartAt.MY_LOCATION
        positionAtLaunch = location.position.value
    }

    /**
     * The app's position or its freshness changed (POS-4): with `My location`, the first fresh
     * position after the launch moves the map there once, keeping the zoom (VIEW-9), unless the
     * user has moved the map before. A position that the app held at the launch is not after it.
     */
    fun positionChanged(position: Position?, fresh: Boolean) {
        if (closed || !awaitingPosition || position == null || !fresh || position === positionAtLaunch) return
        awaitingPosition = false
        val zoom = currentCamera.value.zoom
        placeMotion(Camera(LatLon(position.lat, position.lon), zoom))
    }

    /** The map leaves the screen (a page opens, the activity ends): the last view is stored (VIEW-9). */
    fun leftMap() {
        if (closed) return
        storeLastView()
    }

    /** The map view shows the camera's motions on the UI toolkit's clock while [motions] is attached. */
    fun attach(motions: Motions): Cancellable {
        this.motions = motions
        return Cancellable {
            if (this.motions === motions) {
                this.motions = null
                stopMotion()
            }
        }
    }

    override fun onBackground() {
        if (!closed) storeLastView()
    }

    override fun close() {
        if (closed) return
        closed = true
        stopMotion()
        restTimer?.cancel()
        restTimer = null
        listeners.clear()
    }

    // --- Inside --------------------------------------------------------------------------------

    private fun userMoved() {
        awaitingPosition = false
    }

    private fun placeMotion(to: Camera) {
        val from = currentCamera.value
        val target = valid(to)
        if (target == from) return
        val a = norm(from.center)
        val b = norm(target.center)
        var dx = b[0] - a[0]
        if (dx > HALF) {
            dx -= 1.0
        } else if (dx < -HALF) {
            dx += 1.0
        }
        val dy = b[1] - a[1]
        startMotion(PLACE_MS, Curve.STANDARD) { p ->
            if (p >= 1f) target else Camera(denorm(a[0] + dx * p, a[1] + dy * p), from.zoom + (target.zoom - from.zoom) * p)
        }
    }

    /** Runs a motion of [durationMs]: [at] gives the camera at each progress from 0 to 1. */
    private fun startMotion(durationMs: Int, curve: Curve, at: (Float) -> Camera) {
        stopMotion()
        val runner = motions
        if (runner == null) {
            set(at(1f), moving = false)
            return
        }
        val token = Any()
        motionToken = token
        val handle = runner.run(
            durationMs,
            curve,
            frame = { p -> if (motionToken === token && !closed) set(at(p), moving = true) },
            done = {
                if (motionToken === token) {
                    motionToken = null
                    motion = null
                }
            }
        )
        if (motionToken === token) motion = handle
    }

    private fun stopMotion() {
        motionToken = null
        val m = motion
        motion = null
        m?.cancel()
    }

    /** Sets the camera: as a move ([moving]: at rest [REST_MS] after the last change) or at once (at rest now). */
    private fun set(to: Camera, moving: Boolean) {
        val c = valid(to)
        val changed = c != currentCamera.value
        var restChanged = false
        if (changed) {
            currentCamera.value = c
            updateArea()
        }
        if (moving) {
            if (changed) {
                if (currentRest.value) {
                    currentRest.value = false
                    restChanged = true
                }
                restTimer?.cancel()
                restTimer = platform.clock.schedule(REST_MS, "the camera comes to rest (VIEW-8)") { rest() }
            }
        } else {
            restTimer?.cancel()
            restTimer = null
            if (!currentRest.value) {
                currentRest.value = true
                restChanged = true
            }
        }
        if (changed || restChanged) notifyListeners()
    }

    private fun rest() {
        restTimer = null
        if (closed || currentRest.value) return
        currentRest.value = true
        storeLastView()
        notifyListeners()
    }

    private fun storeLastView() {
        val view = currentCamera.value
        settings.update { if (it.lastView == view) it else it.copy(lastView = view) }
    }

    private fun updateArea() {
        val c = currentCamera.value
        currentArea.value = ViewArea(c.center, c.zoom, widthPt, heightPt)
    }

    private fun notifyListeners() {
        for (l in listeners.toList()) l()
    }

    /** The last view in its preferences file, where `Settings` has none (see [lastViewOfEntry]). */
    private fun storedLastView(): Camera? = try {
        val file = SettingsFormat.preferencesOf(SettingsFormat.LAST_VIEW)
        lastViewOfEntry(platform.storage.preferences(file).all[SettingsFormat.LAST_VIEW])
    } catch (_: RuntimeException) {
        // STATE-4: storage that cannot be read gives the defaults.
        null
    }

    /** The UI toolkit's clock for the camera's motions: the map view's, while it is shown. */
    fun interface Motions {
        /**
         * Runs a motion of [durationMs] shaped by [curve]: [frame] gets the progress from 0 to 1 at
         * each frame, the last time 1, then [done] is called; at once (one [frame] with 1) with
         * reduced motion. The returned handle stops it where it is, without [done].
         */
        fun run(durationMs: Int, curve: Curve, frame: (Float) -> Unit, done: () -> Unit): Cancellable
    }

    /** The shapes of the camera's motions. */
    enum class Curve {
        /** A place or a zoom step: speeds up, then slows down (LOOK-4). */
        STANDARD,

        /** A fling: starts at the release's speed and slows down evenly to a stop. */
        DECELERATE
    }

    companion object {
        /** The camera is at rest this long after its last move (VIEW-8: at the latest 300 ms; the website's decision 6). */
        const val REST_MS = 200L

        /** A move of the camera to a place (the website's decision 6, LOOK-4). */
        const val PLACE_MS = 300

        /** A zoom step: double tap, `Zoom in`, `Zoom out` (the website's decision 6). */
        const val ZOOM_STEP_MS = 200

        /** The longest fling (the website's decision 6). */
        const val FLING_MAX_MS = 500

        /** The slowest release that flings the map, in pt/s (Android's least fling speed, 50 dp/s). */
        const val MIN_FLING_PT_PER_S = 50.0

        /** The fastest fling, in pt/s (Android's greatest fling speed, 8000 dp/s). */
        const val MAX_FLING_PT_PER_S = 8000.0

        /** How fast a fling slows down, in pt/s², until [FLING_MAX_MS] cuts it short. */
        const val FLING_DECELERATION = 5000.0

        private const val MS_PER_S = 1000.0
        private const val HALF = 0.5
        private val LN2 = ln(2.0)

        /** [camera] as the map can show it: the zoom within its limits, the latitude within the map's limit, the longitude within ±180°. */
        fun valid(camera: Camera): Camera {
            val lat = clampLatitude(camera.center.lat).takeUnless { it.isNaN() } ?: 0.0
            val lon = normalizeLongitude(camera.center.lon).takeUnless { it.isNaN() } ?: 0.0
            val zoom = clampZoom(camera.zoom).takeUnless { it.isNaN() } ?: MIN_MAP_ZOOM
            return if (lat == camera.center.lat && lon == camera.center.lon &&
                zoom == camera.zoom
            ) {
                camera
            } else {
                Camera(LatLon(lat, lon), zoom)
            }
        }

        /** [camera] with the map's content moved by [dxPt], [dyPt] on the screen at its zoom. */
        fun panned(camera: Camera, dxPt: Double, dyPt: Double): Camera {
            val w = toWorld(camera.center, camera.zoom)
            return Camera(fromWorld(w[0] - dxPt, w[1] - dyPt, camera.zoom), camera.zoom)
        }

        /**
         * [camera] zoomed to [zoom] (held within its limits) about the point [focusDxPt],
         * [focusDyPt] from the view's centre: the position under that point stays there.
         */
        fun zoomedAbout(camera: Camera, zoom: Double, focusDxPt: Double, focusDyPt: Double): Camera {
            val z = clampZoom(zoom)
            if (z == camera.zoom) return camera
            val c = norm(camera.center)
            val before = TILE_SIZE_PT * 2.0.pow(camera.zoom)
            val after = TILE_SIZE_PT * 2.0.pow(z)
            val fx = c[0] + focusDxPt / before
            val fy = c[1] + focusDyPt / before
            return Camera(denorm(fx - focusDxPt / after, fy - focusDyPt / after), z)
        }

        /** A position in units of the whole world (Web Mercator from 0 to 1, x east, y south). */
        private fun norm(p: LatLon): DoubleArray {
            val w = toWorld(p, 0.0)
            return doubleArrayOf(w[0] / TILE_SIZE_PT, w[1] / TILE_SIZE_PT)
        }

        private fun denorm(x: Double, y: Double): LatLon = fromWorld(x * TILE_SIZE_PT, y * TILE_SIZE_PT, 0.0)
    }
}
