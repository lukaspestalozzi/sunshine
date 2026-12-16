package sunshine.app.data

import sunshine.app.platform.Platform

/**
 * The map tiles of OpenTopoMap (SRC-1, design D4.7): memory, the [TileStore], the [Scheduler], with
 * the map's own retry timers (NETW-8) and the record of where each tile came from. Package 17 names
 * and writes its members; package 21 draws what it gives.
 */
class MapTiles(
    private val platform: Platform,
    private val scheduler: Scheduler,
    private val tiles: TileStore,
    private val connectivity: Connectivity
) : AppService
