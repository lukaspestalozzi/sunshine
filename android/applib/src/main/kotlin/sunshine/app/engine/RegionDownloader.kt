package sunshine.app.engine

import androidx.compose.runtime.State
import androidx.compose.runtime.mutableStateOf
import sunshine.app.data.AppService
import sunshine.app.data.Connectivity
import sunshine.app.data.Region
import sunshine.app.data.Regions
import sunshine.app.data.Scheduler
import sunshine.app.data.TileStore
import sunshine.app.platform.Platform
import sunshine.core.ViewArea

/** Why a region's download waits (REG-5, REG-6). */
enum class Interruption { NETWORK, STORAGE }

/**
 * The download of offline regions (REG-1, REG-3 to REG-5, REG-7, KEEP-2): one region at a time in
 * the order added, requests of the kind `REGION` through the [Scheduler], tiles written whole,
 * pausing and resuming for each cause of REG-5, a region complete only when every tile is kept or
 * "not published", removal releasing its claims. The same code whether the app is in front or the
 * platform started the process for the work (`work/DownloadWorker`). Package 30 writes the body.
 */
class RegionDownloader(
    private val platform: Platform,
    private val regions: Regions,
    private val tiles: TileStore,
    private val scheduler: Scheduler,
    private val connectivity: Connectivity
) : AppService {
    private val currentList = mutableStateOf<List<Region>>(emptyList())
    private val currentInWork = mutableStateOf<Long?>(null)
    private val currentInterruption = mutableStateOf<Interruption?>(null)

    /** Every region, the newest first (REG-3, REG-6). */
    val regionList: State<List<Region>> = currentList

    /** The id of the region whose download runs or waits now; null when none is in work. */
    val inWork: State<Long?> = currentInWork

    /** Why the region in work waits; null while it downloads. */
    val interruption: State<Interruption?> = currentInterruption

    /** Adds a region of this area at the top of the list and starts or queues its download (REG-3, REG-5). */
    fun add(area: ViewArea) {}

    /** Removes a region (REG-6); [done] runs on the main thread with false when the removal failed (step 41). */
    fun remove(regionId: Long, done: (Boolean) -> Unit) {
        platform.tasks.post("region-remove") { done(true) }
    }

    /** Goes on with the regions that are not complete, as far as the network and storage allow (REG-5). */
    fun resume() {}
}
