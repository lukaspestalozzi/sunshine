package sunshine.app.engine

import sunshine.app.data.AppService
import sunshine.app.data.ElevationStore
import sunshine.app.data.Settings
import sunshine.app.platform.Platform

/**
 * The agreement of the overlay with LIGHT-1 (CFG-4's `Agreement check`, OVL-4): once per shown
 * overlay, in the background, at least 50 random cells, each against the state at its point.
 * Package 27 writes the body and its members.
 */
class Agreement(
    private val platform: Platform,
    private val overlay: OverlayEngine,
    private val point: Point,
    private val settings: Settings,
    private val elevation: ElevationStore,
    private val compute: Compute,
    private val stats: Stats
) : AppService
