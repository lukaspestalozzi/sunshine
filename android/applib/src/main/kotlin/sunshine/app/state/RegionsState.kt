package sunshine.app.state

import sunshine.app.data.AppService
import sunshine.app.data.Settings
import sunshine.app.data.TileStore
import sunshine.app.engine.RegionDownloader
import sunshine.app.platform.Platform

/**
 * The `Offline maps` page's state (REG-2, REG-3, REG-6, KEEP-3, KEEP-4, REG-7): the estimate and the
 * button's conditions for the area of `Settings` (VIEW-3), each region's status text, also while the
 * list is off the screen (step 260), the storage used. Package 31 writes the body and its members.
 */
class RegionsState(
    private val platform: Platform,
    private val downloader: RegionDownloader,
    private val tiles: TileStore,
    private val settings: Settings,
    private val router: Router
) : AppService
