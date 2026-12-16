package sunshine.app.state

import sunshine.app.data.StartAt
import sunshine.app.data.StoredSettings
import sunshine.core.Camera
import sunshine.core.LatLon

/** The `Alps overview` of VIEW-9: 46.8182° N, 8.2275° E at map zoom 10. */
val ALPS_OVERVIEW: Camera = Camera(LatLon(46.8182, 8.2275), 10.0)

/**
 * The camera at launch (VIEW-9): the stored last view, else the Alps overview; for `Alps overview`
 * the Alps overview. `My location` starts at the last view too; its one move to the first fresh
 * position is package 21's.
 */
fun startCamera(settings: StoredSettings): Camera = when (settings.startAt) {
    StartAt.ALPS_OVERVIEW -> ALPS_OVERVIEW
    StartAt.LAST_VIEW, StartAt.MY_LOCATION -> settings.lastView ?: ALPS_OVERVIEW
}
