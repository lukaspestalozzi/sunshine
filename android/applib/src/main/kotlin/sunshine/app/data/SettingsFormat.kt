package sunshine.app.data

import android.content.SharedPreferences
import java.math.BigDecimal
import kotlin.math.abs
import sunshine.core.Camera
import sunshine.core.CoordFormat
import sunshine.core.LatLon
import sunshine.core.MAX_LATITUDE

// The app's own format of what persists (STATE-4, CFG-1, design D4.6): the keys and values of the
// preferences files `settings` and `local`, the texts that the Settings page shows for each value,
// and the conversions between them. `Settings` reads and writes the files with it; steps 33, 34 and
// 52 of the scenario harness write the files with it (STEPS 4.5).

/** `Start at` (VIEW-9, CFG-1). */
enum class StartAt { LAST_VIEW, MY_LOCATION, ALPS_OVERVIEW }

/** `Shade resolution` (OVL-9). */
enum class ShadeResolution { FAST, NORMAL, DETAILED, CUSTOM }

/** A resolution of the overlay: its cell size in pt and its time step in minutes (OVL-9). */
data class Resolution(val cellPt: Int, val stepMinutes: Int) {
    companion object {
        val FAST = Resolution(4, 10)
        val NORMAL = Resolution(2, 5)
        val DETAILED = Resolution(1, 5)
    }
}

/** `Reuse searches for` (FIND-5, CFG-1), with its length in hours. */
enum class ReuseSearches(val hours: Int) {
    HOUR_1(1),
    DAY_1(24),
    DAYS_7(7 * 24),
    DAYS_30(30 * 24),
    DAYS_365(365 * 24)
}

/** The four debug switches (CFG-4). */
data class DebugSwitches(
    val timings: Boolean = false,
    val tiles: Boolean = false,
    val dayState: Boolean = false,
    val agreement: Boolean = false
) {
    /** Whether one of them is on: the map screen then shows the debug box (CFG-4). */
    val any: Boolean get() = timings || tiles || dayState || agreement
}

/**
 * Everything that persists across restarts and updates (STATE-4): the settings of CFG-1, the custom
 * resolution, the debug switches, the last view, the details' state and the first-run hint's. The
 * defaults are those of CFG-1 and of a fresh install (STEPS 4.1).
 */
data class StoredSettings(
    val coordinates: CoordFormat = CoordFormat.DECIMAL,
    val keepScreenOn: Boolean = false,
    val startAt: StartAt = StartAt.LAST_VIEW,
    /** `Overlay opacity` in %: 20 to 90 in steps of 10. */
    val overlayOpacityPercent: Int = 60,
    val shadeResolution: ShadeResolution = ShadeResolution.NORMAL,
    /** The values of `Custom resolution`: cell 1 to 8 pt, step 5, 10, 15, 20 or 30 min (OVL-9). */
    val customResolution: Resolution = Resolution.NORMAL,
    /** `Browsed tiles limit` in MiB, each for map and for elevation tiles (REG-7). */
    val browsedLimitMiB: Int = 512,
    val reuseSearches: ReuseSearches = ReuseSearches.DAYS_30,
    val debug: DebugSwitches = DebugSwitches(),
    /** The last view (VIEW-9), or null where none is stored or the stored one is invalid. */
    val lastView: Camera? = null,
    val detailsExpanded: Boolean = false,
    val hintDismissed: Boolean = false
) {
    /** The cell and step that the overlay uses (OVL-9). */
    val resolution: Resolution
        get() = when (shadeResolution) {
            ShadeResolution.FAST -> Resolution.FAST
            ShadeResolution.NORMAL -> Resolution.NORMAL
            ShadeResolution.DETAILED -> Resolution.DETAILED
            ShadeResolution.CUSTOM -> customResolution
        }
}

