package sunshine.app.engine

import androidx.compose.runtime.State
import androidx.compose.runtime.mutableStateOf
import sunshine.app.data.AppService
import sunshine.app.data.ElevationStore
import sunshine.app.platform.Platform

/**
 * The altitude at the crosshair (INFO-1, TERR-3): computed at rest from its zoom-12 tiles, also with
 * the details collapsed (the website's decision 16). Package 20 writes the body.
 */
class PointAltitude(
    private val platform: Platform,
    private val camera: CameraInput,
    private val elevation: ElevationStore,
    private val compute: Compute,
    private val stats: Stats
) : AppService {
    private val current = mutableStateOf<Double?>(null)

    /** The altitude in m: null while it loads, NaN where it is unknown (STATE-1). */
    val metres: State<Double?> = current
}
