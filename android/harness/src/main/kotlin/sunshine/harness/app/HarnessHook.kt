package sunshine.harness.app

import sunshine.app.testhook.Computation
import sunshine.app.testhook.DrawnTile
import sunshine.app.testhook.KeptTileKind
import sunshine.app.testhook.PositionRequest
import sunshine.app.testhook.TestHook
import sunshine.core.Camera
import sunshine.core.TileKey
import sunshine.harness.world.World

/**
 * The harness's [TestHook] (STEPS.md 4.6, design D5.3): it records what the app reports, with the
 * instant of S that the app gave, for the steps that read it (frames: 238 to 240; computations:
 * 241, 242; positions: 205, 206; kept tiles: 248; measurements: 6.16). Packages of wave 3 add their
 * readings in files of their own (package 13: `Frames.kt`). A report may come from any thread.
 */
class HarnessHook(private val world: World) : TestHook {
    /** One frame of the map (4.6 item 9). */
    data class Frame(val atMs: Long, val camera: Camera, val tiles: List<DrawnTile>)

    /** One start or end of a computation (4.6 item 11); [finished] is null for a start. */
    data class ComputationEvent(val computation: Computation, val atMs: Long, val started: Boolean, val finished: Boolean?)

    /** One position that the app took (4.6 item 8). */
    data class TakenPosition(val latDeg: Double, val lonDeg: Double, val accuracyM: Double?, val atMs: Long)

    /** One start or stop of the app's request for positions; [request] is null for a stop. */
    data class PositionRequestEvent(val request: PositionRequest?, val atMs: Long)

    /** One read of a kept tile (4.6 item 12). */
    data class KeptRead(val kind: KeptTileKind, val key: TileKey, val atMs: Long)

    /** One measurement of the app's own stopwatch. */
    data class Measurement(val label: String, val nanos: Long)

    private val lock = Any()
    private val frameList = ArrayList<Frame>()
    private val computationList = ArrayList<ComputationEvent>()
    private val positionList = ArrayList<TakenPosition>()
    private val requestList = ArrayList<PositionRequestEvent>()
    private val keptList = ArrayList<KeptRead>()
    private val measurementList = ArrayList<Measurement>()
    private val frameListeners = ArrayList<(Frame) -> Unit>()
    private val judgedListeners = ArrayList<(List<Frame>, Int, String?) -> Unit>()

    val frames: List<Frame> get() = synchronized(lock) { frameList.toList() }
    val computations: List<ComputationEvent> get() = synchronized(lock) { computationList.toList() }
    val positions: List<TakenPosition> get() = synchronized(lock) { positionList.toList() }
    val positionRequests: List<PositionRequestEvent> get() = synchronized(lock) { requestList.toList() }
    val keptReads: List<KeptRead> get() = synchronized(lock) { keptList.toList() }
    val measurements: List<Measurement> get() = synchronized(lock) { measurementList.toList() }

    /** Calls [listener] for each frame from now on (steps 238, 239: a shot after each frame). */
    fun onFrame(listener: (Frame) -> Unit) {
        synchronized(lock) { frameListeners.add(listener) }
    }

    /** Calls [listener] for each verdict of step 239 that the app's process sends (the driver's run, change emulator-driver O4). */
    fun onJudged(listener: (frames: List<Frame>, counted: Int, failure: String?) -> Unit) {
        synchronized(lock) { judgedListeners.add(listener) }
    }

    /**
     * Step 239's verdict from the app's process on its frames drawn at [atMs]: the last frames
     * reported, since the app reports its frames and the verdict on its main thread, in order.
     */
    fun judged(atMs: LongArray, counted: Int, failure: String?) {
        val (frames, listeners) = synchronized(lock) {
            val last = frameList.takeLast(atMs.size)
            check(last.map { it.atMs } == atMs.toList()) {
                val seen = last.map { it.atMs }
                "the harness failed: step 239's verdict on the frames at ${atMs.toList()} ms does not follow them; the last frames are at $seen ms"
            }
            last to judgedListeners.toList()
        }
        listeners.forEach { it(frames, counted, failure) }
    }

    override fun frame(atMs: Long, camera: Camera, tiles: List<DrawnTile>) {
        val frame = Frame(atMs, camera, tiles)
        val listeners = synchronized(lock) {
            frameList.add(frame)
            frameListeners.toList()
        }
        listeners.forEach { it(frame) }
    }

    override fun computationStarted(computation: Computation, atMs: Long) {
        synchronized(lock) { computationList.add(ComputationEvent(computation, atMs, started = true, finished = null)) }
    }

    override fun computationEnded(computation: Computation, atMs: Long, finished: Boolean) {
        synchronized(lock) { computationList.add(ComputationEvent(computation, atMs, started = false, finished = finished)) }
    }

    override fun positionsRequested(request: PositionRequest, atMs: Long) {
        synchronized(lock) { requestList.add(PositionRequestEvent(request, atMs)) }
    }

    override fun positionsStopped(atMs: Long) {
        synchronized(lock) { requestList.add(PositionRequestEvent(null, atMs)) }
    }

    override fun positionTaken(latDeg: Double, lonDeg: Double, accuracyM: Double?, atMs: Long) {
        synchronized(lock) { positionList.add(TakenPosition(latDeg, lonDeg, accuracyM, atMs)) }
    }

    override fun keptTileRead(kind: KeptTileKind, key: TileKey, atMs: Long) {
        synchronized(lock) { keptList.add(KeptRead(kind, key, atMs)) }
    }

    override fun measured(label: String, nanos: Long) {
        synchronized(lock) { measurementList.add(Measurement(label, nanos)) }
    }

    /** The world this hook reports into. */
    val owner: World get() = world
}