/**
 * The format of the preferences files. Each value is stored under its own key, so that each falls
 * back to its default on its own (STATE-4). The settings (CFG-1, with the custom resolution and the
 * debug switches) are in the file [SettingsFormat.PREFERENCES], which follows the platform's backup
 * (PRIVACY-3); the last view, the details' state and the first-run hint's are no settings and are in
 * the file [SettingsFormat.LOCAL_PREFERENCES], which no backup and no device transfer holds
 * (implementation overview, decision A21):
 *
 * | Key | Type | Values |
 * | --- | --- | --- |
 * | `coordinates` | String | `decimal`, `dms`, `lv95` |
 * | `keep_screen_on` | Boolean | |
 * | `start_at` | String | `last-view`, `my-location`, `alps-overview` |
 * | `overlay_opacity` | Int | 20, 30, … 90 (%) |
 * | `shade_resolution` | String | `fast`, `normal`, `detailed`, `custom` |
 * | `custom_cell` | Int | 1 to 8 (pt) |
 * | `custom_step` | Int | 5, 10, 15, 20, 30 (min) |
 * | `browsed_limit` | Int | 128, 256, 512, 1024, 2048 (MiB) |
 * | `reuse_searches` | Int | 1, 24, 168, 720, 8760 (hours) |
 * | `debug_timings`, `debug_tiles`, `debug_day_state`, `debug_agreement` | Boolean | |
 * | `last_view` (file `local`) | String | `<lat>,<lon>,<zoom>` in decimal degrees and map zoom, as Kotlin writes a Double |
 * | `details_expanded` (file `local`) | Boolean | |
 * | `hint_dismissed` (file `local`) | Boolean | |
 *
 * A missing key, a value of another type and a value outside its list read as the default; a last
 * view outside the map (|lat| above EARTH-2's limit, |lon| above 180°, a zoom outside 5 to 17, the
 * website's decision 35) reads as none.
 */
object SettingsFormat {
    /** The preferences file of the settings: the platform's backup holds it (PRIVACY-3, `backup_rules.xml`). */
    const val PREFERENCES = "settings"

    /**
     * The preferences file of what persists and is no setting: the last view, the details' state
     * and the first-run hint's (STATE-4). The backup rules include only [PREFERENCES], so it stays
     * on the device, as the position the last view may show does (PRIN-5, PRIVACY-2, PRIVACY-3).
     */
    const val LOCAL_PREFERENCES = "local"

    /** The preferences files, each read and written on its own. */
    val FILES: List<String> = listOf(PREFERENCES, LOCAL_PREFERENCES)

    const val COORDINATES = "coordinates"
    const val KEEP_SCREEN_ON = "keep_screen_on"
    const val START_AT = "start_at"
    const val OVERLAY_OPACITY = "overlay_opacity"
    const val SHADE_RESOLUTION = "shade_resolution"
    const val CUSTOM_CELL = "custom_cell"
    const val CUSTOM_STEP = "custom_step"
    const val BROWSED_LIMIT = "browsed_limit"
    const val REUSE_SEARCHES = "reuse_searches"
    const val DEBUG_TIMINGS = "debug_timings"
    const val DEBUG_TILES = "debug_tiles"
    const val DEBUG_DAY_STATE = "debug_day_state"
    const val DEBUG_AGREEMENT = "debug_agreement"
    const val LAST_VIEW = "last_view"
    const val DETAILS_EXPANDED = "details_expanded"
    const val HINT_DISMISSED = "hint_dismissed"

    /** Every key, in the order of the table above. */
    val KEYS: List<String> =
        listOf(
            COORDINATES, KEEP_SCREEN_ON, START_AT, OVERLAY_OPACITY, SHADE_RESOLUTION, CUSTOM_CELL, CUSTOM_STEP,
            BROWSED_LIMIT, REUSE_SEARCHES, DEBUG_TIMINGS, DEBUG_TILES, DEBUG_DAY_STATE, DEBUG_AGREEMENT,
            LAST_VIEW, DETAILS_EXPANDED, HINT_DISMISSED
        )

