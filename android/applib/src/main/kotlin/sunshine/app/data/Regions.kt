package sunshine.app.data

import sunshine.app.platform.Platform
import sunshine.core.Bounds
import sunshine.core.ViewArea

/**
 * An offline region (REG-3 to REG-6): the map view when `Settings` was opened ([area]; its centre is
 * the region's name, REG-6), its bounds, when it was added, its tiles in all and those stored or
 * known to be missing (the progress of REG-5), the bytes of its tiles, and when its download ended
 * (null while it is not complete). Ids grow with each region added; the list shows the newest first.
 */
data class Region(
    val id: Long,
    val area: ViewArea,
    val bounds: Bounds,
    val addedMs: Long,
    val tilesTotal: Int,
    val tilesDone: Int,
    val bytes: Long,
    val completedMs: Long?
)

/**
 * The regions' records (`regions.db`: area, zooms, state, counts, bytes, completion date) and their
 * tile lists (REG-4), with their claims in the [TileStore]. Called on `Tasks.io`. Package 30 writes
 * the body and its members.
 */
class Regions(private val platform: Platform, private val tiles: TileStore) : AppService
