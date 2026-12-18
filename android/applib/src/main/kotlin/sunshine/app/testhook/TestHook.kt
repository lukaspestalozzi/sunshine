package sunshine.app.testhook

import sunshine.core.Camera
import sunshine.core.TileKey

/**
 * What the app reports to a harness from its own code paths (`openspec/STEPS.md` 4.6, design
 * D5.3). `Platform.hook` holds it: null in use, so that each report costs one null check; the
 * harness's own implementation in a scenario run. The camera, the readable states (10.3) and the
 * works of 6.16 are read from `AppGraph` and the semantics tree, not reported here; pixels are
 * never reported (the harness takes them from the screen).
 *
 * Every member has an empty default, so that a package adds a member without touching the
 * harness's implementation. A report may come from any thread; an implementation is thread-safe.
 * Instants are S, in ms since the epoch, as the app's `Clock` gave them.
 */
interface TestHook {
    /**
     * A frame of the map drawn (4.6 item 9, steps 238 to 240): S at the frame, its camera (always
     * north-up and flat), and every map tile drawn, with its key and its bounds on the screen.
     */
    fun frame(atMs: Long, camera: Camera, tiles: List<DrawnTile>) {}

    /** A computation of STEPS 3.3's `{computation}` has started (4.6 item 11, step 241). */
    fun computationStarted(computation: Computation, atMs: Long) {}

    /**
     * A computation has ended: [finished] when it ran to its end, false when it was abandoned
     * (cancelled or interrupted; step 242 counts only finished ones).
     */
    fun computationEnded(computation: Computation, atMs: Long, finished: Boolean) {}

    /** The app has started its request for positions (4.6 item 8, step 205). */
    fun positionsRequested(request: PositionRequest, atMs: Long) {}

    /** The app has ended its request for positions. */
    fun positionsStopped(atMs: Long) {}

    /** A position reached the app's own code from its request and was used (4.6 item 8, step 206). */
    fun positionTaken(latDeg: Double, lonDeg: Double, accuracyM: Double?, atMs: Long) {}

    /** A kept tile was read from the device's storage, not from memory (4.6 item 12, step 248). */
    fun keptTileRead(kind: KeptTileKind, key: TileKey, atMs: Long) {}

    /**
     * A duration that the app measured with its own stopwatch (`Clock.stopwatch`, real time), for
     * the timing steps (6.16, design D6.3).
     */
    fun measured(label: String, nanos: Long) {}
}

/** A map tile as a frame drew it: its key, and its bounds on the screen in pt (dp) from the window's top left. */
data class DrawnTile(val key: TileKey, val leftPt: Double, val topPt: Double, val rightPt: Double, val bottomPt: Double)

/** The kinds of computation of STEPS 3.3. */
enum class ComputationKind {
    /** The cells of one step of a `Sun & shade` day (OVL-6, OVL-7), the selected time's included. */
    SUN_AND_SHADE,

    /** The crosshair's horizon (INFO-2); not the agreement check's or the overlay cells'. */
    HORIZON
}

/**
 * One computation. For `Sun & shade`: [day] names its day (the resting area, the date and the
 * resolution, equal for equal days, OVL-8) and [stepMs] the start of its step. [unknownCells] is
 * meaningful at the end only: the step's cells include unknown ones, so that its day is computed
 * again when it is shown while online (OVL-8), and step 242 leaves that day out.
 */
data class Computation(val kind: ComputationKind, val day: String? = null, val stepMs: Long? = null, val unknownCells: Boolean = false)

/** The parameters of the app's request for positions (step 205). */
data class PositionRequest(
    /** The platform's providers asked, such as `fused`, `gps`, `network`. */
    val providers: List<String>,
    /** True when the request asks for the platform's highest accuracy. */
    val highestAccuracy: Boolean,
    /** The shortest interval between positions that the app asked for, in ms (POS-5). */
    val minIntervalMs: Long
)

/** The two kinds of kept tiles (REG-1). */
enum class KeptTileKind { MAP, ELEVATION }