    /** The keys of [LOCAL_PREFERENCES]; every other key is in [PREFERENCES]. */
    val LOCAL_KEYS: Set<String> = setOf(LAST_VIEW, DETAILS_EXPANDED, HINT_DISMISSED)

    /** The preferences file that holds [key]. */
    fun preferencesOf(key: String): String = if (key in LOCAL_KEYS) LOCAL_PREFERENCES else PREFERENCES

    /** [entries] by the file that holds each (see [preferencesOf]), in the order of [FILES]; a file without entries is left out. */
    fun byFile(entries: Map<String, Any?>): Map<String, Map<String, Any?>> {
        val files = linkedMapOf<String, LinkedHashMap<String, Any?>>()
        for (name in FILES) files[name] = linkedMapOf()
        for ((key, value) in entries) files.getValue(preferencesOf(key))[key] = value
        return files.filterValues { it.isNotEmpty() }
    }

    // --- The labels of step 33 (STEPS 6.5): the entries' labels of CFG-1 and the other rows. ---

    const val LABEL_COORDINATES = "Coordinates"
    const val LABEL_KEEP_SCREEN_ON = "Keep screen on"
    const val LABEL_START_AT = "Start at"
    const val LABEL_OVERLAY_OPACITY = "Overlay opacity"
    const val LABEL_SHADE_RESOLUTION = "Shade resolution"
    const val LABEL_CUSTOM_CELL = "Sun & shade cell"
    const val LABEL_CUSTOM_STEP = "Sun & shade step"
    const val LABEL_BROWSED_LIMIT = "Browsed tiles limit"
    const val LABEL_REUSE_SEARCHES = "Reuse searches for"
    const val LABEL_TIMINGS = "Timings"
    const val LABEL_TILES = "Tiles"
    const val LABEL_DAY_STATE = "Day state"
    const val LABEL_AGREEMENT = "Agreement check"
    const val LABEL_LAST_VIEW = "Last view"
    const val LABEL_DETAILS = "Details"
    const val LABEL_FIRST_RUN_HINT = "First-run hint"

    /** The text of step 33 that stores a value of another type, one that cannot be read (STATE-4). */
    const val UNREADABLE = "unreadable"

    /** Each label with its key, in the order of CFG-1, then the other rows of step 33. */
    val LABELS: Map<String, String> =
        linkedMapOf(
            LABEL_COORDINATES to COORDINATES,
            LABEL_KEEP_SCREEN_ON to KEEP_SCREEN_ON,
            LABEL_START_AT to START_AT,
            LABEL_OVERLAY_OPACITY to OVERLAY_OPACITY,
            LABEL_SHADE_RESOLUTION to SHADE_RESOLUTION,
            LABEL_CUSTOM_CELL to CUSTOM_CELL,
            LABEL_CUSTOM_STEP to CUSTOM_STEP,
            LABEL_BROWSED_LIMIT to BROWSED_LIMIT,
            LABEL_REUSE_SEARCHES to REUSE_SEARCHES,
            LABEL_TIMINGS to DEBUG_TIMINGS,
            LABEL_TILES to DEBUG_TILES,
            LABEL_DAY_STATE to DEBUG_DAY_STATE,
            LABEL_AGREEMENT to DEBUG_AGREEMENT,
            LABEL_LAST_VIEW to LAST_VIEW,
            LABEL_DETAILS to DETAILS_EXPANDED,
            LABEL_FIRST_RUN_HINT to HINT_DISMISSED
        )

    // --- The value texts, as the Settings page shows them (CFG-1, OVL-9). ---

    const val ON = "on"
    const val OFF = "off"
    const val EXPANDED = "expanded"
    const val COLLAPSED = "collapsed"
    const val DISMISSED = "dismissed"
    const val NOT_DISMISSED = "not dismissed"

