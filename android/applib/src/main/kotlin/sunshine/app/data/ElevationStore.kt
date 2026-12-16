package sunshine.app.data

import sunshine.app.platform.Platform
import sunshine.core.Cancel
import sunshine.core.TileAnswer
import sunshine.core.TileKey
import sunshine.core.TileLoader

/**
 * The elevation tiles of every calculation (design D4.7): memory, then the [TileStore] (fresh, or
 * any age while offline or after a failure), then the [Scheduler], one request a tile however many
 * computations wait (NETW-3), revalidated as NETW-5 says, retried only as NETW-8 says. It records
 * where each tile came from, for the debug box and step 225. Package 17 writes the body; until then
 * every tile is unavailable.
 */
class ElevationStore(
    private val platform: Platform,
    private val scheduler: Scheduler,
    private val tiles: TileStore,
    private val connectivity: Connectivity
) : TileLoader,
    AppService {
    /** Blocks the calling compute thread (through `Tasks.waiting`) until each key has its answer. */
    override fun load(keys: Collection<TileKey>, cancel: Cancel): Map<TileKey, TileAnswer> = keys.associateWith { TileAnswer.Unavailable }
}
