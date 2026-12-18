package sunshine.app.engine

import androidx.compose.runtime.State
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.snapshots.SnapshotStateObserver
import sunshine.app.data.AppService
import sunshine.app.data.ElevationStore
import sunshine.app.data.Settings
import sunshine.app.platform.Cancellable
import sunshine.app.platform.Platform
import sunshine.core.Cancel
import sunshine.core.CellStates
import sunshine.core.TileLoader
import sunshine.core.TileTerrain
import sunshine.core.samplePoint
import sunshine.core.traceState

/** The agreement of one shown overlay (CFG-4's `Agreement check`): of [cells] cells checked, [agreeing] agree with LIGHT-1 at their point. */
data class AgreementResult(val agreeing: Int, val cells: Int) {
    /** The share that agrees, in %. */
    val percent: Double get() = if (cells == 0) 100.0 else agreeing * 100.0 / cells
}

/**
 * The agreement of the overlay with LIGHT-1 (CFG-4's `Agreement check`, OVL-4): while the switch is
 * on, once per shown overlay, in the background, [CELLS] cells chosen at random (at least 50), each
 * against the state that LIGHT-1 gives at its sample point with the overlay's sun ([traceState]).
 * The cells are drawn by a fixed generator seeded from the overlay, so that a check can be
 * repeated. A new overlay cancels the check of the previous one. [result] is the latest; package
 * 29 shows it. Main thread.
 */
class Agreement(
    private val platform: Platform,
    private val overlay: OverlayEngine,
    @Suppress("unused") private val point: Point,
    private val settings: Settings,
    private val elevation: ElevationStore,
    private val compute: Compute,
    @Suppress("unused") private val stats: Stats
) : AppService {
    private val current = mutableStateOf<AgreementResult?>(null)

    /** The latest check's result; null before the first. */
    val result: State<AgreementResult?> = current

    private var closed = false
    private var job: Cancellable? = null

    /** The cells of the overlay checked last, or being checked. */
    private var checked: CellStates? = null

    private val subscription: Cancellable = overlay.listen { follow() }
    private val observer = SnapshotStateObserver { change -> platform.tasks.post("agreement: settings changed", change) }
    private val settingsChanged: (Agreement) -> Unit = { follow() }
    private var observing = false

    override fun onForeground() {
        if (closed || observing) return
        observer.start()
        observing = true
        follow()
    }

    override fun close() {
        closed = true
        subscription.cancel()
        if (observing) {
            observer.stop()
            observing = false
        }
        observer.clear()
        job?.cancel()
        job = null
    }

    /** Checks the shown overlay once while the switch is on; stops while it is off. */
    private fun follow() {
        if (closed) return
        var on = false
        if (observing) {
            observer.observeReads(this, settingsChanged) { on = settings.values.value.debug.agreement }
        } else {
            on =
                settings.values.value.debug.agreement
        }
        if (!on) {
            job?.cancel()
            job = null
            checked = null
            return
        }
        val cells = overlay.shown.value?.cells ?: return
        if (cells === checked) return
        checked = cells
        job?.cancel()
        val loader = elevation.loader(ElevationPriority.BACKGROUND)
        var handle: Cancellable? = null
        handle = compute.run("agreement check", Priority.BACKGROUND, JobOptions(failed = { if (job === handle) job = null }), { cancel ->
            agreement(loader, cells, CELLS, cancel)
        }) { r ->
            if (job === handle) job = null
            current.value = r
        }
        job = handle
    }

    companion object {
        /** The cells checked per overlay (CFG-4: at least 50). */
        const val CELLS = 64
    }
}

/**
 * The agreement of [cells] with LIGHT-1 (OVL-4): [count] cells drawn by a fixed generator seeded
 * from the grid and the sun, each against [traceState] at its sample point with the cells' sun,
 * the terrain from [loader]. Throws `CancellationException` once [cancel] says so.
 */
fun agreement(loader: TileLoader, cells: CellStates, count: Int, cancel: Cancel): AgreementResult {
    val grid = cells.grid
    val sun = cells.sun ?: return AgreementResult(0, 0)
    if (grid.cellCount == 0) return AgreementResult(0, 0)
    val terrain = TileTerrain(loader)
    var seed = grid.firstColumn * 31 + grid.firstRow * 17 + java.lang.Double.doubleToLongBits(sun.azimuthDeg)
    var agreeing = 0
    for (k in 0 until count) {
        // A linear congruential generator (Knuth's MMIX constants): the same cells for the same overlay.
        seed = seed * 6364136223846793005L + 1442695040888963407L
        val i = ((seed ushr 33) % grid.cellCount).toInt()
        val column = i % grid.columns
        val row = i / grid.columns
        val state = traceState(terrain, samplePoint(cells, column, row), sun, cancel)
        if (state == cells.stateAt(i)) agreeing++
    }
    return AgreementResult(agreeing, count)
}