    /** The options of `Coordinates`, in CFG-1's order, with their stored values. */
    private val COORDINATE_TEXTS =
        listOf(
            Triple(CoordFormat.DECIMAL, "Decimal", "decimal"),
            Triple(CoordFormat.DMS, "Degrees, minutes, seconds", "dms"),
            Triple(CoordFormat.LV95, "Swiss grid LV95", "lv95")
        )

    /** The options of `Start at`, in CFG-1's order (the website's decision 27). */
    private val START_AT_TEXTS =
        listOf(
            Triple(StartAt.LAST_VIEW, "Last view", "last-view"),
            Triple(StartAt.MY_LOCATION, "My location", "my-location"),
            Triple(StartAt.ALPS_OVERVIEW, "Alps overview", "alps-overview")
        )

    /** The options of `Shade resolution` (OVL-9). */
    private val RESOLUTION_TEXTS =
        listOf(
            Triple(ShadeResolution.FAST, "Fast", "fast"),
            Triple(ShadeResolution.NORMAL, "Normal", "normal"),
            Triple(ShadeResolution.DETAILED, "Detailed", "detailed"),
            Triple(ShadeResolution.CUSTOM, "Custom", "custom")
        )

    /** The options of `Reuse searches for` (CFG-1). */
    private val REUSE_TEXTS =
        listOf(
            ReuseSearches.HOUR_1 to "1 hour",
            ReuseSearches.DAY_1 to "1 day",
            ReuseSearches.DAYS_7 to "7 days",
            ReuseSearches.DAYS_30 to "30 days",
            ReuseSearches.DAYS_365 to "365 days"
        )

    /** The values of `Overlay opacity` in % (CFG-1). */
    val OPACITIES: List<Int> = (20..90 step 10).toList()

    /** The values of `Browsed tiles limit` in MiB (CFG-1). */
    val BROWSED_LIMITS: List<Int> = listOf(128, 256, 512, 1024, 2048)

    /** The cell sizes of `Custom resolution` in pt (OVL-9). */
    val CUSTOM_CELLS: List<Int> = (1..8).toList()

    /** The steps of `Custom resolution` in minutes (OVL-9). */
    val CUSTOM_STEPS: List<Int> = listOf(5, 10, 15, 20, 30)

    /** The option texts of each setting that a single-choice dialog sets (CFG-1), by its label, in order. */
    val CHOICES: Map<String, List<String>> =
        linkedMapOf(
            LABEL_COORDINATES to COORDINATE_TEXTS.map { it.second },
            LABEL_START_AT to START_AT_TEXTS.map { it.second },
            LABEL_SHADE_RESOLUTION to RESOLUTION_TEXTS.map { it.second },
            LABEL_BROWSED_LIMIT to BROWSED_LIMITS.map { mib(it) },
            LABEL_REUSE_SEARCHES to REUSE_TEXTS.map { it.second }
        )

    fun text(value: CoordFormat): String = COORDINATE_TEXTS.first { it.first == value }.second

    fun text(value: StartAt): String = START_AT_TEXTS.first { it.first == value }.second

    fun text(value: ShadeResolution): String = RESOLUTION_TEXTS.first { it.first == value }.second

    fun text(value: ReuseSearches): String = REUSE_TEXTS.first { it.first == value }.second

    fun onOff(on: Boolean): String = if (on) ON else OFF

    fun percent(value: Int): String = "$value %"

    fun pt(value: Int): String = "$value pt"

    fun minutes(value: Int): String = "$value min"

    fun mib(value: Int): String = "$value MiB"

    /** The text of a last view as step 33 writes it: `46.6863° N, 7.8632° E at map zoom 12`, exact. */
    fun lastViewText(view: Camera): String {
        val lat = view.center.lat
        val lon = view.center.lon
        return "${plain(abs(lat))}° ${if (lat < 0) "S" else "N"}, ${plain(abs(lon))}° ${if (lon < 0) "W" else "E"} " +
            "at map zoom ${plain(view.zoom)}"
    }

