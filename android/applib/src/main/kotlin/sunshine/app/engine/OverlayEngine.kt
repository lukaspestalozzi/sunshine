package sunshine.app.engine

import androidx.compose.runtime.State
import androidx.compose.runtime.mutableStateOf
import sunshine.app.data.AppService
import sunshine.app.data.Connectivity
import sunshine.app.data.ElevationStore
import sunshine.app.data.Settings
import sunshine.app.platform.Platform

/**
 * The `Sun & shade` overlay (OVL-1 to OVL-9, design D4.11): the selected time's step at rest, then
 * the day's other steps with at most half the compute threads, kept days and their reuse, no step
 * computed twice, cancellation on a move. Package 27 writes the body and its other members.
 */
class OverlayEngine(
    private val platform: Platform,
    private val camera: CameraInput,
    private val selection: SelectionInput,
    private val settings: Settings,
    private val connectivity: Connectivity,
    private val elevation: ElevationStore,
    private val compute: Compute,
    private val stats: Stats
) : AppService {
    private val current = mutableStateOf(false)

    /** The toggle's choice (OVL-1): true for `Sun & shade`, false for `Off`, which every launch starts with. */
    val enabled: State<Boolean> = current

    /** Chooses `Sun & shade` or `Off` (OVL-1). */
    fun setEnabled(on: Boolean) {}
}
