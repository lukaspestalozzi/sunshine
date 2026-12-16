package sunshine.app.state

import kotlin.math.abs
import sunshine.app.data.StartAt
import sunshine.app.data.StoredSettings
import sunshine.core.Camera
import sunshine.core.LatLon
import sunshine.core.MAX_MAP_ZOOM
import sunshine.core.MIN_MAP_ZOOM
import sunshine.core.clampLatitude

/** The `Alps overview` of VIEW-9: 46.8182° N, 8.2275° E at map zoom 10. */
val ALPS_OVERVIEW: Camera = Camera(LatLon(46.8182, 8.2275), 10.0)

/**
 * The camera at launch (VIEW-9): for `Last view` and `My location` the last view, else the Alps
 * overview when there is none or it is invalid; for `Alps overview` the Alps overview. A last view
 * beyond the map's latitude limit opens at the nearest valid latitude (EARTH-2). `My location`'s
 * one move to the first fresh position after the launch is `CameraState`'s.
 */
fun startCamera(settings: StoredSettings): Camera = startCamera(settings, settings.lastView)

/** The camera at launch (see the other [startCamera]) with [lastView] as the stored last view. */
fun startCamera(settings: StoredSettings, lastView: Camera?): Camera = when (settings.startAt) {
    StartAt.ALPS_OVERVIEW -> ALPS_OVERVIEW
    StartAt.LAST_VIEW, StartAt.MY_LOCATION -> lastView?.let { validView(it) } ?: ALPS_OVERVIEW
}

/**
 * [view] as the map can show it, or null when it is no view (VIEW-9: "invalid"): a latitude
 * beyond ±90°, a longitude beyond ±180° or a map zoom outside 5 to 17 (the website's decision 35:
 * a zoom of 25 is invalid) make it invalid; a latitude between the map's limit and the pole is
 * moved to the limit (EARTH-2: "a centre beyond that, such as a stored view, moves to the nearest
 * valid latitude").
 */
fun validView(view: Camera): Camera? {
    val lat = view.center.lat
    val lon = view.center.lon
    val zoom = view.zoom
    if (!lat.isFinite() || !lon.isFinite() || !zoom.isFinite()) return null
    if (abs(lat) > POLE || abs(lon) > ANTIMERIDIAN || zoom < MIN_MAP_ZOOM || zoom > MAX_MAP_ZOOM) return null
    val clamped = clampLatitude(lat)
    return if (clamped == lat) view else Camera(LatLon(clamped, lon), zoom)
}

/**
 * The last view as the settings' file stores it (`<lat>,<lon>,<zoom>`, `SettingsFormat`'s entry
 * `last_view`), read here only where `Settings` gives none: `SettingsFormat` refuses a stored view
 * beyond the map's latitude limit, which EARTH-2 moves to the limit ([validView]). Null for an
 * entry that is no view.
 */
fun lastViewOfEntry(entry: Any?): Camera? {
    val parts = (entry as? String)?.split(',') ?: return null
    if (parts.size != 3) return null
    val lat = parts[0].trim().toDoubleOrNull() ?: return null
    val lon = parts[1].trim().toDoubleOrNull() ?: return null
    val zoom = parts[2].trim().toDoubleOrNull() ?: return null
    return validView(Camera(LatLon(lat, lon), zoom))
}

private const val POLE = 90.0
private const val ANTIMERIDIAN = 180.0