    /**
     * Every value as the Settings page shows it, by the labels of step 33; the inverse of
     * [toEntries] for valid values. The last view is left out where there is none.
     */
    fun texts(settings: StoredSettings): Map<String, String> {
        val rows = linkedMapOf(
            LABEL_COORDINATES to text(settings.coordinates),
            LABEL_KEEP_SCREEN_ON to onOff(settings.keepScreenOn),
            LABEL_START_AT to text(settings.startAt),
            LABEL_OVERLAY_OPACITY to percent(settings.overlayOpacityPercent),
            LABEL_SHADE_RESOLUTION to text(settings.shadeResolution),
            LABEL_CUSTOM_CELL to pt(settings.customResolution.cellPt),
            LABEL_CUSTOM_STEP to minutes(settings.customResolution.stepMinutes),
            LABEL_BROWSED_LIMIT to mib(settings.browsedLimitMiB),
            LABEL_REUSE_SEARCHES to text(settings.reuseSearches),
            LABEL_TIMINGS to onOff(settings.debug.timings),
            LABEL_TILES to onOff(settings.debug.tiles),
            LABEL_DAY_STATE to onOff(settings.debug.dayState),
            LABEL_AGREEMENT to onOff(settings.debug.agreement)
        )
        settings.lastView?.let { rows[LABEL_LAST_VIEW] = lastViewText(it) }
        rows[LABEL_DETAILS] = if (settings.detailsExpanded) EXPANDED else COLLAPSED
        rows[LABEL_FIRST_RUN_HINT] = if (settings.hintDismissed) DISMISSED else NOT_DISMISSED
        return rows
    }

    /**
     * The stored entries of rows of step 33 (STEPS 6.5): each label of [LABELS] with its value as
     * the Settings page shows it. A text that the setting does not allow is stored as written (a
     * String, which then reads as the default); [UNREADABLE] stores a value of another type. A last
     * view is `<lat>° N|S, <lon>° E|W at map zoom <zoom>`, or a name that [position] gives
     * coordinates for (latitude, longitude). Step 52 stores its last view the same way. An unknown
     * label fails.
     */
    fun toEntries(rows: Map<String, String>, position: (String) -> Pair<Double, Double>? = { null }): Map<String, Any> {
        val entries = linkedMapOf<String, Any>()
        for ((label, text) in rows) {
            val key =
                LABELS[label] ?: throw IllegalArgumentException("no stored setting is labelled \"$label\"; the labels: ${LABELS.keys}")
            entries[key] = if (text == UNREADABLE) unreadable(key) else entryOf(key, text, position)
        }
        return entries
    }

    /** The stored entries of every value: what a fresh write of the whole file holds. */
    fun toEntries(settings: StoredSettings): Map<String, Any> {
        val entries = linkedMapOf<String, Any>(
            COORDINATES to COORDINATE_TEXTS.first { it.first == settings.coordinates }.third,
            KEEP_SCREEN_ON to settings.keepScreenOn,
            START_AT to START_AT_TEXTS.first { it.first == settings.startAt }.third,
            OVERLAY_OPACITY to settings.overlayOpacityPercent,
            SHADE_RESOLUTION to RESOLUTION_TEXTS.first { it.first == settings.shadeResolution }.third,
            CUSTOM_CELL to settings.customResolution.cellPt,
            CUSTOM_STEP to settings.customResolution.stepMinutes,
            BROWSED_LIMIT to settings.browsedLimitMiB,
            REUSE_SEARCHES to settings.reuseSearches.hours,
            DEBUG_TIMINGS to settings.debug.timings,
            DEBUG_TILES to settings.debug.tiles,
            DEBUG_DAY_STATE to settings.debug.dayState,
            DEBUG_AGREEMENT to settings.debug.agreement
        )
        settings.lastView?.let { entries[LAST_VIEW] = lastViewEntry(it) }
        entries[DETAILS_EXPANDED] = settings.detailsExpanded
        entries[HINT_DISMISSED] = settings.hintDismissed
        return entries
    }

