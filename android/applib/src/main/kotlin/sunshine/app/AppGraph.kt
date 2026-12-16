package sunshine.app

import sunshine.app.platform.Platform

/**
 * The app's services and the order in which they are built (design D3, D4.5): everything that
 * lives as long as the process. Package 01 holds the platform only; package 04 adds every service
 * of D4.5, each built from the platform and from the services built before it.
 */
class AppGraph(val platform: Platform) {
    /** The app came to the front. */
    fun onForeground() {}

    /** The app went to the background. */
    fun onBackground() {}

    /** The graph is dropped: stop what it started. */
    fun close() {}
}