    /** The entries that differ between two values of the settings: one write per change (design D4.6). */
    fun changedEntries(before: StoredSettings, after: StoredSettings): Map<String, Any?> {
        val old = toEntries(before)
        val new = toEntries(after)
        val changed = linkedMapOf<String, Any?>()
        for (key in KEYS) if (old[key] != new[key]) changed[key] = new[key]
        return changed
    }

    /**
     * The settings of the stored entries (`SharedPreferences.getAll()` of each file of [FILES], each
     * key taken from the file that holds it), each value falling back to its default on its own
     * (STATE-4). Never fails.
     */
    fun fromEntries(entries: Map<String, *>): StoredSettings {
        val defaults = StoredSettings()
        fun string(key: String): String? = entries[key] as? String
        fun bool(key: String, default: Boolean): Boolean = entries[key] as? Boolean ?: default
        fun int(key: String, allowed: List<Int>, default: Int): Int = (entries[key] as? Int)?.takeIf { it in allowed } ?: default
        return StoredSettings(
            coordinates = COORDINATE_TEXTS.firstOrNull { it.third == string(COORDINATES) }?.first ?: defaults.coordinates,
            keepScreenOn = bool(KEEP_SCREEN_ON, defaults.keepScreenOn),
            startAt = START_AT_TEXTS.firstOrNull { it.third == string(START_AT) }?.first ?: defaults.startAt,
            overlayOpacityPercent = int(OVERLAY_OPACITY, OPACITIES, defaults.overlayOpacityPercent),
            shadeResolution = RESOLUTION_TEXTS.firstOrNull { it.third == string(SHADE_RESOLUTION) }?.first ?: defaults.shadeResolution,
            customResolution =
                Resolution(
                    int(CUSTOM_CELL, CUSTOM_CELLS, defaults.customResolution.cellPt),
                    int(CUSTOM_STEP, CUSTOM_STEPS, defaults.customResolution.stepMinutes)
                ),
            browsedLimitMiB = int(BROWSED_LIMIT, BROWSED_LIMITS, defaults.browsedLimitMiB),
            reuseSearches = ReuseSearches.entries.firstOrNull { it.hours == entries[REUSE_SEARCHES] as? Int } ?: defaults.reuseSearches,
            debug =
                DebugSwitches(
                    timings = bool(DEBUG_TIMINGS, false),
                    tiles = bool(DEBUG_TILES, false),
                    dayState = bool(DEBUG_DAY_STATE, false),
                    agreement = bool(DEBUG_AGREEMENT, false)
                ),
            lastView = string(LAST_VIEW)?.let { readLastView(it) },
            detailsExpanded = bool(DETAILS_EXPANDED, defaults.detailsExpanded),
            hintDismissed = bool(HINT_DISMISSED, defaults.hintDismissed)
        )
    }

    /** Puts entries into an editor by their types; a null value removes its key. Returns the editor. */
    fun write(editor: SharedPreferences.Editor, entries: Map<String, Any?>): SharedPreferences.Editor {
        for ((key, value) in entries) {
            when (value) {
                null -> editor.remove(key)
                is String -> editor.putString(key, value)
                is Boolean -> editor.putBoolean(key, value)
                is Int -> editor.putInt(key, value)
                is Long -> editor.putLong(key, value)
                is Float -> editor.putFloat(key, value)
                else -> throw IllegalArgumentException("the value of $key cannot be stored: $value")
            }
        }
        return editor
    }

    // --- Inside ---

    private fun entryOf(key: String, text: String, position: (String) -> Pair<Double, Double>?): Any = when (key) {
        COORDINATES -> COORDINATE_TEXTS.firstOrNull { it.second == text }?.third ?: text

        START_AT -> START_AT_TEXTS.firstOrNull { it.second == text }?.third ?: text

        SHADE_RESOLUTION -> RESOLUTION_TEXTS.firstOrNull { it.second == text }?.third ?: text

        REUSE_SEARCHES -> REUSE_TEXTS.firstOrNull { it.second == text }?.first?.hours ?: text

        OVERLAY_OPACITY -> number(text, "%") ?: text

        CUSTOM_CELL -> number(text, "pt") ?: text

        CUSTOM_STEP -> number(text, "min") ?: text

        BROWSED_LIMIT -> number(text, "MiB") ?: text

        KEEP_SCREEN_ON, DEBUG_TIMINGS, DEBUG_TILES, DEBUG_DAY_STATE, DEBUG_AGREEMENT -> when (text) {
            ON -> true
            OFF -> false
            else -> text
        }

        DETAILS_EXPANDED -> when (text) {
            EXPANDED -> true
            COLLAPSED -> false
            else -> text
        }

        HINT_DISMISSED -> when (text) {
            DISMISSED -> true
            NOT_DISMISSED -> false
            else -> text
        }

        LAST_VIEW -> parseLastView(text, position)?.let { lastViewEntry(it) } ?: text

        else -> throw IllegalStateException("no format for $key")
    }

    /** A value of another type than the key's: it cannot be read (step 33's `unreadable`). */
    private fun unreadable(key: String): Any = when (key) {
        COORDINATES, START_AT, SHADE_RESOLUTION, LAST_VIEW -> 0
        else -> UNREADABLE
    }

    /** The whole number of `<n> <unit>`, or null. */
    private fun number(text: String, unit: String): Int? {
        val match = Regex("""^(-?\d+) ${Regex.escape(unit)}$""").matchEntire(text) ?: return null
        return match.groupValues[1].toIntOrNull()
    }

    private val LAST_VIEW_TEXT =
        Regex("""^(.+) at map zoom ([-−]?\d+(?:\.\d+)?)$""")
    private val DECIMAL_POSITION =
        Regex("""^(\d+(?:\.\d+)?)° ([NS]), (\d+(?:\.\d+)?)° ([EW])$""")

    private fun parseLastView(text: String, position: (String) -> Pair<Double, Double>?): Camera? {
        val match = LAST_VIEW_TEXT.matchEntire(text) ?: return null
        val zoom = match.groupValues[2].replace('−', '-').toDouble()
        val where = match.groupValues[1]
        val decimal = DECIMAL_POSITION.matchEntire(where)
        val latLon =
            if (decimal != null) {
                val (lat, ns, lon, ew) = decimal.destructured
                Pair(if (ns == "S") -lat.toDouble() else lat.toDouble(), if (ew == "W") -lon.toDouble() else lon.toDouble())
            } else {
                position(where)
            } ?: return null
        return Camera(LatLon(latLon.first, latLon.second), zoom)
    }

    private fun lastViewEntry(view: Camera): String = "${view.center.lat},${view.center.lon},${view.zoom}"

    private fun readLastView(text: String): Camera? {
        val parts = text.split(',')
        if (parts.size != 3) return null
        val lat = parts[0].toDoubleOrNull() ?: return null
        val lon = parts[1].toDoubleOrNull() ?: return null
        val zoom = parts[2].toDoubleOrNull() ?: return null
        val valid = abs(lat) <= MAX_LATITUDE && abs(lon) <= 180.0 && zoom in 5.0..17.0
        return if (valid) Camera(LatLon(lat, lon), zoom) else null
    }

    /** A number in plain decimal digits, exactly as the Double holds it: `46.6863`, `12`, `0.00001`. */
    private fun plain(value: Double): String = BigDecimal(value.toString()).stripTrailingZeros().toPlainString()
}
